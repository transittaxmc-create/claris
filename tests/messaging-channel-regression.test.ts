import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const read = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8")
const zap = read("app/api/crm/incoming/zapclaw/route.ts")
const telnyx = read("app/api/crm/incoming/telnyx/route.ts")
const send = read("app/api/crm/send/provider/route.ts")
const migration = read("supabase/migrations/20261206140000_crm_telnyx_provider.sql")

const authorizationMigration = read("supabase/migrations/20261206170000_crm_owner_message_authorizations.sql")
const killSwitchMigration = read("supabase/migrations/20261206160000_crm_messaging_global_kill_switch.sql")
const inbox = read("components/copiloto/crm/mensajes.tsx")
const control = read("app/api/crm/messaging-control/route.ts")


test("direct provider dispatch requires a session-bound, nonce-bound, single-use owner authorization", () => {
  assert.ok(authorizationMigration.includes("owner_session_id uuid not null"))
  assert.ok(authorizationMigration.includes("p_owner_session_id uuid"))
  assert.ok(authorizationMigration.includes("p_nonce uuid"))
  assert.ok(authorizationMigration.includes("v_auth.owner_session_id <> p_owner_session_id"))
  assert.ok(authorizationMigration.includes("v_auth.nonce <> p_nonce"))
  assert.ok(authorizationMigration.includes("state='consumed'"))
  assert.ok(authorizationMigration.includes("crm_guard_message_provider_dispatch"))
  assert.ok(authorizationMigration.includes("legacy_phone_dispatch_permanently_disabled"))
  assert.doesNotMatch(authorizationMigration, /samsung_phone_sms|watcher:/)
  assert.ok(killSwitchMigration.includes("outbound_enabled boolean not null default false"))
  assert.ok(killSwitchMigration.includes("revoke all on function public.crm_claim_outbox_messages"))
})

test("legacy generic inbound webhook is permanently disabled without data or push side effects", () => {
  const route = read("app/api/crm/incoming/route.ts")
  const handler = read("lib/crm/incoming-webhook-handler.ts")
  assert.ok(route.includes("legacy_generic_inbound_webhook_permanently_disabled"))
  assert.doesNotMatch(route, /handleCrmIncomingWebhook|crmPushIsConfigured|sendCrmPushToUser|crmSupabaseAdmin/)
  assert.ok(handler.includes("legacy_generic_inbound_webhook_permanently_disabled"))
  assert.doesNotMatch(handler, /parseMessageForReservation|uniqueClientIdForPhone|sendCrmPushToUser|crm_messages/)
})

test("legacy phone dispatcher and retry endpoints are permanently inert", () => {
  const dispatch = read("app/api/crm/send/dispatch/route.ts")
  const retry = read("app/api/crm/messages/retry/route.ts")
  assert.ok(dispatch.includes("legacy_dispatch_permanently_disabled"))
  assert.ok(retry.includes("legacy_retry_permanently_disabled"))
  assert.doesNotMatch(dispatch + retry, /muse_phone|Samsung|Amani|CRM_PHONE_DISPATCH_SECRET|crm_messages/)
})

test("provider send order is claim, issue exact authorization, bind provider, consume once, then send", () => {
  const claim = send.indexOf('send_state: "sending"')
  const issue = send.indexOf('"crm_issue_message_send_authorization"')
  const bind = send.indexOf('send_via: provider,', claim)
  const consume = send.indexOf('"crm_consume_message_send_authorization"')
  const telnyxSend = send.indexOf('https://api.telnyx.com/v2/messages')
  const zapSend = send.indexOf('"/api/v1/send/text"')
  assert.ok(claim >= 0 && issue > claim && bind > issue && consume > bind)
  assert.ok(telnyxSend > consume)
  assert.ok(zapSend > consume)
  assert.ok(send.includes("auth.session.sessionId"))
})


