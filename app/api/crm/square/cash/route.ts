import { createHash } from "node:crypto"
import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { calculateSquareCheckoutBreakdown, getCrmMfaSession, getSquareAccessToken, getSquareConnection, squareRequest } from "@/lib/crm/square"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Money = { amount?: number; currency?: string }
type OrderResponse = { order?: { id?: string; state?: string; location_id?: string; total_money?: Money; tenders?: Array<{ payment_id?: string; id?: string }> } }
type PaymentResponse = { payment?: { id?: string; status?: string; source_type?: string; location_id?: string; order_id?: string; created_at?: string; amount_money?: Money; tip_money?: Money; total_money?: Money; receipt_url?: string; cash_details?: { buyer_supplied_money?: Money; change_back_money?: Money } } }
const stableKey=(prefix:string,id:string)=>createHash("sha256").update(prefix+id).digest("hex").slice(0,40)
export async function POST(req:Request){
 const auth=await getCrmMfaSession()
 if(!auth.session)return NextResponse.json({error:auth.error},{status:auth.error==="mfa_required"?403:401})
 const s=auth.session,admin=crmSupabaseAdmin()
 if(!admin)return NextResponse.json({error:"square_cash_server_storage_not_configured"},{status:503})
 let body:{reservationId?:unknown;cashTenderedCents?:unknown}
 try{body=await req.json()}catch{return NextResponse.json({error:"invalid_body"},{status:400})}
 const reservationId=typeof body.reservationId==="string"?body.reservationId:"",cashTenderedCents=Number(body.cashTenderedCents)
 if(!reservationId||reservationId.length>80||!Number.isSafeInteger(cashTenderedCents)||cashTenderedCents<=0)return NextResponse.json({error:"invalid_square_cash_payment"},{status:400})
 try{
  const connection=await getSquareConnection(s.supabase,s.userId)
  if(!connection||connection.status!=="connected")return NextResponse.json({error:"square_not_connected"},{status:409})
  if(connection.environment==="production"&&process.env.SQUARE_LIVE_PAYMENTS_ENABLED!=="true")return NextResponse.json({error:"live_payments_disabled"},{status:403})
  if(!connection.location_id)return NextResponse.json({error:"square_location_required"},{status:409})
  const scopes=["PAYMENTS_WRITE","PAYMENTS_READ","ORDERS_WRITE","ORDERS_READ"]
  if(!scopes.every(scope=>connection.scopes?.includes(scope)))return NextResponse.json({error:"square_cash_scopes_required",requiredScopes:scopes},{status:409})
  const{data:reservation,error:readError}=await s.supabase.from("crm_reservations").select("id,user_id,status,paid,payment_method,pay_via,pay_ref,cash_tendered,cash_change,paid_at,fare,fare_all_in,tolls,tip_amount,wait_minutes,pickup_kind,arrived_at,flight_status,flight_landed_at").eq("id",reservationId).eq("user_id",s.userId).maybeSingle()
  if(readError){if(String(readError.message||"").includes("tip_amount"))return NextResponse.json({error:"reservation_tip_migration_required"},{status:409});return NextResponse.json({error:"reservation_read_failed"},{status:502})}
  if(!reservation)return NextResponse.json({error:"reservation_not_found"},{status:404})
  if(reservation.paid){
   if(["Efectivo","Cash"].includes(String(reservation.payment_method||""))&&reservation.pay_via==="Square Cash"&&reservation.pay_ref){
    const{data:existing,error:existingError}=await admin.from("crm_payment_events").select("id,amount_cents,provider_reference").eq("user_id",s.userId).eq("reservation_id",reservationId).eq("provider","square_cash").eq("provider_reference",reservation.pay_ref).eq("verification_status","provider_verified").maybeSingle()
    if(existingError)return NextResponse.json({error:"square_cash_audit_read_failed"},{status:502})
    if(existing)return NextResponse.json({ok:true,eventId:existing.id,paymentId:reservation.pay_ref,sourceType:"CASH",amountCents:Number(existing.amount_cents),cashTenderedCents:Math.round(Number(reservation.cash_tendered||0)*100),cashChangeCents:Math.round(Number(reservation.cash_change||0)*100),paidAt:reservation.paid_at||null,reused:true})
   }
   return NextResponse.json({error:"reservation_not_payable"},{status:409})
  }
  if(["Canceled","Cancelled"].includes(String(reservation.status||"")))return NextResponse.json({error:"reservation_not_payable"},{status:409})
  const breakdown=calculateSquareCheckoutBreakdown([reservation]),totalCents=breakdown.totalCents
  if(cashTenderedCents<totalCents)return NextResponse.json({error:"cash_tendered_below_amount_due",amountDueCents:totalCents},{status:400})
  const changeCents=cashTenderedCents-totalCents
  const{data:activeCheckout,error:checkoutError}=await s.supabase.from("crm_square_checkouts").select("id").eq("user_id",s.userId).in("status",["CREATING","PENDING","IN_PROGRESS"]).contains("reservation_ids",[reservationId]).limit(1).maybeSingle()
  if(checkoutError)return NextResponse.json({error:"square_checkout_state_unavailable"},{status:502})
  if(activeCheckout)return NextResponse.json({error:"square_checkout_in_progress"},{status:409})
  const token=await getSquareAccessToken(s.supabase,connection)
  const orderResponse=await squareRequest<OrderResponse>(connection.environment,token,"/v2/orders",{method:"POST",body:JSON.stringify({
   idempotency_key:stableKey("copiloto-square-cash-order:",reservationId),
   order:{location_id:connection.location_id,reference_id:reservationId.slice(0,40),line_items:[{name:"Transportation service",quantity:"1",base_price_money:{amount:breakdown.amountCents,currency:"USD"}}]}
  })})
  const order=orderResponse.order
  if(!order?.id||!["OPEN","COMPLETED"].includes(String(order.state||""))||order.location_id!==connection.location_id||order.total_money?.amount!==breakdown.amountCents||order.total_money?.currency!=="USD")return NextResponse.json({error:"square_cash_order_not_verified"},{status:502})
  let payment:PaymentResponse["payment"]
  if(order.state==="COMPLETED"){
   const current=(await squareRequest<OrderResponse>(connection.environment,token,"/v2/orders/"+encodeURIComponent(order.id))).order
   const ids=(current?.tenders||[]).map(x=>x.payment_id||x.id).filter((x):x is string=>!!x)
   if(ids.length!==1)return NextResponse.json({error:"square_cash_completed_order_tender_unresolved"},{status:202})
   payment=(await squareRequest<PaymentResponse>(connection.environment,token,"/v2/payments/"+encodeURIComponent(ids[0]))).payment
  }else{
   payment=(await squareRequest<PaymentResponse>(connection.environment,token,"/v2/payments",{method:"POST",body:JSON.stringify({
    idempotency_key:stableKey("copiloto-square-cash-payment:",reservationId),source_id:"CASH",
    amount_money:{amount:breakdown.amountCents,currency:"USD"},...(breakdown.tipCents>0?{tip_money:{amount:breakdown.tipCents,currency:"USD"}}:{}),
    cash_details:{buyer_supplied_money:{amount:cashTenderedCents,currency:"USD"}},location_id:connection.location_id,
    order_id:order.id,reference_id:reservationId.slice(0,40),note:"Copiloto V7 — cash received by driver"
   })})).payment
  }
  const actualChange=Number(payment?.cash_details?.change_back_money?.amount??0)
  if(!payment?.id||payment.status!=="COMPLETED"||payment.source_type!=="CASH"||payment.location_id!==connection.location_id||payment.order_id!==order.id||
   payment.amount_money?.amount!==breakdown.amountCents||payment.amount_money?.currency!=="USD"||(Number(payment.tip_money?.amount)||0)!==breakdown.tipCents||
   payment.total_money?.amount!==totalCents||payment.total_money?.currency!=="USD"||payment.cash_details?.buyer_supplied_money?.amount!==cashTenderedCents||
   payment.cash_details?.buyer_supplied_money?.currency!=="USD"||actualChange!==changeCents||(changeCents>0&&payment.cash_details?.change_back_money?.currency!=="USD"))
   return NextResponse.json({error:"square_cash_payment_not_verified"},{status:409})
  const paidAt=payment.created_at&&Number.isFinite(Date.parse(payment.created_at))?new Date(payment.created_at).toISOString():new Date().toISOString()
  const{data:eventId,error:settleError}=await admin.rpc("crm_square_cash_settle",{p_user_id:s.userId,p_reservation_id:reservationId,p_payment_id:payment.id,p_order_id:order.id,p_base_amount_cents:breakdown.amountCents,p_tip_amount_cents:breakdown.tipCents,p_cash_tendered_cents:cashTenderedCents,p_cash_change_cents:changeCents,p_paid_at:paidAt})
  if(settleError||!eventId)return NextResponse.json({error:"square_cash_settlement_not_recorded"},{status:502})
  const{data:settled,error:verifyError}=await s.supabase.from("crm_reservations").select("id,paid,payment_method,pay_via,pay_ref,cash_tendered,cash_change,paid_at").eq("id",reservationId).eq("user_id",s.userId).maybeSingle()
  if(verifyError||!settled||!settled.paid||settled.pay_ref!==payment.id||!["Efectivo","Cash"].includes(String(settled.payment_method||"")))return NextResponse.json({error:"square_cash_payment_recorded_review_required",paymentId:payment.id},{status:409})
  return NextResponse.json({ok:true,eventId,paymentId:payment.id,orderId:order.id,sourceType:"CASH",amountCents:totalCents,cashTenderedCents,cashChangeCents:changeCents,paidAt:settled.paid_at||paidAt,receiptUrl:payment.receipt_url||null})
 }catch(error){const status=(error as{status?:number}).status;return NextResponse.json({error:error instanceof Error?error.message:"square_cash_payment_failed"},{status:status===403?403:status&&status>=400&&status<500?status:502})}
}
