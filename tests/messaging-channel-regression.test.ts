import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const read = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8")
const zap = read("app/api/crm/incoming/zapclaw/route.ts")
const telnyx = read("app/api/crm/incoming/telnyx/route.ts")
const send = read("app/api/crm/send/provider/route.ts")
const migration = read("supabase/migrations/20261206140000_crm_telnyx_provider.sql")
const inbox = read("components/copiloto/crm/mensajes.tsx")
const bridgeReceiver = read("copiloto-watcher/tools/bridge-receiver.js")
const databaseKillSwitch = read("supabase/migrations/20261206160000_crm_messaging_global_kill_switch.sql")

test("SMS inbox dispatches through the provider and replies to the inbound sender", () => {
  assert.ok(inbox.includes('m.direction === "inbound" ? m.fromPhone || knownClient?.phone'))
  assert.ok(inbox.includes('fetch("/api/crm/send/provider"'))
  assert.ok(inbox.includes('m.lane === "sms_transport"'))
  assert.ok(inbox.includes('{tx("SEND SMS")}'))
  assert.doesNotMatch(inbox, /SMS is queued for the paired Samsung\/Muse phone/)
  assert.ok(send.includes('row.direction === "inbound" ? row.from_phone : row.to_phone || row.from_phone'))
  assert.ok(send.includes("telnyxToE164"))
})
test("ZapClaw webhook authenticates signatures and keys retries by delivery ID", () => {
  assert.ok(zap.includes("verifyZapClawSignature"))
  assert.ok(zap.includes('req.headers.get("x-zapclaw-delivery")'))
  assert.ok(zap.includes('req.headers.get("x-zapclaw-redelivery")'))
  assert.ok(zap.includes('providerEventKey(["zapclaw_delivery", deliveryId])'))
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

test("Telnyx outbound is gated and uses only an allowlisted existing number", () => {
  assert.ok(send.includes("CRM_SMS_PROVIDER_SEND_ENABLED"))
  assert.ok(send.includes("TELNYX_SMS_FROM_NUMBER"))
  assert.ok(send.includes("CRM_SMS_EXISTING_NUMBERS"))
  assert.ok(send.includes("api.telnyx.com/v2/messages"))
  assert.ok(send.includes('send_via: "telnyx_sms"'))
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
  assert.ok(zap.includes('routing.fn === "taxes"'))
})

test("all outbound dispatch paths fail closed until the owner single-use authorization gate is implemented", () => {
  const security = read("lib/crm/communications-security.ts")
  const provider = read("app/api/crm/send/provider/route.ts")
  const phoneDispatch = read("app/api/crm/send/dispatch/route.ts")
  const retry = read("app/api/crm/messages/retry/route.ts")
  assert.ok(security.includes("OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY = false"))
  assert.ok(provider.includes("OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY"))
  assert.ok(provider.includes("OUTBOUND_LOCK_ERROR"))
  assert.ok(phoneDispatch.includes('body.action === "claim" && !OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY'))
  assert.ok(phoneDispatch.includes("OUTBOUND_LOCK_ERROR"))
  assert.ok(retry.includes("OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY"))
  assert.ok(retry.includes("OUTBOUND_LOCK_ERROR"))
  assert.ok(bridgeReceiver.includes("OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY = false"))
  assert.ok(bridgeReceiver.includes("owner_single_use_authorization_gate_not_ready"))
  assert.ok(databaseKillSwitch.includes("outbound_enabled boolean not null default false"))
  assert.ok(databaseKillSwitch.indexOf("crm_messaging_global_kill_switch_engaged") < databaseKillSwitch.indexOf("insert into public.crm_phone_dispatch_requests"))
})

test("inbound SMS and WhatsApp are quarantined without automatic drafts, media downloads, or reservation parsing", () => {
  const zapInbound = zap.slice(zap.indexOf('if (eventType === "message.received")'), zap.indexOf('const messageText = String('))
  const smsInbound = telnyx.slice(telnyx.indexOf('if (eventType === "message.received" && payload.direction === "inbound")'), telnyx.indexOf('} else if (payload.direction === "outbound")'))
  assert.ok(zapInbound.includes("quarantined: true"))
  assert.ok(zapInbound.includes('draft_reply: ""'))
  assert.ok(zapInbound.includes("quarantined_not_downloaded"))
  assert.doesNotMatch(zapInbound, /downloadZapClawMediaToPrivateStorage|parseMessageForReservation|uniqueClientIdForPhone/)
  assert.ok(smsInbound.includes("quarantined: true"))
  assert.ok(smsInbound.includes('draft_reply: ""'))
  assert.doesNotMatch(smsInbound, /uniqueClientIdForPhone|parseMessageForReservation|draft_reply: "Thanks/)
})

test("provider sends require a short-lived AAL2 single-use authorization bound to the exact payload", () => {
  const security = read("supabase/migrations/20261206170000_crm_owner_message_authorizations.sql")
  assert.ok(security.includes("auth.jwt()->>'aal'"))
  assert.ok(security.includes("v_aal <> 'aal2'"))
  assert.ok(security.includes("content_sha256"))
  assert.ok(security.includes("recipient_phone"))
  assert.ok(security.includes("sender_phone"))
  assert.ok(security.includes("expires_at"))
  assert.ok(security.includes("state='consumed'"))
  assert.ok(security.includes("crm_messaging_global_kill_switch_engaged"))
  assert.ok(security.includes("message_recipient_consent_blocked"))
  assert.ok(security.includes("authorization_consume_service_role_required"))
  assert.ok(send.includes("crm_issue_message_send_authorization"))
  assert.ok(send.includes("crm_consume_message_send_authorization"))
  assert.ok(send.includes("createHash(\"sha256\")"))
  assert.ok(send.indexOf("await consumeAuthorization()") < send.indexOf('fetch("https://api.telnyx.com/v2/messages"'))
  assert.ok(send.lastIndexOf("await consumeAuthorization()") < send.lastIndexOf('fetch(base + "/api/v1/send/text"'))
  assert.ok(send.includes("owner_message_authorization_consume_denied"))
})
