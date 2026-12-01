import{randomUUID}from"node:crypto"
import{NextResponse}from"next/server"
import{calculateSquareCheckoutBreakdown,getCrmMfaSession,getSquareConnection,reconcileSquareCheckout}from"@/lib/crm/square"
export const runtime="nodejs",dynamic="force-dynamic"
export async function POST(req:Request){
 const auth=await getCrmMfaSession();if(!auth.session)return NextResponse.json({error:auth.error},{status:auth.error==="mfa_required"?403:401});const s=auth.session
 let b:{reservationIds?:unknown};try{b=await req.json()}catch{return NextResponse.json({error:"invalid_body"},{status:400})}
 const ids=Array.isArray(b.reservationIds)?[...new Set(b.reservationIds.filter((x):x is string=>typeof x==="string"&&x.length<=64))]:[]
 if(!ids.length||ids.length>20)return NextResponse.json({error:"invalid_reservation_ids"},{status:400})
 try{
  const c=await getSquareConnection(s.supabase,s.userId)
  if(!c||c.status!=="connected")return NextResponse.json({error:"square_not_connected"},{status:409})
  if(c.environment==="production"&&process.env.SQUARE_LIVE_PAYMENTS_ENABLED!=="true")return NextResponse.json({error:"live_payments_disabled",message:"Live payments are disabled."},{status:403})
  if(c.environment==="sandbox"&&!process.env.SQUARE_SANDBOX_DEVICE_ID)return NextResponse.json({error:"square_sandbox_device_id_missing"},{status:409})
  if(c.environment==="production"&&!c.device_id)return NextResponse.json({error:"square_terminal_not_paired"},{status:409})
  const{data:rows,error}=await s.supabase.from("crm_reservations").select("id,status,paid,fare,fare_all_in,tolls,tip_amount,wait_minutes,pickup_kind,arrived_at,flight_status,flight_landed_at").in("id",ids).eq("user_id",s.userId)
  if(error){
   if(String(error.message||"").includes("tip_amount"))return NextResponse.json({error:"reservation_tip_migration_required",message:"Trip tip storage is not installed. Square checkout is blocked until the approved CRM migration is applied."},{status:409})
   return NextResponse.json({error:"reservation_read_failed"},{status:502})
  }
  if(!rows||rows.length!==ids.length)return NextResponse.json({error:"reservation_read_failed"},{status:404})
  if(rows.some(r=>r.paid||r.status==="Cancelled"))return NextResponse.json({error:"reservation_not_chargeable"},{status:409})
  const breakdown=calculateSquareCheckoutBreakdown(rows),amount=breakdown.totalCents
  const{data:pending}=await s.supabase.from("crm_square_checkouts").select("id,status,amount_cents,tip_cents,reservation_ids").eq("user_id",s.userId).in("status",["CREATING","PENDING","IN_PROGRESS"]).overlaps("reservation_ids",ids).order("created_at",{ascending:false}).limit(1).maybeSingle()
  if(pending){
   const same=Array.isArray(pending.reservation_ids)&&pending.reservation_ids.length===ids.length&&ids.every(id=>pending.reservation_ids.includes(id))
   if(same&&Number(pending.amount_cents)===breakdown.amountCents&&Number(pending.tip_cents||0)===breakdown.tipCents)return NextResponse.json({ok:true,checkoutId:pending.id,status:pending.status,amountCents:amount,baseAmountCents:breakdown.amountCents,tipCents:breakdown.tipCents,reused:true})
   return NextResponse.json({error:same?"reservation_checkout_amount_changed":"reservation_checkout_in_progress"},{status:409})
  }
  const id=randomUUID(),key=randomUUID()
  const{error:insertError}=await s.supabase.from("crm_square_checkouts").insert({id,user_id:s.userId,reservation_ids:ids,amount_cents:breakdown.amountCents,tip_cents:breakdown.tipCents,currency:"USD",idempotency_key:key,environment:c.environment,status:"CREATING",created_at:new Date().toISOString(),updated_at:new Date().toISOString()})
  if(insertError){
   if(String(insertError.message||"").includes("tip_cents"))return NextResponse.json({error:"square_tip_breakdown_migration_required",message:"Square tip breakdown storage is not installed. Checkout is blocked until the approved CRM migration is applied."},{status:409})
   return NextResponse.json({error:"square_checkout_record_failed"},{status:502})
  }
  const{data:local}=await s.supabase.from("crm_square_checkouts").select("*").eq("id",id).eq("user_id",s.userId).single()
  try{
   const current=await reconcileSquareCheckout(s.supabase,local)
   return NextResponse.json({ok:true,checkoutId:id,status:current.status,amountCents:amount,baseAmountCents:breakdown.amountCents,tipCents:breakdown.tipCents})
  }catch(e){
   const status=(e as{status?:number}).status
   if(status&&status>=400&&status<500)return NextResponse.json({error:"square_checkout_rejected"},{status:502})
   return NextResponse.json({ok:true,checkoutId:id,status:"CREATING",amountCents:amount,baseAmountCents:breakdown.amountCents,tipCents:breakdown.tipCents,retryable:true},{status:202})
  }
 }catch(e){const status=(e as{status?:number}).status;return NextResponse.json({error:e instanceof Error?e.message:"square_checkout_failed"},{status:status===403?403:502})}
}