test("owner messaging kill switch requires AAL2 and refuses enablement until the DB gate is ready", () => {
  assert.ok(control.includes("getCrmMfaSession"))
  assert.ok(control.includes('"crm_get_messaging_control"'))
  assert.ok(control.includes('"crm_set_messaging_outbound_enabled"'))
  assert.ok(control.includes("typeof body.outboundEnabled !== \"boolean\""))
  assert.ok(authorizationMigration.includes("outbound_gate_ready boolean not null default false"))
  assert.ok(authorizationMigration.includes("if coalesce(p_enabled,false) and not coalesce(v_gate_ready,false)"))
})


test("communications UI visibly locks every outbound action until the owner gate is ready", () => {
  assert.ok(inbox.includes("messagingControlReady"))
  assert.ok(inbox.includes("OUTBOUND MESSAGING LOCKED"))
  assert.ok(inbox.includes('disabled={!messagingControlReady}'))
  assert.doesNotMatch(inbox, /Amani|Samsung|SENT FROM YOUR PHONE|SENDING FROM YOUR PHONE|PHONE RESULT MISSING/)
})

test("SMS inbox dispatches through the provider and replies to the inbound sender", () => {
  assert.ok(inbox.includes('m.direction === "inbound" ? m.fromPhone || knownClient?.phone'))
  assert.ok(inbox.includes('fetch("/api/crm/send/provider"'))
  assert.ok(inbox.includes('m.lane === "sms_transport"'))
  assert.ok(inbox.includes('{tx("SEND SMS")}'))
  assert.doesNotMatch(inbox, /SMS is queued for the paired Samsung\/Muse phone/)
  assert.ok(send.includes('row.direction === "inbound" ? row.from_phone : row.to_phone || row.from_phone'))
  assert.ok(send.includes("telnyxToE164"))
})
test("SMS inbound is stored without automatic contact linking or consent side effects", () => {
  assert.ok(telnyx.includes('client_id: null'))
  assert.ok(telnyx.includes('lane: "sms_transport", fn: ""'))
  assert.ok(telnyx.includes('needs_follow_up: true'))
  assert.doesNotMatch(telnyx, /crm_message_contact_preferences|uniqueClientIdForPhone|client_id: clientId/)
})

test("WhatsApp inbound remains quarantined without routing, consent, media-download or reply side effects", () => {
  assert.ok(zap.includes('lane: inbound ? "wa_personal" : routing.lane'))
  assert.ok(zap.includes('fn: inbound ? "" : routing.fn'))
  assert.ok(zap.includes('needs_follow_up: inbound'))
  assert.ok(zap.includes('draft_reply: ""'))
  assert.doesNotMatch(zap, /if \(inbound && contactPhone\)|wa_consent|waHelp/)
  assert.ok(zap.includes('!inbound && routing.storeMediaInTransport'))
})

test("SMS with an empty function is displayed in quarantine until owner review", () => {
  const classifier = read("lib/crm/classify-inbound.ts")
  assert.ok(classifier.includes('lane === "sms_transport") return fn === "" ? "quar" : "sms"'))
  assert.ok(inbox.includes('REVIEWED — MOVE TO SMS'))
  assert.ok(inbox.includes('REVIEWED — MOVE TO TRANSPORT'))
})

test("ZapClaw webhook authenticates signatures and keys retries by delivery ID", () => {
  assert.ok(zap.includes("verifyZapClawSignature"))
  assert.ok(zap.includes('req.headers.get("x-zapclaw-delivery")'))
  assert.ok(zap.includes('req.headers.get("x-zapclaw-redelivery")'))
  assert.ok(zap.includes('providerEventKey(["zapclaw_delivery", deliveryId])'))
})

