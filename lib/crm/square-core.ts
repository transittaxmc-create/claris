import {createHmac,createCipheriv,createDecipheriv,randomBytes,timingSafeEqual} from "node:crypto"
function key():Buffer{const raw=process.env.SQUARE_TOKEN_ENCRYPTION_KEY||"";if(/^[0-9a-f]{64}$/i.test(raw))return Buffer.from(raw,"hex");const b=Buffer.from(raw,"base64");if(b.length===32)return b;throw new Error("square_encryption_key_not_configured")}
export function encryptSquareToken(v:string):string{const iv=randomBytes(12),c=createCipheriv("aes-256-gcm",key(),iv),data=Buffer.concat([c.update(v,"utf8"),c.final()]);return[iv.toString("base64url"),c.getAuthTag().toString("base64url"),data.toString("base64url")].join(".")}
export function decryptSquareToken(v:string):string{const[i,t,d]=v.split(".");if(!i||!t||!d)throw new Error("square_token_ciphertext_invalid");const c=createDecipheriv("aes-256-gcm",key(),Buffer.from(i,"base64url"));c.setAuthTag(Buffer.from(t,"base64url"));return Buffer.concat([c.update(Buffer.from(d,"base64url")),c.final()]).toString("utf8")}
export function createOAuthState(userId:string):string{const p=userId+"."+randomBytes(24).toString("base64url"),s=process.env.SQUARE_OAUTH_STATE_SECRET||"";if(s.length<32)throw new Error("square_oauth_state_secret_not_configured");return p+"."+createHmac("sha256",s).update(p).digest("base64url")}
export function verifyOAuthState(v:string):string|null{const p=v.split("."),s=process.env.SQUARE_OAUTH_STATE_SECRET||"";if(p.length!==3||!p.every(Boolean)||s.length<32)return null;const a=createHmac("sha256",s).update(p[0]+"."+p[1]).digest(),b=Buffer.from(p[2],"base64url");return a.length===b.length&&timingSafeEqual(a,b)?p[0]:null}
export function verifySquareWebhookSignature(body:string,sig:string,url:string):boolean{const s=process.env.SQUARE_WEBHOOK_SIGNATURE_KEY||"";if(!s||!sig||!url)return false;const a=createHmac("sha256",s).update(url+body).digest(),b=Buffer.from(sig,"base64");return a.length===b.length&&timingSafeEqual(a,b)}
export type SquareCheckoutBreakdown = { amountCents: number; tipCents: number; totalCents: number }

export function calculateSquareCheckoutBreakdown(rows:Array<{fare?:number|string|null;fare_all_in?:boolean|null;tip?:number|string|null;tip_amount?:number|string|null;tolls?:number|string|null;wait_minutes?:string|null;pickup_kind?:string|null;arrived_at?:string|null;flight_status?:string|null;flight_landed_at?:string|null}>):SquareCheckoutBreakdown{
 let amountCents=0,tipCents=0
 for(const r of rows){
  const fare=Number(r.fare)||0,tolls=Number(r.tolls)||0
  const tipLegacy=r.tip==null?0:Number(r.tip),tipAmount=r.tip_amount==null?0:Number(r.tip_amount)
  if(!Number.isFinite(tipLegacy)||tipLegacy<0||!Number.isFinite(tipAmount)||tipAmount<0)throw new Error("square_invalid_tip_amount")
  const tip=Math.max(tipLegacy,tipAmount)
  const a=r.flight_status==="landed"&&r.flight_landed_at?r.flight_landed_at:r.arrived_at||""
  const elapsed=a&&Number.isFinite(Date.parse(a))?Math.max(0,Math.floor((Date.now()-Date.parse(a))/60000)):Math.max(0,Math.floor(Number(r.wait_minutes)||0))
  const grace=r.pickup_kind==="airport"?30:15
  const fareAndTrip=r.fare_all_in?fare:fare+tolls+Math.max(0,elapsed-grace)
  const lineTotalCents=Math.round((fareAndTrip+tip)*100)
  const lineTipCents=Math.round(tip*100)
  amountCents+=lineTotalCents-lineTipCents
  tipCents+=lineTipCents
 }
 const totalCents=amountCents+tipCents
 if(!Number.isSafeInteger(amountCents)||amountCents<=0||!Number.isSafeInteger(tipCents)||tipCents<0||!Number.isSafeInteger(totalCents)||totalCents>99999999)throw new Error("square_invalid_checkout_amount")
 return{amountCents,tipCents,totalCents}
}

export function calculateSquareCheckoutCents(rows:Array<{fare?:number|string|null;fare_all_in?:boolean|null;tip?:number|string|null;tip_amount?:number|string|null;tolls?:number|string|null;wait_minutes?:string|null;pickup_kind?:string|null;arrived_at?:string|null;flight_status?:string|null;flight_landed_at?:string|null}>):number{
 return calculateSquareCheckoutBreakdown(rows).totalCents
}

export function buildSquareAuthorizationUrl(baseUrl:string,clientId:string,scopes:string[],state:string,environment:"sandbox"|"production"):URL{
 if(!clientId||!state||!scopes.length||scopes.some(x=>!x.trim()))throw new Error("square_oauth_authorize_parameters_invalid")
 const url=new URL("/oauth2/authorize",baseUrl)
 url.searchParams.set("client_id",clientId)
 url.searchParams.set("scope",scopes.join(" "))
 url.searchParams.set("state",state)
 url.searchParams.set("session",environment==="production"?"false":"true")
 return url
}
export function buildSquareAuthorizationCodeTokenBody(clientId:string,clientSecret:string,code:string){
 if(!clientId||!clientSecret||!code)throw new Error("square_oauth_token_parameters_invalid")
 return{client_id:clientId,client_secret:clientSecret,code,grant_type:"authorization_code" as const}
}

export function isSquareAccessTokenFresh(expiresAt:string|null|undefined,refreshedAt:string|null|undefined,now=Date.now(),refreshIntervalMs=7*24*60*60*1000):boolean{
 const expiry=expiresAt?Date.parse(expiresAt):NaN,lastRefresh=refreshedAt?Date.parse(refreshedAt):NaN
 return Number.isFinite(expiry)&&Number.isFinite(lastRefresh)&&expiry>now+refreshIntervalMs&&lastRefresh>now-refreshIntervalMs
}
