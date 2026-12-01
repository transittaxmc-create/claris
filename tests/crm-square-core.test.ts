import assert from"node:assert/strict";import{readFileSync}from"node:fs";import{createHmac}from"node:crypto";import{test}from"node:test";import{buildSquareAuthorizationCodeTokenBody,buildSquareAuthorizationUrl,calculateSquareCheckoutBreakdown,calculateSquareCheckoutCents,createOAuthState,isSquareAccessTokenFresh,decryptSquareToken,encryptSquareToken,verifyOAuthState,verifySquareWebhookSignature}from"../lib/crm/square-core.ts";process.env.SQUARE_TOKEN_ENCRYPTION_KEY=Buffer.alloc(32,7).toString("base64");process.env.SQUARE_OAUTH_STATE_SECRET="test-only-square-state-secret-32-bytes-minimum";process.env.SQUARE_WEBHOOK_SIGNATURE_KEY="test-square-webhook-signature-key";
test("AES-GCM tokens",()=>{const x=encryptSquareToken("test-token");assert.notEqual(x,"test-token");assert.equal(decryptSquareToken(x),"test-token");assert.throws(()=>decryptSquareToken(x.slice(0,-2)+"xx"))});
test("owner-bound OAuth state",()=>{const x=createOAuthState("11111111-1111-4111-8111-111111111111");assert.equal(verifyOAuthState(x),"11111111-1111-4111-8111-111111111111");assert.equal(verifyOAuthState(x+"x"),null)});
test("raw-body webhook signature",()=>{const b='{"event_id":"evt1"}',u="https://example.test/api/crm/square/webhook",s=createHmac("sha256",process.env.SQUARE_WEBHOOK_SIGNATURE_KEY!).update(u+b).digest("base64");assert.equal(verifySquareWebhookSignature(b,s,u),true);assert.equal(verifySquareWebhookSignature(b+" ",s,u),false)});
test("all-in and airport wait grace",()=>{const a=new Date(Date.now()-60*60000).toISOString(),c=calculateSquareCheckoutCents([{fare:100,fare_all_in:true,tolls:20,wait_minutes:"60",pickup_kind:"standard",arrived_at:a},{fare:50,fare_all_in:false,tolls:10,wait_minutes:"60",pickup_kind:"airport",arrived_at:a}]);assert.equal(c,19000)});

const squareCheckoutRoute=readFileSync(new URL("../app/api/crm/square/checkout/route.ts",import.meta.url),"utf8")
const crmScreen=readFileSync(new URL("../components/copiloto/crm-screen.tsx",import.meta.url),"utf8")
const sendRoute=readFileSync(new URL("../app/api/crm/send/route.ts",import.meta.url),"utf8")
const approvalRoute=readFileSync(new URL("../app/api/crm/messages/approve/route.ts",import.meta.url),"utf8")
const outboxHelper=readFileSync(new URL("../lib/crm/outbox.ts",import.meta.url),"utf8")
const crmStateRoute=readFileSync(new URL("../app/api/crm/state/route.ts",import.meta.url),"utf8")
const crmCloud=readFileSync(new URL("../lib/crm/crm-cloud.ts",import.meta.url),"utf8")
const receiptSheets=readFileSync(new URL("../components/copiloto/crm/sheets.tsx",import.meta.url),"utf8")
const squareServer=readFileSync(new URL("../lib/crm/square.ts",import.meta.url),"utf8")
const paymentAuditRoute=readFileSync(new URL("../app/api/crm/reservations/[id]/payment-method/route.ts",import.meta.url),"utf8")
const paymentAuditMigration=readFileSync(new URL("../supabase/migrations/20261201160000_crm_payment_events.sql",import.meta.url),"utf8")
const receiptUi=readFileSync(new URL("../components/copiloto/crm/sheets.tsx",import.meta.url),"utf8")






