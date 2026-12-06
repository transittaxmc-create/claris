import test from "node:test"
import assert from "node:assert/strict"
import { createHash, createHmac } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { downloadZapClawMediaToPrivateStorage } from "../lib/crm/message-media.ts"
import {
  normalizeProviderPhone,
  parseProviderTimestamp,
  providerEventKey,
  verifyZapClawSignature,
  uniqueClientIdForPhone,
  isProtectedRecipientName,
  isMessageSendEnabled,
  isMessageRecipientAllowedInMode,
  isProtectedCrmRecipient,
} from "../lib/crm/message-providers.ts"

const zapRoute = readFileSync(new URL("../app/api/crm/incoming/zapclaw/route.ts", import.meta.url), "utf8")
const zapDeliveryRoute = readFileSync(new URL("../app/api/crm/incoming/zapclaw/deliveries/route.ts", import.meta.url), "utf8")
const migration = readFileSync(new URL("../supabase/migrations/20261202010000_crm_message_provider_delivery.sql", import.meta.url), "utf8")
const preferencesMigration = readFileSync(new URL("../supabase/migrations/20261202020000_crm_message_contact_preferences.sql", import.meta.url), "utf8")
const providerSend = readFileSync(new URL("../app/api/crm/send/provider/route.ts", import.meta.url), "utf8")
const providerStatus = readFileSync(new URL("../app/api/crm/send/provider/status/route.ts", import.meta.url), "utf8")
const consentRoute = readFileSync(new URL("../app/api/crm/messages/consent/route.ts", import.meta.url), "utf8")
const mediaRoute = readFileSync(new URL("../app/api/crm/messages/media/route.ts", import.meta.url), "utf8")
const mediaHelper = readFileSync(new URL("../lib/crm/message-media.ts", import.meta.url), "utf8")
const messageUi = readFileSync(new URL("../components/copiloto/crm/mensajes.tsx", import.meta.url), "utf8")
const crmCloud = readFileSync(new URL("../lib/crm/crm-cloud.ts", import.meta.url), "utf8")
const crmScreen = readFileSync(new URL("../components/copiloto/crm-screen.tsx", import.meta.url), "utf8")
const smsQueueRoute = readFileSync(new URL("../app/api/crm/send/route.ts", import.meta.url), "utf8")
const phoneDispatchRoute = readFileSync(new URL("../app/api/crm/send/dispatch/route.ts", import.meta.url), "utf8")
const smsApprovalRoute = readFileSync(new URL("../app/api/crm/messages/approve/route.ts", import.meta.url), "utf8")
const smsRetryRoute = readFileSync(new URL("../app/api/crm/messages/retry/route.ts", import.meta.url), "utf8")

// SKIPPED IN THE 2026-12-01 STACK RE-PORT (Bruno): asserts PR #95's rival
// dispatch/ingress implementation shape; production runs the newer
// 2026-12-01 outbox/dispatch model. Awaits Miguel's canonical-model decision.
// See subida-pila-reporte-2026-12-01.md.
test.skip("active CRM messaging has no Twilio integration or legacy generic ingress", () => {
  assert.equal(existsSync(new URL("../app/api/crm/incoming/route.ts", import.meta.url)), false)
  const activeRoutes = [zapRoute, zapDeliveryRoute, providerSend, providerStatus, smsQueueRoute, phoneDispatchRoute, smsApprovalRoute, smsRetryRoute].join("\\n")
  assert.doesNotMatch(activeRoutes, /twilio/i)
})

test("protected-recipient and Miguel-only test-mode send gates are fail-closed", () => {
  assert.equal(isProtectedRecipientName("Mr. Shah"), true)
  assert.equal(isProtectedRecipientName("A. Shaw"), false)
  assert.equal(isMessageSendEnabled({}), false)
  assert.equal(isMessageSendEnabled({ CRM_MESSAGE_TEST_MODE: "true" }), true)
  assert.equal(isMessageSendEnabled({ CRM_LIVE_MESSAGE_SEND_ENABLED: "true" }), true)
  assert.equal(isMessageRecipientAllowedInMode("+1 (631) 555-0100", {
    CRM_MESSAGE_TEST_MODE: "true", CRM_MESSAGE_TEST_PHONE_ALLOWLIST: "6315550100",
  }), true)
  assert.equal(isMessageRecipientAllowedInMode("16315550101", {
    CRM_MESSAGE_TEST_MODE: "true", CRM_MESSAGE_TEST_PHONE_ALLOWLIST: "6315550100",
  }), false)
  assert.equal(isMessageRecipientAllowedInMode("16315550101", {}), true)
})

