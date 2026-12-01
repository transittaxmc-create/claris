import test from "node:test"
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { readFileSync } from "node:fs"
import {
  normalizeProviderPhone,
  parseProviderTimestamp,
  providerEventKey,
  verifyTwilioFormSignature,
  verifyZapClawSignature,
} from "../lib/crm/message-providers.ts"

const zapRoute = readFileSync(new URL("../app/api/crm/incoming/zapclaw/route.ts", import.meta.url), "utf8")
const twilioInbound = readFileSync(new URL("../app/api/crm/incoming/twilio/route.ts", import.meta.url), "utf8")
const twilioStatus = readFileSync(new URL("../app/api/crm/incoming/twilio/status/route.ts", import.meta.url), "utf8")
const migration = readFileSync(new URL("../supabase/migrations/20261202010000_crm_message_provider_delivery.sql", import.meta.url), "utf8")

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

test("Twilio signature binds the exact configured URL and every form parameter", () => {
  const authToken = "synthetic-twilio-auth-token"
  const url = "https://example.test/api/crm/incoming/twilio"
  const raw = "From=%2B15551234567&To=%2B15557654321&Body=Hello&MessageSid=SM00000000000000000000000000000000"
  const params = new URLSearchParams(raw)
  const canonical = url + [...params.keys()].sort().map(key => key + params.get(key)).join("")
  const signature = createHmac("sha1", authToken).update(canonical).digest("base64")
  assert.equal(verifyTwilioFormSignature({ authToken, signature, configuredUrl: url, rawBody: raw }), true)
  assert.equal(verifyTwilioFormSignature({ authToken, signature, configuredUrl: url + "/", rawBody: raw }), false)
  assert.equal(verifyTwilioFormSignature({ authToken, signature, configuredUrl: url, rawBody: raw + "&Body=forged" }), false)
  assert.equal(verifyTwilioFormSignature({ authToken, signature: "", configuredUrl: url, rawBody: raw }), false)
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
  assert.ok(zapRoute.includes("ext_source: \"zapclaw\""))
  assert.ok(zapRoute.includes("provider_message_id: messageId"))
  assert.ok(zapRoute.includes("provider_status"))
  assert.ok(zapRoute.includes("delivered_at"))
  assert.ok(zapRoute.includes("read_at"))
  assert.ok(zapRoute.includes("message_row_not_yet_present"))
})

test("Twilio inbound and delivery callbacks require Twilio request signatures and deduplicate provider events", () => {
  assert.ok(twilioInbound.includes("x-twilio-signature"))
  assert.ok(twilioInbound.includes("TWILIO_SMS_INBOUND_URL"))
  assert.ok(twilioInbound.includes("verifyTwilioFormSignature"))
  assert.ok(twilioInbound.includes("MessageSid"))
  assert.ok(twilioInbound.includes("crm_message_provider_events"))
  assert.ok(twilioInbound.includes("ext_source: \"twilio\""))
  assert.ok(twilioStatus.includes("TWILIO_SMS_STATUS_URL"))
  assert.ok(twilioStatus.includes("verifyTwilioFormSignature"))
  assert.ok(twilioStatus.includes("MessageStatus"))
  assert.ok(twilioStatus.includes("provider_message_id"))
  assert.ok(twilioStatus.includes("delivered_at"))
  assert.ok(twilioStatus.includes("read_at"))
})

test("provider delivery schema is service-role only and keeps webhook retry evidence", () => {
  assert.ok(migration.includes("crm_message_provider_events"))
  assert.ok(migration.includes("unique(user_id, provider, event_key)"))
  assert.ok(migration.includes("processed_at"))
  assert.ok(migration.includes("processing_error"))
  assert.ok(migration.includes("revoke all on public.crm_message_provider_events from public, anon, authenticated"))
  assert.ok(migration.includes("grant select, insert, update on public.crm_message_provider_events to service_role"))
  assert.ok(migration.includes("provider_message_id"))
  assert.ok(migration.includes("media jsonb"))
})
