import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const read = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8")
const zap = read("app/api/crm/incoming/zapclaw/route.ts")
const telnyx = read("app/api/crm/incoming/telnyx/route.ts")
const send = read("app/api/crm/send/provider/route.ts")
const migration = read("supabase/migrations/20261206140000_crm_telnyx_provider.sql")
const inbox = read("components/copiloto/crm/mensajes.tsx")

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
  assert.ok(zap.includes('routing.fn === "taxes"'))
})