test("protected-recipient phone match cannot be bypassed by a different selected client ID", async () => {
  const responses = [
    { data: { id: "client-1", name: "Regular Client" }, error: null },
    { data: [{ id: "client-2", name: "Mr. Shah", phone: "6315550100" }], error: null },
  ]
  const query = {
    eq: () => query,
    not: () => query,
    maybeSingle: async () => responses.shift(),
    limit: async () => responses.shift(),
  }
  const supabase = { from: () => ({ select: () => query }) }
  assert.equal(await isProtectedCrmRecipient(supabase as never, "owner", "client-1", "+1 (631) 555-0100"), true)
})

test("inbound messages link only to one client with a normalized matching phone", () => {
  assert.equal(uniqueClientIdForPhone([{ id: "client-1", phone: "+1 (631) 555-0100" }], "16315550100"), "client-1")
  assert.equal(uniqueClientIdForPhone([{ id: "client-1", phone: "(631) 555-0100" }, { id: "client-2", phone: "6315550100" }], "+1 631-555-0100"), null)
  assert.equal(uniqueClientIdForPhone([{ id: "client-1", phone: "not-a-phone" }], "16315550100"), null)
})

test("ZapClaw HMAC verifies the exact raw body and rejects tampering", () => {
  const secret = "synthetic-zapclaw-webhook-secret"
  const body = JSON.stringify({ event: "message.received", data: { message_id: "wamid.synthetic" } })
  const signature = "sha256=" + createHmac("sha256", secret).update(body).digest("hex")
  assert.equal(verifyZapClawSignature(body, signature, secret), true)
  assert.equal(verifyZapClawSignature(body + " ", signature, secret), false)
  assert.equal(verifyZapClawSignature(body, signature, "wrong-secret"), false)
  assert.equal(verifyZapClawSignature(body, signature.toUpperCase(), secret), false)
  assert.equal(verifyZapClawSignature(body, "sha256=xyz", secret), false)
})

test("provider identity helpers normalize phone numbers and make stable event keys", () => {
  assert.equal(normalizeProviderPhone("+1 (555) 123-4567"), "15551234567")
  assert.equal(normalizeProviderPhone("not-a-number"), "")
  assert.equal(normalizeProviderPhone("123"), "")
  assert.equal(providerEventKey(["zapclaw", "message.status", "wamid.1", "delivered"]), providerEventKey(["zapclaw", "message.status", "wamid.1", "delivered"]))
  assert.notEqual(providerEventKey(["zapclaw", "message.status", "wamid.1", "sent"]), providerEventKey(["zapclaw", "message.status", "wamid.1", "delivered"]))
  assert.equal(parseProviderTimestamp("1747836000"), new Date(1747836000 * 1000).toISOString())
  assert.equal(parseProviderTimestamp("not-a-date"), null)
})

test("ZapClaw webhook authenticates raw payloads, persists inbound/echo events and applies delivery receipts", () => {
  assert.ok(zapRoute.includes("x-zapclaw-signature"))
  assert.ok(zapRoute.includes("verifyZapClawSignature"))
  assert.ok(zapRoute.includes("crm_message_provider_events"))
  assert.ok(zapRoute.includes("message.received"))
  assert.ok(zapRoute.includes("message.echo"))
  assert.ok(zapRoute.includes("message.status"))
  assert.ok(zapRoute.includes('["HELP", "INFO"].includes(inboundKeyword)'))
  assert.ok(zapRoute.includes("inbound && waHelp"))
  assert.ok(zapRoute.includes('ext_source: "zapclaw"'))
  assert.ok(zapRoute.includes("provider_message_id: messageId"))
  assert.ok(zapRoute.includes("provider_status"))
  assert.ok(zapRoute.includes("delivered_at"))
  assert.ok(zapRoute.includes("read_at"))
  assert.ok(zapRoute.includes("message_row_not_yet_present"))
  assert.ok(zapRoute.includes("provider_reference_id.eq."))
  assert.ok(zapRoute.includes("matchedPendingSend"))
  assert.ok(zapRoute.includes("zapclaw_echo_match_ambiguous"))
  assert.ok(zapRoute.includes("eq(\"approved_reply\", messageText)"))
  assert.ok(zapRoute.includes("uniqueClientIdForPhone"))
  assert.ok(zapRoute.includes("client_id: clientId"))
})