test("payment audit ledger is append-only and Square settlements are provider-verified",()=>{
 assert.ok(paymentAuditMigration.includes("create table if not exists public.crm_payment_events"))
 assert.ok(paymentAuditMigration.includes("enable row level security"))
 assert.ok(paymentAuditMigration.includes("crm_payment_events_append_only"))
 assert.ok(paymentAuditMigration.includes("crm_payment_events_append_only"))
 assert.ok(paymentAuditMigration.includes("crm_correct_payment_method"))
 assert.ok(paymentAuditMigration.includes("app.crm_payment_source','square_api'"))
 assert.ok(paymentAuditMigration.includes("app.crm_payment_amount_cents"))
 assert.ok(paymentAuditRoute.includes('new Set(["Efectivo", "Zelle", "Venmo", "Cash App", "Square"])'))
 assert.ok(paymentAuditRoute.includes("crm_reservation_not_paid"))
 assert.ok(receiptUi.includes("CORRECT PAYMENT METHOD"))
 assert.ok(receiptUi.includes("VIEW PAYMENT AUDIT"))
 assert.ok(receiptUi.includes("SAVE CORRECTION"))
 assert.ok(receiptUi.includes("The payment status and receipt snapshot were not changed."))
})
test("payment correction route requires MFA, records an audit reason and reads immutable history",()=>{
 assert.ok(paymentAuditRoute.includes("getCrmMfaSession"))
 assert.ok(paymentAuditRoute.includes("crm_correct_payment_method"))
 assert.ok(paymentAuditRoute.includes("p_reservation_id: id"))
 assert.ok(paymentAuditRoute.includes("p_reason: body.reason.trim()"))
 assert.ok(paymentAuditRoute.includes("crm_payment_events"))
 assert.ok(paymentAuditRoute.includes("payment_audit_migration_required"))
 assert.ok(paymentAuditRoute.includes(".limit(100)"))
})
test("Square checkout includes each reservation tip exactly once after all-in fare rules",()=>{
 const rows=[
  {fare:100,fare_all_in:true,tolls:20,tip_amount:5},
  {fare:50,fare_all_in:false,tolls:10,wait_minutes:"0",tip_amount:3},
 ]
 const breakdown=calculateSquareCheckoutBreakdown(rows)
 assert.deepEqual(breakdown,{amountCents:16000,tipCents:800,totalCents:16800})
 assert.equal(calculateSquareCheckoutCents(rows),16800)
 assert.throws(()=>calculateSquareCheckoutCents([{fare:100,tip_amount:-1}]),/square_invalid_tip_amount/)
 assert.match(squareServer,/tip_money/)
 assert.match(squareServer,/tip_settings:\{allow_tipping:false\}/)
 assert.match(squareServer,/expectedTip/)
 assert.match(squareServer,/total_money\?\.amount!==expectedTotal/)
 assert.match(squareCheckoutRoute,/fare_all_in,tolls,tip_amount,wait_minutes/)
 assert.match(squareCheckoutRoute,/reservation_tip_migration_required/)
 assert.match(squareCheckoutRoute,/square_tip_breakdown_migration_required/)
 assert.match(squareCheckoutRoute,/Number\(pending\.amount_cents\)===breakdown\.amountCents/)
 assert.match(crmCloud,/tip_amount: typeof r\.tipAmount/)
 assert.match(crmCloud,/tipAmount: typeof r\.tip_amount/)
})

test("SMS approval is persisted in the owner-scoped cloud outbox with a separate recipient",()=>{
 assert.match(sendRoute,/select\("id, send_state, approved_reply, to_phone"\)/)
 assert.match(sendRoute,/\.eq\("user_id", s\.userId\)/)
 assert.match(sendRoute,/to_phone: to/)
 assert.match(sendRoute,/send_state: "queued"/)
 assert.match(sendRoute,/\.or\("send_state\.is\.null,send_state\.eq\.,send_state\.eq\.failed"\)/)
 assert.match(sendRoute,/message_already_dispatched/)
})