test("unmatched outbound WhatsApp echoes are quarantined and never recorded as CRM-authorized sends", () => {
  assert.ok(zap.includes('eventType === "message.echo"'))
  assert.ok(zap.includes('status: "pending"'))
  assert.ok(zap.includes('send_state: "indeterminate"'))
  assert.ok(zap.includes('provider_status: "unverified_external_echo"'))
  assert.ok(zap.includes('lane: "wa_personal", fn: "", direction: "outbound"'))
  assert.ok(zap.includes('unmatched_outbound_echo_requires_owner_review'))
  assert.ok(zap.includes('quarantinedEcho?.provider_status === "unverified_external_echo"'))
  assert.ok(zap.includes('provider_message_id.eq." + messageId'))
  assert.doesNotMatch(zap, /eq\("approved_reply",\s*messageText\)|matchedPendingSend/)
  assert.ok(inbox.includes('providerStatus === "unverified_external_echo"'))
  assert.ok(inbox.includes("UNVERIFIED EXTERNAL WHATSAPP SEND — OWNER REVIEW REQUIRED"))
  assert.ok(inbox.includes("ACKNOWLEDGE EXTERNAL SEND"))
  assert.ok(read("lib/crm/classify-inbound.ts").includes('m.providerStatus === "unverified_external_echo"'))
})

test("WhatsApp echo lookup accepts the canonical database channel casing", () => {
  assert.ok(zap.includes('.in("channel", ["WhatsApp", "WHATSAPP"])'))
  assert.doesNotMatch(zap, /\.eq\("channel", "WHATSAPP"\)/)
})

test("Telnyx inbound webhook is signed, owner-scoped, and restricted to existing senders", () => {
  assert.ok(telnyx.includes("verifyTelnyxWebhook"))
  assert.ok(telnyx.includes('.eq("user_id", ownerId)'))
  assert.ok(telnyx.includes('channel: "SMS"'))
  assert.ok(telnyx.includes('ext_source: "telnyx"'))
  assert.ok(telnyx.includes("CRM_SMS_EXISTING_NUMBERS"))
  assert.ok(migration.includes("'telnyx'"))
})

test("Telnyx outbound implementation remains locked until owner authorization is certified", () => {
  assert.ok(send.includes("CRM_SMS_PROVIDER_SEND_ENABLED"))
  assert.ok(send.includes("TELNYX_SMS_FROM_NUMBER"))
  assert.ok(send.includes("CRM_SMS_EXISTING_NUMBERS"))
  assert.ok(send.includes("api.telnyx.com/v2/messages"))
  assert.ok(send.includes('send_via: "telnyx_sms"'))
  assert.ok(send.includes("OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY"))
  assert.ok(send.includes("return jsonError(OUTBOUND_LOCK_ERROR, 423)"))
})

test("AI Team security tests are isolated and do not self-trigger on CRM communications changes", () => {
  const crmWorkflow = read(".github/workflows/crm-push-tests.yml")
  const aiWorkflow = read(".github/workflows/ai-team-security.yml")
  assert.doesNotMatch(crmWorkflow, /npm run test:ai-team/)
  assert.ok(aiWorkflow.includes("npm run test:ai-team"))
  assert.ok(aiWorkflow.includes("tests/agent-workspace-security.test.mjs"))
  assert.doesNotMatch(aiWorkflow, /\.github\/workflows\/ai-team-security\.yml/)
})

test("Telnyx ambiguous sends are not automatically retried", () => {
  const start = send.indexOf('if (channel === "sms")')
  const end = send.indexOf('const base = (process.env.ZAPCLAW_API_BASE_URL', start)
  const telnyxSend = send.slice(start, end)
  assert.doesNotMatch(telnyxSend, /Idempotency-Key/)
  assert.ok(telnyxSend.includes('send_state: "indeterminate"'))
})

test("ZapClaw webhook uses explicit sender and chat routing, and isolates Tax media", () => {
  assert.ok(zap.includes("resolveZapClawMessageRouting"))
  assert.ok(zap.includes("ZAPCLAW_PHONE_NUMBER_LANES"))
  assert.ok(zap.includes("ZAPCLAW_TRANSPORT_CHAT_SOURCES"))
  assert.ok(zap.includes("routing.transportCustomerInbox"))
  assert.ok(zap.includes("routing.storeMediaInTransport"))
  assert.ok(zap.includes("!inbound && routing.storeMediaInTransport"))
  assert.ok(zap.includes('lane: inbound ? "wa_personal" : routing.lane'))
  assert.ok(zap.includes('fn: inbound ? "" : routing.fn'))
})