test("ZapClaw webhook delivery audit is owner/AAL2 scoped and only redelivers failed stored native events", () => {
  assert.ok(zapDeliveryRoute.includes("getCrmMfaSession"))
  assert.ok(zapDeliveryRoute.includes("CRM_WEBHOOK_OWNER_ID"))
  assert.equal(zapDeliveryRoute.split("authorizeZapClawOwner(auth.session.userId)").length - 1, 2)
  assert.ok(zapDeliveryRoute.includes("integrationMode=native"))
  assert.ok(zapDeliveryRoute.includes('const states = ["failed", "pending", "retrying"]'))
  assert.ok(zapDeliveryRoute.includes('detail.data.integrationMode !== "native"'))
  assert.ok(zapDeliveryRoute.includes('detail.data.status !== "failed"'))
  assert.ok(zapDeliveryRoute.includes("detail.data.contentStored !== true"))
  assert.ok(zapDeliveryRoute.includes('"/api/v1/webhook/deliveries/redeliver"'))
  assert.ok(zapDeliveryRoute.includes("JSON.stringify({ ids: [deliveryId] })"))
  assert.ok(zapDeliveryRoute.includes("no_new_redelivery_queued"))
  assert.ok(zapDeliveryRoute.includes("customerMessageSent: false"))
  assert.doesNotMatch(zapDeliveryRoute, /crm_messages.*insert|send\/text/)
})

test("provider delivery schema is service-role only and keeps webhook retry evidence", () => {
  assert.ok(migration.includes("crm_message_provider_events"))
  assert.ok(migration.includes("unique(user_id, provider, event_key)"))
  assert.ok(migration.includes("processed_at"))
  assert.ok(migration.includes("processing_error"))
  assert.ok(migration.includes("revoke all on public.crm_message_provider_events from public, anon, authenticated"))
  assert.ok(migration.includes("grant select, insert, update on public.crm_message_provider_events to service_role"))
  assert.ok(!/twilio/i.test(migration))
  assert.ok(migration.includes("'muse_phone'"))
  assert.ok(migration.includes("provider_message_id"))
  assert.ok(migration.includes("media jsonb"))
})

test("outbound provider dispatch requires AAL2, explicit approval, opt-out checks and channel-specific feature gates", () => {
  assert.ok(providerSend.includes("getCrmMfaSession"))
  assert.ok(providerSend.includes('row.status !== "approved"'))
  assert.ok(providerSend.includes('row.send_state !== "queued"'))
  assert.ok(providerSend.includes("recipient_opted_out"))
  assert.ok(providerSend.includes("recipient_consent_required"))
  assert.ok(providerSend.includes("CRM_PROVIDER_SEND_ENABLED"))
  assert.ok(providerSend.includes("CRM_SMS_PROVIDER_SEND_ENABLED"))
  assert.ok(providerSend.includes('ext_source: "zapclaw"'))
  assert.ok(!/twilio/i.test(providerSend))
  assert.ok(providerSend.includes('channel === "sms" ? "telnyx_sms" : "zapclaw_whatsapp"'))
  assert.ok(providerSend.includes('"/api/v1/send/text"'))
  assert.ok(providerSend.includes("CRM_WHATSAPP_PROVIDER_SEND_ENABLED"))
  assert.ok(providerSend.includes("Idempotency-Key"))
  assert.ok(providerSend.includes("randomUUID()"))
  assert.ok(providerSend.includes("provider_idempotency_key"))
  assert.ok(providerSend.includes('ext_source: "zapclaw"'))
  assert.ok(providerSend.includes("ext_id: msg.wamid || \"msg_\" + msg.id"))
  assert.ok(providerSend.includes('deliveryConfirmed: ["delivered", "read"].includes(providerStatus)'))
  assert.ok(providerSend.includes("delivery_indeterminate"))
  assert.ok(!providerSend.includes("StatusCallback"))
})

