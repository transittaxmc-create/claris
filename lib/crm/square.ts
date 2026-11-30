import "server-only"
import {createClient,type SupabaseClient} from "@supabase/supabase-js"
import {crmSupabaseServer} from "@/lib/crm/supabase-server"
import {calculateSquareCheckoutCents,createOAuthState,decryptSquareToken,encryptSquareToken,verifyOAuthState,verifySquareWebhookSignature} from "./square-core"
export {calculateSquareCheckoutCents,createOAuthState,decryptSquareToken,encryptSquareToken,verifyOAuthState,verifySquareWebhookSignature}
export type SquareEnvironment="sandbox"|"production"
export type SquareConnection={user_id:string;environment:SquareEnvironment;merchant_id:string;location_id:string|null;device_id:string|null;device_code_id?:string|null;access_token_ciphertext:string;refresh_token_ciphertext:string;token_expires_at:string|null;status:string;scopes:string[]}
export function squareEnvironment():SquareEnvironment{return process.env.SQUARE_ENVIRONMENT==="production"?"production":"sandbox"}
export function squareBaseUrl(e:SquareEnvironment):string{return e==="production"?"https://connect.squareup.com":"https://connect.squareupsandbox.com"}
export async function getCrmSession(){const supabase=await crmSupabaseServer();if(!supabase)return null;const{data,error}=await supabase.auth.getClaims(),userId=(data?.claims as{sub?:string}|undefined)?.sub;if(error||!userId)return null;return{supabase,userId}}
export async function getSquareConnection(s:SupabaseClient,id:string){const{data,error}=await s.from("crm_square_connections").select("*").eq("user_id",id).maybeSingle();if(error)throw new Error("square_connection_read_failed");return data as SquareConnection|null}
export async function squareRequest<T>(e:SquareEnvironment,t:string,path:string,init:RequestInit={}):Promise<T>{const r=await fetch(squareBaseUrl(e)+path,{...init,headers:{Authorization:"Bearer "+t,"Square-Version":process.env.SQUARE_API_VERSION||"2026-11-18","Content-Type":"application/json",...(init.headers||{})},cache:"no-store"}),d=await r.json().catch(()=>({}));if(!r.ok){const x=new Error("square_api_error")as Error&{status?:number;details?:unknown};x.status=r.status;x.details=d;throw x}return d as T}
export async function getSquareAccessToken(s:SupabaseClient,c:SquareConnection):Promise<string>{const exp=c.token_expires_at?Date.parse(c.token_expires_at):0;if(exp>Date.now()+7*86400000)return decryptSquareToken(c.access_token_ciphertext);const id=process.env.SQUARE_APPLICATION_ID||"",secret=process.env.SQUARE_APPLICATION_SECRET||"";if(!id||!secret)throw new Error("square_application_credentials_not_configured");const r=await fetch(squareBaseUrl(c.environment)+"/oauth2/token",{method:"POST",headers:{"Content-Type":"application/json","Square-Version":process.env.SQUARE_API_VERSION||"2026-11-18"},body:JSON.stringify({client_id:id,client_secret:secret,grant_type:"refresh_token",refresh_token:decryptSquareToken(c.refresh_token_ciphertext)}),cache:"no-store"}),d=await r.json();if(!r.ok||!d.access_token||!d.refresh_token){await s.from("crm_square_connections").update({status:"expired",updated_at:new Date().toISOString()}).eq("user_id",c.user_id);throw new Error("square_token_refresh_failed")}const{error}=await s.from("crm_square_connections").update({access_token_ciphertext:encryptSquareToken(d.access_token),refresh_token_ciphertext:encryptSquareToken(d.refresh_token),token_expires_at:d.expires_at||new Date(Date.now()+30*86400000).toISOString(),status:"connected",updated_at:new Date().toISOString()}).eq("user_id",c.user_id);if(error)throw new Error("square_token_persist_failed");return d.access_token as string}
export function createSquareAdminClient():SupabaseClient{const url=process.env.NEXT_PUBLIC_CRM_SUPABASE_URL||"",key=process.env.CRM_SUPABASE_SERVICE_ROLE_KEY||"";if(!url||!key)throw new Error("crm_supabase_service_role_not_configured");return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})}
async function createTerminalCheckout(s:SupabaseClient,c:SquareConnection,local:Record<string,any>,token:string){
 const device=c.environment==="sandbox"?(process.env.SQUARE_SANDBOX_DEVICE_ID||""):(c.device_id||"")
 if(!device)throw new Error(c.environment==="sandbox"?"square_sandbox_device_id_missing":"square_terminal_not_paired")
 const result=await squareRequest<{checkout?:{id:string;status:string}}>(c.environment,token,"/v2/terminals/checkouts",{method:"POST",body:JSON.stringify({
  idempotency_key:local.idempotency_key,
  checkout:{amount_money:{amount:Number(local.amount_cents),currency:local.currency||"USD"},reference_id:local.id,note:"Copiloto V7 "+local.id,device_options:{device_id:device,skip_receipt_screen:true}}
 })})
 if(!result.checkout?.id)throw new Error("square_checkout_id_missing")
 const now=new Date().toISOString()
 await s.from("crm_square_checkouts").update({square_checkout_id:result.checkout.id,status:result.checkout.status||"PENDING",updated_at:now}).eq("id",local.id).eq("user_id",local.user_id)
 return {...local,square_checkout_id:result.checkout.id,status:result.checkout.status||"PENDING",updated_at:now}
}
export async function reconcileSquareCheckout(s:SupabaseClient,l:Record<string,any>){
 if(l.status==="COMPLETED")return l
 const c=await getSquareConnection(s,l.user_id);if(!c||c.status!=="connected")return l
 const token=await getSquareAccessToken(s,c)
 let current=l
 if(!current.square_checkout_id){
  try{current=await createTerminalCheckout(s,c,current,token)}
  catch(e){const status=(e as{status?:number}).status;if(status&&status>=400&&status<500){await s.from("crm_square_checkouts").update({status:"FAILED",error_code:"square_create_rejected",updated_at:new Date().toISOString()}).eq("id",l.id).eq("user_id",l.user_id)}throw e}
 }
 const result=await squareRequest<{checkout?:{status:string;payment_ids?:string[]}}>(c.environment,token,"/v2/terminals/checkouts/"+encodeURIComponent(current.square_checkout_id)),checkout=result.checkout
 if(!checkout)return current
 if(["CANCELED","CANCELLED"].includes(checkout.status)){await s.from("crm_square_checkouts").update({status:"CANCELED",updated_at:new Date().toISOString()}).eq("id",l.id).eq("user_id",l.user_id);return{...current,status:"CANCELED"}}
 if(checkout.status!=="COMPLETED"||!Array.isArray(checkout.payment_ids)||checkout.payment_ids.length!==1){
  if(["PENDING","IN_PROGRESS"].includes(checkout.status)&&checkout.status!==current.status){
   await s.from("crm_square_checkouts").update({status:checkout.status,updated_at:new Date().toISOString()}).eq("id",l.id).eq("user_id",l.user_id)
   return {...current,status:checkout.status}
  }
  return current
 }
 const pr=await squareRequest<{payment?:{id:string;status:string;amount_money?:{amount:number;currency:string};location_id?:string;receipt_url?:string;created_at?:string}}>(c.environment,token,"/v2/payments/"+encodeURIComponent(checkout.payment_ids[0])),p=pr.payment
 if(!p||p.status!=="COMPLETED"||p.amount_money?.amount!==Number(l.amount_cents)||p.amount_money?.currency!==l.currency||(c.location_id&&p.location_id!==c.location_id))return current
 const now=new Date().toISOString(),{error}=await s.from("crm_reservations").update({paid:true,paid_at:p.created_at||now,payment_method:"Square",pay_via:"Square Terminal",pay_ref:p.id,status:"Completed",updated_at:now}).in("id",l.reservation_ids).eq("user_id",l.user_id).or("paid.is.null,paid.eq.false")
 if(error)throw new Error("square_reservation_payment_update_failed")
 const done={...current,status:"COMPLETED",payment_id:p.id,receipt_url:p.receipt_url||null,completed_at:now,updated_at:now}
 await s.from("crm_square_checkouts").update({status:"COMPLETED",payment_id:p.id,receipt_url:p.receipt_url||null,completed_at:now,updated_at:now}).eq("id",l.id).eq("user_id",l.user_id)
 return done
}
async function createTerminalReceiptAction(s:SupabaseClient,c:SquareConnection,l:Record<string,any>,token:string){
 const result=await squareRequest<{action?:{id:string;status:string}}>(c.environment,token,"/v2/terminals/actions",{method:"POST",body:JSON.stringify({
  idempotency_key:l.idempotency_key,
  action:{device_id:c.device_id,type:"RECEIPT",receipt_options:{payment_id:l.payment_id,is_duplicate:!!l.is_duplicate,print_only:true}}
 })})
 if(!result.action?.id)throw new Error("square_receipt_action_id_missing")
 const now=new Date().toISOString()
 await s.from("crm_square_receipt_actions").update({square_action_id:result.action.id,status:result.action.status||"PENDING",updated_at:now}).eq("id",l.id).eq("user_id",l.user_id)
 return {...l,square_action_id:result.action.id,status:result.action.status||"PENDING",updated_at:now}
}
export async function reconcileSquareReceiptAction(s:SupabaseClient,l:Record<string,any>){
 if(l.status==="COMPLETED")return l
 const c=await getSquareConnection(s,l.user_id);if(!c||c.status!=="connected"||c.environment!=="production"||!c.device_id)return l
 const token=await getSquareAccessToken(s,c)
 const{data:r}=await s.from("crm_reservations").select("id,paid,payment_method,pay_ref").eq("id",l.reservation_id).eq("user_id",l.user_id).maybeSingle()
 if(!r||!r.paid||r.payment_method!=="Square"||r.pay_ref!==l.payment_id)throw new Error("square_receipt_payment_mismatch")
 let current=l
 if(!current.square_action_id){
  try{current=await createTerminalReceiptAction(s,c,current,token)}
  catch(e){const status=(e as{status?:number}).status;if(status&&status>=400&&status<500)await s.from("crm_square_receipt_actions").update({status:"FAILED",error_code:"square_receipt_rejected",updated_at:new Date().toISOString()}).eq("id",l.id).eq("user_id",l.user_id);throw e}
 }
 const result=await squareRequest<{action?:{id:string;status:string;type:string;receipt_options?:{payment_id?:string}}}>(c.environment,token,"/v2/terminals/actions/"+encodeURIComponent(current.square_action_id)),a=result.action
 if(!a||a.type!=="RECEIPT"||a.receipt_options?.payment_id!==l.payment_id)return current
 const now=new Date().toISOString()
 if(a.status==="COMPLETED")await s.from("crm_reservations").update({receipt_choice:l.is_duplicate?"reprint":"print",updated_at:now}).eq("id",l.reservation_id).eq("user_id",l.user_id)
 if(["COMPLETED","CANCELED","CANCELLED","FAILED"].includes(a.status)||current.status!==a.status)await s.from("crm_square_receipt_actions").update({status:a.status,updated_at:now}).eq("id",l.id).eq("user_id",l.user_id)
 return {...current,status:a.status,updated_at:now}
}