test("device sync cannot overwrite server-owned outbox approval or dispatch fields",()=>{
 const start=crmStateRoute.indexOf("if (Array.isArray(body.upsertMessages)")
 const end=crmStateRoute.indexOf("if (Array.isArray(body.deleteMessageIds)",start)
 const action=crmStateRoute.slice(start,end)
 for (const field of ["status: _status","approved_at: _approvedAt","approved_reply: _approvedReply","sent_at: _sentAt","send_state: _sendState","send_error: _sendError","send_via: _sendVia","dispatched_at: _dispatchedAt"]) {
  assert.ok(action.includes(field), "server-owned field not stripped: "+field)
 }
 assert.match(action,/upsert\(safeRows/)
 assert.doesNotMatch(action,/upsert\(rows/)
})

test("outbox shows queued only after authenticated cloud sync and queue acknowledgement",()=>{
 const start=crmScreen.indexOf("const queueOutgoing = useCallback(")
 const end=crmScreen.indexOf("/* ── Enlace automático",start)
 const action=crmScreen.slice(start,end)
 assert.match(action,/sendState: ""/)
 assert.match(action,/upsertMessages: \[m\]/)
 assert.doesNotMatch(action,/messageToRow\(m\)/)
 assert.match(action,/messagesPending/)
 assert.match(action,/written\?\.messages\?\.includes\(m\.id\)/)
 assert.match(action,/fetch\("\/api\/crm\/send"/)
 assert.ok(action.indexOf('sendState: "queued"') > action.indexOf('fetch("/api/crm/send"'))
 assert.match(action,/sendState: "failed"/)
})

test("approval and device sync map the camelCase model exactly once before durable queueing",()=>{
 const approveStart=crmScreen.indexOf("const approveMessage = useCallback")
 const approveEnd=crmScreen.indexOf("const queueOutgoing = useCallback",approveStart)
 const approve=crmScreen.slice(approveStart,approveEnd)
 assert.match(approve,/upsertMessages: \[approved\]/)
 assert.ok(approve.indexOf('fetch("/api/crm/state"')<approve.indexOf('fetch("/api/crm/messages/approve"'))
 assert.ok(approve.indexOf('fetch("/api/crm/messages/approve"')<approve.indexOf("queueApproval("))
 assert.match(approve,/written\?\.messages\?\.includes\(m\.id\)/)
 assert.match(approvalRoute,/status: "approved"/)
 assert.match(approvalRoute,/approved_reply: reply/)
 assert.match(approvalRoute,/\.eq\("user_id", session\.userId\)/)
 assert.match(approvalRoute,/\.or\("send_state\.is\.null,send_state\.eq\.,send_state\.eq\.failed"\)/)
 assert.doesNotMatch(approvalRoute,/send_state: "queued"/)
 assert.doesNotMatch(outboxHelper,/queued_on_sync/)
 assert.doesNotMatch(approve,/queued_on_sync/)
 const pushStart=crmScreen.indexOf("const pushCollection = useCallback")
 const pushEnd=crmScreen.indexOf("const pushCollection = useCallback",pushStart+1)
 const push=crmScreen.slice(pushStart,pushEnd>pushStart?pushEnd:pushStart+9000)
 assert.match(push,/body\.upsertClients = clients/)
 assert.match(push,/body\.upsertReservations = reservations/)
 assert.match(push,/body\.upsertMessages = messages/)
 assert.doesNotMatch(push,/clientToRow|reservationToRow|messageToRow/)
 const mapStart=crmCloud.indexOf("export function messageToRow")
 const mapEnd=crmCloud.indexOf("export function rowToMessage",mapStart)
 const messageMap=crmCloud.slice(mapStart,mapEnd)
 for (const field of ["send_state:","send_error:","send_via:","dispatched_at:"]) assert.doesNotMatch(messageMap,new RegExp(field.replace(":","\\s*:")))
})

test("approved and dispatched SMS records are protected from device-side deletion",()=>{
 const start=crmScreen.indexOf("const removeMessage = useCallback")
 const end=crmScreen.indexOf("const findOrCreateClient",start)
 const remove=crmScreen.slice(start,end)
 assert.match(remove,/sendState/)
 assert.match(remove,/messageStatus === "approved"/)
 assert.match(remove,/messageStatus === "sent"/)
 assert.match(remove,/Approved or dispatched SMS records cannot be deleted/)
 assert.match(crmStateRoute,/outbox_messages_cannot_be_deleted/)
 assert.match(crmStateRoute,/\.or\("send_state\.is\.null,send_state\.eq\."\)/)
 assert.match(crmStateRoute,/\.not\("status", "in", "\(approved,sent\)"\)/)
})

test("local receipt print uses a separate black-and-white 80mm document",()=>{
 assert.match(receiptSheets,/function openThermalReceiptLines/)
 assert.match(receiptSheets,/@page \{ size: 80mm; margin: 0; \}/)
 assert.match(receiptSheets,/width: 72mm/)
 assert.ok(receiptSheets.includes("Tolls recorded (included in flat fare)"))
 assert.match(receiptSheets,/tollsIncludedSum/)
 assert.match(receiptSheets,/tx\(reservation\.fareAllIn \? "Tolls included" : "Tolls"\)/)
 const start=receiptSheets.indexOf("async function receipt(choice: string)")
 const end=receiptSheets.indexOf("const appId = payIdOf",start)
 const receiptAction=receiptSheets.slice(start,end)
 assert.match(receiptAction,/openThermalReceiptLines/)
 assert.match(receiptAction,/ctx\.queueOutgoing/)
 assert.doesNotMatch(receiptAction,/window\.print\(\)/)
 assert.doesNotMatch(receiptAction,/sms:/i)
 assert.doesNotMatch(receiptSheets,/sms:/i)
 assert.doesNotMatch(receiptSheets,/Receipt queued in Messages/)
 assert.match(receiptSheets,/awaiting outbox confirmation/)
 assert.match(receiptSheets,/"Passenger: " \+ \(r!\.passengerName/)
 assert.match(receiptSheets,/"TOTAL: " \+ money\(total\)/)
 assert.ok(receiptSheets.includes("Tolls recorded (included in flat fare)"))
 assert.match(receiptSheets,/"Tip: " \+ money\(tipSum\)/)
 const savedReceiptStart=receiptSheets.indexOf("const prepare = (channel: \"whatsapp\" | \"sms\" | \"email\")")
 const savedReceiptEnd=receiptSheets.indexOf("  return (",savedReceiptStart)
 const savedReceiptAction=receiptSheets.slice(savedReceiptStart,savedReceiptEnd)
 assert.match(savedReceiptAction,/ctx\.queueOutgoing/)
 const paymentTextStart=receiptSheets.indexOf("function sendPayText()")
 const paymentTextEnd=receiptSheets.indexOf("async function receipt(choice: string)",paymentTextStart)
 const paymentTextAction=receiptSheets.slice(paymentTextStart,paymentTextEnd)
 assert.match(paymentTextAction,/fromPhone: recipient/)
 assert.doesNotMatch(paymentTextAction,/fromPhone: ""/)
})

test("checkout rounds each reservation before summing, matching the CRM charge total",()=>{
 const cents=calculateSquareCheckoutCents([{fare:10.005,fare_all_in:true},{fare:10.005,fare_all_in:true}])
 assert.equal(cents,2002)
})

test("Square confidential code-flow URL uses registered callback and space-separated scopes",()=>{
 const u=buildSquareAuthorizationUrl("https://connect.squareupsandbox.com","sandbox-sq0idp-test",["PAYMENTS_READ","PAYMENTS_WRITE"],"signed-state","sandbox")
 assert.equal(u.origin,"https://connect.squareupsandbox.com")
 assert.equal(u.searchParams.get("scope"),"PAYMENTS_READ PAYMENTS_WRITE")
 assert.equal(u.searchParams.get("session"),"true")
 assert.equal(u.searchParams.has("redirect_uri"),false)
 const p=buildSquareAuthorizationUrl("https://connect.squareup.com","sq0idp-test",["PAYMENTS_READ"],"signed-state","production")
 assert.equal(p.searchParams.get("session"),"false")
 assert.equal(p.searchParams.has("redirect_uri"),false)
})
test("Square code-flow token exchange does not send PKCE-only redirect parameters",()=>{
 const body=buildSquareAuthorizationCodeTokenBody("app-id","app-secret","one-time-code")
 assert.deepEqual(body,{client_id:"app-id",client_secret:"app-secret",code:"one-time-code",grant_type:"authorization_code"})
 assert.equal("redirect_uri" in body,false)
})

test("Square access tokens refresh on a seven-day cadence",()=>{
 const now=Date.now()
 assert.equal(isSquareAccessTokenFresh(new Date(now+29*86400000).toISOString(),new Date(now-2*86400000).toISOString(),now),true)
 assert.equal(isSquareAccessTokenFresh(new Date(now+23*86400000).toISOString(),new Date(now-7*86400000).toISOString(),now),false)
 assert.equal(isSquareAccessTokenFresh(new Date(now+29*86400000).toISOString(),null,now),false)
 assert.equal(isSquareAccessTokenFresh(new Date(now+2*86400000).toISOString(),new Date(now-1*86400000).toISOString(),now),false)
})