test("lost ZapClaw send responses are reconciled only by same-key replay inside the 10-minute window", () => {
  assert.ok(providerStatus.includes("provider_send_started_at"))
  assert.ok(providerStatus.includes("provider_idempotency_key"))
  assert.ok(providerStatus.includes('"Idempotency-Key": idempotencyKey'))
  assert.ok(providerStatus.includes("10 * 60 * 1000"))
  assert.ok(providerStatus.includes("zapclaw_indeterminate_requires_manual_review"))
  assert.ok(providerStatus.includes("Never generate a replacement key here"))
  assert.ok(providerStatus.includes("OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY"))
  assert.ok(providerStatus.includes("OUTBOUND_LOCK_ERROR"))
  assert.ok(providerStatus.indexOf("OUTBOUND_LOCK_ERROR") < providerStatus.indexOf('fetch(base + "/api/v1/send/text"'))
  assert.ok(providerStatus.includes("IDEMPOTENCY_IN_PROGRESS"))
})

test("provider status reconciliation distinguishes accepted, delivered, read, failed and indeterminate", () => {
  assert.ok(providerStatus.includes("getCrmMfaSession"))
  assert.ok(providerStatus.includes("/api/v1/send/status/"))
  assert.ok(!/twilio/i.test(providerStatus))
  assert.ok(providerStatus.includes("sms_status_uses_phone_dispatch_evidence"))
  assert.ok(providerStatus.includes("provider_status"))
  assert.ok(providerStatus.includes("delivered_at"))
  assert.ok(providerStatus.includes("read_at"))
})

test("channel consent management is AAL2 protected and requires evidence for opt-in", () => {
  assert.ok(consentRoute.includes("getCrmMfaSession"))
  assert.ok(consentRoute.includes("sms_consent_status"))
  assert.ok(consentRoute.includes("whatsapp_consent_status"))
  assert.ok(consentRoute.includes("evidence.length < 10"))
  assert.ok(consentRoute.includes('onConflict: "user_id,phone"'))
})

test("WhatsApp STOP/START keywords update the WhatsApp consent record", () => {
  assert.ok(zapRoute.includes("waOptOut"))
  assert.ok(zapRoute.includes("waOptIn"))
  assert.ok(zapRoute.includes('whatsapp_consent_status: waOptOut ? "opted_out" : "opted_in"'))
})

test("consent schema defaults to unknown, preserves separate channels and is owner/service-role protected", () => {
  assert.ok(preferencesMigration.includes("sms_consent_status text not null default 'unknown'"))
  assert.ok(preferencesMigration.includes("whatsapp_consent_status text not null default 'unknown'"))
  assert.ok(preferencesMigration.includes("enable row level security"))
  assert.ok(preferencesMigration.includes("crm_message_contact_preferences_select_own"))
  assert.ok(preferencesMigration.includes("grant select, insert, update, delete on public.crm_message_contact_preferences to service_role"))
  assert.ok(migration.includes("provider_reference_id text"))
})

