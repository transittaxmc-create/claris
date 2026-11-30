import{NextResponse}from"next/server"
import{getCrmMfaSession,getSquareAccessToken,getSquareConnection,reconcileSquareCheckout,squareRequest}from"@/lib/crm/square"
export const runtime="nodejs",dynamic="force-dynamic"
export async function POST(_req:Request,ctx:{params:Promise<{id:string}>}){
 const auth=await getCrmMfaSession();if(!auth.session)return NextResponse.json({error:auth.error},{status:auth.error==="mfa_required"?403:401});const s=auth.session
 const{id}=await ctx.params,{data,error}=await s.supabase.from("crm_square_checkouts").select("*").eq("id",id).eq("user_id",s.userId).maybeSingle()
 if(error||!data)return NextResponse.json({error:"square_checkout_not_found"},{status:404})
 try{
  let current=await reconcileSquareCheckout(s.supabase,data)
  if(["COMPLETED","CANCELED","CANCELLED","FAILED"].includes(current.status))return NextResponse.json({ok:true,status:current.status,payment_id:current.payment_id||null})
  if(!current.square_checkout_id)return NextResponse.json({ok:true,status:"CREATING",pending:true},{status:202})
  const c=await getSquareConnection(s.supabase,s.userId);if(!c||c.status!=="connected")return NextResponse.json({error:"square_not_connected"},{status:409})
  const token=await getSquareAccessToken(s.supabase,c)
  try{await squareRequest(c.environment,token,"/v2/terminals/checkouts/"+encodeURIComponent(current.square_checkout_id)+"/cancel",{method:"POST",body:"{}"})}catch(e){const status=(e as{status?:number}).status;if(status&&status!==404&&status!==409)throw e}
  current=await reconcileSquareCheckout(s.supabase,current)
  if(current.status==="COMPLETED")return NextResponse.json({ok:true,status:current.status,payment_id:current.payment_id||null})
  if(current.status==="CANCELED"||current.status==="CANCELLED")return NextResponse.json({ok:true,status:current.status})
  return NextResponse.json({ok:true,status:current.status,pending:true},{status:202})
 }catch{return NextResponse.json({error:"square_cancel_unverified"},{status:502})}
}
