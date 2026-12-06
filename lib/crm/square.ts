import "server-only"
import {createHash,randomUUID} from "node:crypto"
import type {SupabaseClient} from "@supabase/supabase-js"
import {crmSupabaseServer} from "@/lib/crm/supabase-server"
import {crmSupabaseAdmin} from "@/lib/crm/supabase-admin"
import {buildSquareAuthorizationCodeTokenBody,buildSquareAuthorizationUrl,calculateSquareCheckoutBreakdown,calculateSquareCheckoutCents,createOAuthState,isSquareAccessTokenFresh,decryptSquareToken,encryptSquareToken,verifyOAuthState,verifySquareWebhookSignature} from "./square-core"
export {buildSquareAuthorizationCodeTokenBody,buildSquareAuthorizationUrl,calculateSquareCheckoutBreakdown,calculateSquareCheckoutCents,createOAuthState,isSquareAccessTokenFresh,decryptSquareToken,encryptSquareToken,verifyOAuthState,verifySquareWebhookSignature}
export type SquareEnvironment="sandbox"|"production"
export type SquareConnection={user_id:string;environment:SquareEnvironment;merchant_id:string;location_id:string|null;device_id:string|null;device_code_id?:string|null;access_token_ciphertext:string;refresh_token_ciphertext:string;token_expires_at:string|null;token_refreshed_at?:string|null;refresh_token_expires_at?:string|null;refresh_lock_id?:string|null;refresh_lock_until?:string|null;status:string;scopes:string[]}
const REFRESH_LEASE_MS=60_000
const REFRESH_WAIT_MS=12_000
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))
export function squareEnvironment():SquareEnvironment{return process.env.SQUARE_ENVIRONMENT==="production"?"production":"sandbox"}
export function squareBaseUrl(e:SquareEnvironment):string{return e==="production"?"https://connect.squareup.com":"https://connect.squareupsandbox.com"}
export async function getCrmSession(){const supabase=await crmSupabaseServer();if(!supabase)return null;const{data,error}=await supabase.auth.getClaims(),claims=data?.claims as{sub?:string;aal?:string;session_id?:string}|undefined,userId=claims?.sub;if(error||!userId)return null;return{supabase,userId,aal:claims?.aal||"aal1",sessionId:claims?.session_id||""}}
export async function getCrmMfaSession(){const session=await getCrmSession();if(!session)return{session:null,error:"unauthorized"}as const;if(session.aal!=="aal2")return{session:null,error:"mfa_required"}as const;return{session,error:null}as const}
export async function getSquareConnection(s:SupabaseClient,id:string){const{data,error}=await s.from("crm_square_connections").select("*").eq("user_id",id).maybeSingle();if(error)throw new Error("square_connection_read_failed");return data as SquareConnection|null}
export async function squareRequest<T>(e:SquareEnvironment,t:string,path:string,init:RequestInit={}):Promise<T>{const r=await fetch(squareBaseUrl(e)+path,{...init,headers:{Authorization:"Bearer "+t,"Square-Version":process.env.SQUARE_API_VERSION||"2026-11-18","Content-Type":"application/json",...(init.headers||{})},cache:"no-store"}),d=await r.json().catch(()=>({}));if(!r.ok){const x=new Error("square_api_error")as Error&{status?:number;details?:unknown};x.status=r.status;x.details=d;throw x}return d as T}
function hasFreshAccessToken(c:SquareConnection,now=Date.now()){return isSquareAccessTokenFresh(c.token_expires_at,c.token_refreshed_at,now)}
async function acquireRefreshLease(s:SupabaseClient,userId:string,lockId:string){const now=new Date(),nowIso=now.toISOString(),until=new Date(now.getTime()+REFRESH_LEASE_MS).toISOString();const{data,error}=await s.from("crm_square_connections").update({refresh_lock_id:lockId,refresh_lock_until:until,updated_at:nowIso}).eq("user_id",userId).eq("status","connected").or(`refresh_lock_id.is.null,refresh_lock_until.is.null,refresh_lock_until.lt.${nowIso}`).select("*").maybeSingle();if(error)throw new Error("square_refresh_lease_acquire_failed");return data as SquareConnection|null}
async function releaseRefreshLease(s:SupabaseClient,userId:string,lockId:string,expired=false){const update:Record<string,unknown>={refresh_lock_id:null,refresh_lock_until:null,updated_at:new Date().toISOString()};if(expired)update.status="expired";await s.from("crm_square_connections").update(update).eq("user_id",userId).eq("refresh_lock_id",lockId)}
export async function getSquareAccessToken(s:SupabaseClient,c:SquareConnection):Promise<string>{
 let current=c
 for(let attempt=0;attempt<3;attempt++){
  if(!current||current.status!=="connected")throw new Error("square_connection_not_active")
  if(hasFreshAccessToken(current))return decryptSquareToken(current.access_token_ciphertext)
  const refreshExpiry=current.refresh_token_expires_at?Date.parse(current.refresh_token_expires_at):0
  if(refreshExpiry&&Number.isFinite(refreshExpiry)&&refreshExpiry<=Date.now()){
   await s.from("crm_square_connections").update({status:"expired",updated_at:new Date().toISOString()}).eq("user_id",current.user_id).eq("status","connected")
   throw new Error("square_refresh_token_expired")
  }
  const lockId=randomUUID(),locked=await acquireRefreshLease(s,current.user_id,lockId)
  if(!locked){
   const waitUntil=Date.now()+REFRESH_WAIT_MS
   while(Date.now()<waitUntil){
    await sleep(300)
    const latest=await getSquareConnection(s,current.user_id)
    if(!latest||latest.status!=="connected")throw new Error("square_connection_not_active")
    if(hasFreshAccessToken(latest))return decryptSquareToken(latest.access_token_ciphertext)
    current=latest
   }
   continue
  }
  let markExpired=false
  try{
   const id=process.env.SQUARE_APPLICATION_ID||"",secret=process.env.SQUARE_APPLICATION_SECRET||""
   if(!id||!secret)throw new Error("square_application_credentials_not_configured")
   const refreshToken=decryptSquareToken(locked.refresh_token_ciphertext)
   const response=await fetch(squareBaseUrl(locked.environment)+"/oauth2/token",{method:"POST",headers:{"Content-Type":"application/json","Square-Version":process.env.SQUARE_API_VERSION||"2026-11-18"},body:JSON.stringify({client_id:id,client_secret:secret,grant_type:"refresh_token",refresh_token:refreshToken}),cache:"no-store",signal:AbortSignal.timeout(20_000)})
   const payload=await response.json().catch(()=>({})) as {access_token?:string;refresh_token?:string;expires_at?:string;errors?:Array<{code?:string}>}
   const errorCodes=(payload.errors||[]).map(x=>x.code||"")
   if(!response.ok){
    markExpired=response.status===401||errorCodes.some(x=>["INVALID_GRANT","REFRESH_TOKEN_REVOKED","UNAUTHORIZED"].includes(x))
    throw new Error("square_token_refresh_failed")
   }
   const expiry=payload.expires_at?Date.parse(payload.expires_at):NaN
   if(!payload.access_token||!payload.refresh_token||!Number.isFinite(expiry)||expiry<=Date.now())throw new Error("square_token_refresh_response_invalid")
   const now=new Date().toISOString(),refreshExpiresAt=locked.refresh_token_expires_at||null
   const{data:saved,error:saveError}=await s.from("crm_square_connections").update({access_token_ciphertext:encryptSquareToken(payload.access_token),refresh_token_ciphertext:encryptSquareToken(payload.refresh_token),token_expires_at:new Date(expiry).toISOString(),token_refreshed_at:now,refresh_token_expires_at:refreshExpiresAt,refresh_lock_id:null,refresh_lock_until:null,status:"connected",updated_at:now}).eq("user_id",locked.user_id).eq("refresh_lock_id",lockId).select("user_id").maybeSingle()
   if(saveError)throw new Error("square_token_persist_failed")
   if(!saved)throw new Error("square_refresh_lease_lost")
   return payload.access_token
  }catch(error){await releaseRefreshLease(s,locked.user_id,lockId,markExpired);throw error}
 }
 throw new Error("square_token_refresh_in_progress")
}
async function ensureTerminalOrder(s:SupabaseClient,c:SquareConnection,local:Record<string,any>,token:string):Promise<Record<string,any>>{
 const expectedAmount=Number(local.amount_cents),currency=String(local.currency||"USD")
 if(!Number.isSafeInteger(expectedAmount)||expectedAmount<=0||!c.location_id)throw new Error("square_terminal_order_amount_invalid")
 let orderId=String(local.square_order_id||"")
 if(!orderId){
  const idempotencyKey=createHash("sha256").update("copiloto-square-terminal-order:"+String(local.idempotency_key)).digest("hex").slice(0,40)
  const created=await squareRequest<{order?:{id?:string;state?:string;location_id?:string;total_money?:{amount?:number;currency?:string}}}>(c.environment,token,"/v2/orders",{method:"POST",body:JSON.stringify({idempotency_key:idempotencyKey,order:{location_id:c.location_id,reference_id:String(local.id).slice(0,40),line_items:[{name:"Transportation service",quantity:"1",base_price_money:{amount:expectedAmount,currency}}]}})})
  const order=created.order
  if(!order?.id||order.state!=="OPEN"||order.location_id!==c.location_id||order.total_money?.amount!==expectedAmount||order.total_money?.currency!==currency)throw new Error("square_terminal_order_create_unverified")
  orderId=order.id
  const now=new Date().toISOString()
  const{data:saved,error}=await s.from("crm_square_checkouts").update({square_order_id:orderId,updated_at:now}).eq("id",local.id).eq("user_id",local.user_id).select("square_order_id").maybeSingle()
  if(error||!saved||saved.square_order_id!==orderId)throw new Error("square_terminal_order_persist_failed")
 }else{
  const fetched=await squareRequest<{order?:{id?:string;state?:string;location_id?:string;total_money?:{amount?:number;currency?:string}}}>(c.environment,token,"/v2/orders/"+encodeURIComponent(orderId))
  const order=fetched.order
  if(!order||order.id!==orderId||order.state!=="OPEN"||order.location_id!==c.location_id||order.total_money?.amount!==expectedAmount||order.total_money?.currency!==currency)throw new Error("square_terminal_order_reconciliation_conflict")
 }
 return{...local,square_order_id:orderId}
}
async function createTerminalCheckout(s:SupabaseClient,c:SquareConnection,local:Record<string,any>,token:string){
 const device=c.environment==="sandbox"?(process.env.SQUARE_SANDBOX_DEVICE_ID||""):(c.device_id||"")
 if(!device)throw new Error(c.environment==="sandbox"?"square_sandbox_device_id_missing":"square_terminal_not_paired")
 const withOrder=await ensureTerminalOrder(s,c,local,token)
 const result=await squareRequest<{checkout?:{id:string;status:string}}>(c.environment,token,"/v2/terminals/checkouts",{method:"POST",body:JSON.stringify({idempotency_key:withOrder.idempotency_key,checkout:{order_id:withOrder.square_order_id,amount_money:{amount:Number(withOrder.amount_cents),currency:withOrder.currency||"USD"},...(Number(withOrder.tip_cents)>0?{tip_money:{amount:Number(withOrder.tip_cents),currency:withOrder.currency||"USD"}}:{}),reference_id:withOrder.id,note:"Copiloto V7 "+withOrder.id,device_options:{device_id:device,show_itemized_cart:true,skip_receipt_screen:true,tip_settings:{allow_tipping:false}}}})})
 if(!result.checkout?.id)throw new Error("square_checkout_id_missing")
 const now=new Date().toISOString()
 const{data:saved,error}=await s.from("crm_square_checkouts").update({square_checkout_id:result.checkout.id,status:result.checkout.status||"PENDING",updated_at:now}).eq("id",withOrder.id).eq("user_id",withOrder.user_id).select("id").maybeSingle()
 if(error||!saved)throw new Error("square_checkout_persist_failed")
 return{...withOrder,square_checkout_id:result.checkout.id,status:result.checkout.status||"PENDING",updated_at:now}
}
export async function reconcileSquareCheckout(s:SupabaseClient,l:Record<string,any>){
 if(["COMPLETED","CANCELED","CANCELLED","FAILED"].includes(l.status))return l
 const c=await getSquareConnection(s,l.user_id);if(!c||c.status!=="connected")return l
 const token=await getSquareAccessToken(s,c)
 let current=l
 if(!current.square_checkout_id){
  try{current=await createTerminalCheckout(s,c,current,token)}
  catch(e){const status=(e as{status?:number}).status;if(status&&status>=400&&status<500)await s.from("crm_square_checkouts").update({status:"FAILED",error_code:"square_create_rejected",updated_at:new Date().toISOString()}).eq("id",l.id).eq("user_id",l.user_id);throw e}
 }
 const result=await squareRequest<{checkout?:{status:string;payment_ids?:string[]}}>(c.environment,token,"/v2/terminals/checkouts/"+encodeURIComponent(current.square_checkout_id)),checkout=result.checkout
 if(!checkout)return current
 if(["CANCELED","CANCELLED"].includes(checkout.status)){const{data:saved,error}=await s.from("crm_square_checkouts").update({status:"CANCELED",updated_at:new Date().toISOString()}).eq("id",l.id).eq("user_id",l.user_id).select("id").maybeSingle();if(error||!saved)throw new Error("square_checkout_status_persist_failed");return{...current,status:"CANCELED"}}
 if(checkout.status!=="COMPLETED"||!Array.isArray(checkout.payment_ids)||checkout.payment_ids.length!==1){
  if(["PENDING","IN_PROGRESS"].includes(checkout.status)&&checkout.status!==current.status){const{data:saved,error}=await s.from("crm_square_checkouts").update({status:checkout.status,updated_at:new Date().toISOString()}).eq("id",l.id).eq("user_id",l.user_id).select("id").maybeSingle();if(error||!saved)throw new Error("square_checkout_status_persist_failed");return{...current,status:checkout.status}}
  return current
 }
 const pr=await squareRequest<{payment?:{id:string;status:string;amount_money?:{amount:number;currency:string};tip_money?:{amount:number;currency:string};total_money?:{amount:number;currency:string};location_id?:string;receipt_url?:string;created_at?:string}}>(c.environment,token,"/v2/payments/"+encodeURIComponent(checkout.payment_ids[0])),p=pr.payment
 const expectedAmount=Number(l.amount_cents),expectedTip=Number(l.tip_cents)||0,expectedTotal=expectedAmount+expectedTip
 if(!p||p.status!=="COMPLETED"||p.amount_money?.amount!==expectedAmount||p.amount_money?.currency!==l.currency||(Number(p.tip_money?.amount)||0)!==expectedTip||p.total_money?.amount!==expectedTotal||p.total_money?.currency!==l.currency||(c.location_id&&p.location_id!==c.location_id))return current
 const now=new Date().toISOString(),admin=crmSupabaseAdmin()
 if(!admin)throw new Error("square_settlement_server_storage_not_configured")
 const{error}=await admin.rpc("crm_square_complete_checkout",{p_user_id:l.user_id,p_checkout_id:l.id,p_payment_id:p.id,p_receipt_url:p.receipt_url||null,p_paid_at:p.created_at||now})
 if(error)throw new Error("square_reservation_payment_settlement_failed")
 return{...current,status:"COMPLETED",payment_id:p.id,receipt_url:p.receipt_url||null,completed_at:now,updated_at:now}
}
async function createTerminalReceiptAction(s:SupabaseClient,c:SquareConnection,l:Record<string,any>,token:string){
 const result=await squareRequest<{action?:{id:string;status:string}}>(c.environment,token,"/v2/terminals/actions",{method:"POST",body:JSON.stringify({idempotency_key:l.idempotency_key,action:{device_id:c.device_id,type:"RECEIPT",receipt_options:{payment_id:l.payment_id,is_duplicate:!!l.is_duplicate,print_only:true}}})})
 if(!result.action?.id)throw new Error("square_receipt_action_id_missing")
 const now=new Date().toISOString()
 const{data:saved,error}=await s.from("crm_square_receipt_actions").update({square_action_id:result.action.id,status:result.action.status||"PENDING",updated_at:now}).eq("id",l.id).eq("user_id",l.user_id).select("id").maybeSingle()
 if(error||!saved)throw new Error("square_receipt_action_persist_failed")
 return{...l,square_action_id:result.action.id,status:result.action.status||"PENDING",updated_at:now}
}
export async function reconcileSquareReceiptAction(s:SupabaseClient,l:Record<string,any>){
 if(l.status==="COMPLETED")return l
 const c=await getSquareConnection(s,l.user_id);if(!c||c.status!=="connected"||c.environment!=="production"||!c.device_id)return l
 const token=await getSquareAccessToken(s,c)
 const{data:r}=await s.from("crm_reservations").select("id,paid,payment_method,pay_via,pay_ref").eq("id",l.reservation_id).eq("user_id",l.user_id).maybeSingle()
 if(!r||!r.paid||r.pay_ref!==l.payment_id)throw new Error("square_receipt_payment_mismatch")
 const method=String(r.payment_method||""),payVia=String(r.pay_via||"")
 const external=method==="Zelle"?{type:"BANK_TRANSFER",source:"Zelle"}:method==="Venmo"?{type:"OTHER",source:"Venmo"}:method==="Bank Transfer"?{type:"BANK_TRANSFER",source:"Bank Transfer"}:method==="Cash App"?{type:"OTHER",source:"Cash App"}:null
 const squareCard=(method==="Square"&&["Square Terminal","Square Invoice Card"].includes(payVia))
 const squareCashApp=(method==="Cash App"&&payVia==="Square Cash App Pay")
 const methodAllowed=squareCard||squareCashApp||
  (["Efectivo","Cash"].includes(method)&&payVia==="Square Cash")||
  (!!external&&payVia==="Square External")
 if(!methodAllowed)throw new Error("square_receipt_payment_mismatch")
 const verified=await squareRequest<{payment?:{id?:string;status?:string;source_type?:string;location_id?:string;external_details?:{type?:string;source?:string};wallet_details?:{brand?:string}}}>(c.environment,token,"/v2/payments/"+encodeURIComponent(l.payment_id))
 const p=verified.payment
 const providerMatches=!!p&&p.id===l.payment_id&&p.status==="COMPLETED"&&(!c.location_id||p.location_id===c.location_id)&&
  (squareCard?["CARD","WALLET"].includes(String(p.source_type||"")):
   squareCashApp?p.source_type==="WALLET"&&p.wallet_details?.brand==="CASH_APP":
   ["Efectivo","Cash"].includes(method)?p.source_type==="CASH":
   p.source_type==="EXTERNAL"&&p.external_details?.type===external?.type&&p.external_details?.source===external?.source)
 if(!providerMatches)throw new Error("square_receipt_provider_payment_mismatch")
 let current=l
 if(!current.square_action_id){
  try{current=await createTerminalReceiptAction(s,c,current,token)}
  catch(e){const status=(e as{status?:number}).status;if(status&&status>=400&&status<500)await s.from("crm_square_receipt_actions").update({status:"FAILED",error_code:"square_receipt_rejected",updated_at:new Date().toISOString()}).eq("id",l.id).eq("user_id",l.user_id);throw e}
 }
 const result=await squareRequest<{action?:{id:string;status:string;type:string;receipt_options?:{payment_id?:string}}}>(c.environment,token,"/v2/terminals/actions/"+encodeURIComponent(current.square_action_id)),a=result.action
 if(!a||a.type!=="RECEIPT"||a.receipt_options?.payment_id!==l.payment_id)return current
 const now=new Date().toISOString()
 if(a.status==="COMPLETED"){const{data:saved,error}=await s.from("crm_reservations").update({receipt_choice:l.is_duplicate?"reprint":"print",updated_at:now}).eq("id",l.reservation_id).eq("user_id",l.user_id).select("id").maybeSingle();if(error||!saved)throw new Error("square_receipt_choice_persist_failed")}
 if(["COMPLETED","CANCELED","CANCELLED","FAILED"].includes(a.status)||current.status!==a.status){const{data:saved,error}=await s.from("crm_square_receipt_actions").update({status:a.status,updated_at:now}).eq("id",l.id).eq("user_id",l.user_id).select("id").maybeSingle();if(error||!saved)throw new Error("square_receipt_action_status_persist_failed")}
 return{...current,status:a.status,updated_at:now}
}