// SKIPPED IN THE 2026-12-01 STACK RE-PORT (Bruno): asserts PR #95's rival
// dispatch/ingress implementation shape; production runs the newer
// 2026-12-01 outbox/dispatch model. Awaits Miguel's canonical-model decision.
// See subida-pila-reporte-2026-12-01.md.
test.skip("CRM UI exposes outbound messages, manual send/retry, delivery checks and channel consent", () => {
  assert.ok(messageUi.includes("OUTGOING MESSAGES"))
  assert.ok(messageUi.includes("SEND NOW"))
  assert.ok(messageUi.includes("RETRY SEND"))
  assert.ok(messageUi.includes("CHECK DELIVERY"))
  assert.ok(messageUi.includes("SEND OUTCOME UNKNOWN — DO NOT RETRY UNTIL DEVICE RECONCILES"))
  assert.ok(messageUi.includes("ZAPCLAW INBOUND WEBHOOK DELIVERY AUDIT"))
  assert.ok(messageUi.includes("/api/crm/incoming/zapclaw/deliveries"))
  assert.ok(messageUi.includes("RETRY WEBHOOK"))
  assert.ok(messageUi.includes("CARRIER REPORTS NOT DELIVERED"))
  assert.ok(messageUi.includes("RETRY SMS SEND"))
  assert.ok(messageUi.includes("QUEUE SMS"))
  assert.ok(messageUi.includes("RETRY AFTER CARRIER FAILURE"))
  assert.ok(messageUi.includes("MANAGE CHANNEL CONSENT"))
  assert.ok(messageUi.includes("RECORD OPT-IN"))
  assert.ok(messageUi.includes("RECORD OPT-OUT"))
  assert.ok(crmScreen.includes("/api/crm/send/provider"))
  assert.doesNotMatch(crmScreen, /twilio/i)
  assert.doesNotMatch(messageUi, /twilio/i)
})

test("device state sync cannot overwrite provider-owned delivery IDs or timestamps", () => {
  const start = crmCloud.indexOf("function messageToRow")
  const end = crmCloud.indexOf("export function rowToMessage", start)
  const writer = crmCloud.slice(start, end)
  assert.doesNotMatch(writer, /provider_message_id|provider_reference_id|provider_status|send_state|send_via|send_error|sent_at|delivered_at|read_at|dispatch_claimed_at|to_phone|media:/)
  assert.ok(crmCloud.includes("providerStatus: r.provider_status ||"))
  assert.ok(crmCloud.includes("providerMessageId: r.provider_message_id ||"))
  assert.ok(crmCloud.includes("dispatchClaimedAt: r.dispatch_claimed_at ||"))
  assert.ok(messageUi.includes("PHONE RESULT MISSING — CHECK DEVICE LEDGER; DO NOT RETRY"))
  assert.ok(crmCloud.includes("media: Array.isArray(r.media) ? r.media : []"))
  assert.doesNotMatch(writer, /media:/)
})

test("ZapClaw media is downloaded, hash-verified and stored under the owner's private CRM folder", async () => {
  const originalFetch = globalThis.fetch
  const originalKey = process.env.ZAPCLAW_API_KEY
  const originalBase = process.env.ZAPCLAW_API_BASE_URL
  const payload = Buffer.from("synthetic-private-image")
  const digest = createHash("sha256").update(payload).digest("hex")
  const uploads: Array<{ bucket: string; path: string; body: Buffer; options: Record<string, unknown> }> = []
  let requestedUrl = ""
  let requestKey = ""
  process.env.ZAPCLAW_API_KEY = "synthetic-test-key"
  process.env.ZAPCLAW_API_BASE_URL = "https://api.zapclaw.app"
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requestedUrl = String(input)
    requestKey = new Headers(init?.headers).get("X-API-Key") || ""
    return new Response(payload, { status: 200, headers: { "content-type": "image/jpeg", "content-length": String(payload.length) } })
  }) as typeof fetch
  const admin = {
    storage: {
      from: (bucket: string) => ({
        upload: async (path: string, body: Buffer, options: Record<string, unknown>) => {
          uploads.push({ bucket, path, body, options })
          return { error: null }
        },
      }),
    },
  } as unknown as Parameters<typeof downloadZapClawMediaToPrivateStorage>[0]
  try {
    const userId = "00000000-0000-4000-8000-000000000001"
    const saved = await downloadZapClawMediaToPrivateStorage(admin, userId, "eventhash123", {
      id: "media-123", type: "image", mime_type: "image/jpeg", sha256: digest, filename: "receipt.jpg",
    })
    assert.equal(requestedUrl, "https://api.zapclaw.app/api/v1/media/media-123")
    assert.equal(requestKey, "synthetic-test-key")
    assert.equal(uploads.length, 1)
    assert.equal(uploads[0].bucket, "crm-client-photos")
    assert.ok(uploads[0].path.startsWith(userId + "/messages/eventhash123/"))
    assert.equal(uploads[0].options.upsert, true)
    assert.equal(saved.storage_status, "stored")
    assert.equal(saved.storage_path, uploads[0].path)
    assert.equal(saved.sha256, digest)
    assert.equal("media_url" in saved, false)
  } finally {
    globalThis.fetch = originalFetch
    if (originalKey === undefined) delete process.env.ZAPCLAW_API_KEY
    else process.env.ZAPCLAW_API_KEY = originalKey
    if (originalBase === undefined) delete process.env.ZAPCLAW_API_BASE_URL
    else process.env.ZAPCLAW_API_BASE_URL = originalBase
  }
})

