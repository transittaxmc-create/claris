import{NextResponse}from"next/server"
import{verifySquareWebhookSignature}from"@/lib/crm/square"
export const runtime="nodejs",dynamic="force-dynamic"
export async function POST(req:Request){
 const raw=await req.text(),signature=req.headers.get("x-square-hmacsha256-signature")||"",notificationUrl=process.env.SQUARE_WEBHOOK_NOTIFICATION_URL||""
 if(!verifySquareWebhookSignature(raw,signature,notificationUrl))return NextResponse.json({error:"invalid_signature"},{status:401})
 let event:Record<string,any>;try{event=JSON.parse(raw)}catch{return NextResponse.json({error:"invalid_json"},{status:400})}
 if(!event.event_id||!event.type||!event.merchant_id)return NextResponse.json({error:"invalid_event"},{status:400})
 // Deliberately stateless: webhook deliveries have no side effects and duplicates
 // are harmless. Authenticated owner-session polling remains the payment source
 // of truth. No Supabase service-role key or RLS bypass is used.
 return NextResponse.json({ok:true,accepted:true,stateless:true})
}