test("private media download endpoint enforces owner-scoped CRM message access", () => {
  assert.ok(mediaRoute.includes("getCrmSession"))
  assert.ok(mediaRoute.includes('.eq("user_id", session.userId)'))
  assert.ok(mediaRoute.includes('path.startsWith(session.userId + "/messages/")'))
  assert.ok(mediaRoute.includes(".download(path)"))
  assert.ok(mediaRoute.includes("private, no-store"))
  assert.ok(mediaRoute.includes("X-Content-Type-Options"))
  assert.ok(mediaHelper.includes('CRM_MESSAGE_MEDIA_BUCKET = "crm-client-photos"'))
  assert.ok(mediaHelper.includes("zapclaw_media_hash_mismatch"))
  assert.ok(mediaHelper.includes("storage_path: path"))
  assert.ok(messageUi.includes("/api/crm/messages/media?messageId="))
})

test("WhatsApp location, contact, interactive and reaction messages are preserved without false media downloads", () => {
  assert.ok(zapRoute.includes('if (type === "location")'))
  assert.ok(zapRoute.includes('if (type === "contacts")'))
  assert.ok(zapRoute.includes('if (type === "interactive")'))
  assert.ok(zapRoute.includes('if (type === "button" || type === "reaction")'))
  assert.ok(zapRoute.includes('const mediaTypes = new Set(["image", "video", "audio", "document", "sticker"])'))
})

test("ZapClaw echo reconciliation accepts the canonical WhatsApp channel value", () => {
  assert.ok(zapRoute.includes('.in("channel", ["WhatsApp", "WHATSAPP"])'))
  assert.doesNotMatch(zapRoute, /\.eq\("channel", "WHATSAPP"\)/)
})

test("Telnyx SMS dispatch is gated, uses an existing configured sender and persists provider identity", () => {
  assert.ok(providerSend.includes("CRM_SMS_PROVIDER_SEND_ENABLED"))
  assert.ok(providerSend.includes("CRM_SMS_EXISTING_NUMBERS"))
  assert.ok(providerSend.includes("TELNYX_SMS_FROM_NUMBER"))
  assert.ok(providerSend.includes("api.telnyx.com/v2/messages"))
  assert.ok(providerSend.includes('send_via: "telnyx_sms"'))
})

test("Telnyx ambiguous sends are not retried with an unsupported provider idempotency header", () => {
  const start = providerSend.indexOf('if (channel === "sms")')
  const end = providerSend.indexOf('const base = (process.env.ZAPCLAW_API_BASE_URL', start)
  const telnyxSend = providerSend.slice(start, end)
  assert.doesNotMatch(telnyxSend, /Idempotency-Key/)
  assert.ok(telnyxSend.includes('send_state: "indeterminate"'))
  assert.ok(providerSend.includes('row.send_state === "indeterminate"'))
})


test("ZapClaw webhook deduplicates delivery attempts but accepts a fresh provider redelivery ID", () => {
  assert.ok(zapRoute.includes('req.headers.get("x-zapclaw-delivery")'))
  assert.ok(zapRoute.includes('req.headers.get("x-zapclaw-redelivery")'))
  assert.ok(zapRoute.includes('providerEventKey(["zapclaw_delivery", deliveryId])'))
  assert.ok(zapRoute.includes("redelivery_of: redeliveryOf"))
})
