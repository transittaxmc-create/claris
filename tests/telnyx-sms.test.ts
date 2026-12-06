import test from "node:test"
import assert from "node:assert/strict"
import { generateKeyPairSync, sign } from "node:crypto"
import { readFileSync } from "node:fs"
import { normalizeTelnyxPhone, telnyxE164, telnyxEventKey, telnyxStatus, verifyTelnyxWebhook } from "../lib/crm/telnyx-sms.ts"

const { publicKey, privateKey } = generateKeyPairSync("ed25519")
const publicKeyDer = publicKey.export({ type: "spki", format: "der" }).toString("base64")
const now = 1796560000
const signed = (body: string, timestamp = String(now)) => sign(null, Buffer.from(timestamp + "|" + body), privateKey).toString("base64")

test("verifies exact raw-body Ed25519 webhook signature", () => {
  const body = JSON.stringify({ data: { id: "synthetic-event-1" } })
  assert.equal(verifyTelnyxWebhook(body, signed(body), String(now), publicKeyDer, now), true)
  assert.equal(verifyTelnyxWebhook(body + " ", signed(body), String(now), publicKeyDer, now), false)
})
test("rejects expired, future, malformed and missing signatures", () => {
  const body = "{}"
  assert.equal(verifyTelnyxWebhook(body, signed(body), String(now - 301), publicKeyDer, now), false)
  assert.equal(verifyTelnyxWebhook(body, signed(body), String(now + 301), publicKeyDer, now), false)
  assert.equal(verifyTelnyxWebhook(body, "bad", String(now), publicKeyDer, now), false)
  assert.equal(verifyTelnyxWebhook(body, signed(body), String(now), "", now), false)
})
test("normalizes provider numbers, event IDs and status strings", () => {
  assert.equal(normalizeTelnyxPhone("+1 (516) 555-0100"), "15165550100")
  assert.equal(normalizeTelnyxPhone("(516) 555-0100"), "15165550100")
  assert.equal(telnyxE164("(516) 555-0100"), "+15165550100")
  assert.equal(telnyxE164("+1 (516) 555-0100"), "+15165550100")
  assert.equal(telnyxE164("bad"), "")
  assert.equal(normalizeTelnyxPhone("bad"), "")
  assert.equal(telnyxEventKey("event-123"), "telnyx:event-123")
  assert.equal(telnyxEventKey(""), "")
  assert.equal(telnyxStatus("Delivery_Failed!"), "delivery_failed")
})
test("Telnyx webhook is signed, owner-scoped and persists into existing CRM tables", () => {
  const route = readFileSync(new URL("../app/api/crm/incoming/telnyx/route.ts", import.meta.url), "utf8")
  const migration = readFileSync(new URL("../supabase/migrations/20261206140000_crm_telnyx_provider.sql", import.meta.url), "utf8")
  assert.ok(route.includes("verifyTelnyxWebhook"))
  assert.ok(route.includes('.eq("user_id", ownerId)'))
  assert.ok(route.includes('channel: "SMS"'))
  assert.ok(route.includes('ext_source: "telnyx"'))
  assert.ok(route.includes("CRM_SMS_EXISTING_NUMBERS"))
  assert.ok(migration.includes("'telnyx'"))
})


test("all outbound provider, legacy phone-claim and retry paths fail closed without the owner authorization gate", () => {
  const providerSend = readFileSync(new URL("../app/api/crm/send/provider/route.ts", import.meta.url), "utf8")
  const phoneDispatch = readFileSync(new URL("../app/api/crm/send/dispatch/route.ts", import.meta.url), "utf8")
  const retry = readFileSync(new URL("../app/api/crm/messages/retry/route.ts", import.meta.url), "utf8")
  const status = readFileSync(new URL("../app/api/crm/send/provider/status/route.ts", import.meta.url), "utf8")
  const security = readFileSync(new URL("../lib/crm/communications-security.ts", import.meta.url), "utf8")

  assert.ok(security.includes("OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY = false"))
  assert.ok(providerSend.includes("if (!OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY)"))
  assert.ok(providerSend.includes("return jsonError(OUTBOUND_LOCK_ERROR, 423)"))
  assert.ok(phoneDispatch.includes('body.action === "claim" && !OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY'))
  assert.ok(phoneDispatch.includes("OUTBOUND_LOCK_ERROR"))
  assert.ok(retry.includes("if (!OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY)"))
  assert.ok(retry.includes("OUTBOUND_LOCK_ERROR"))
  assert.ok(status.includes("zapclaw_indeterminate_requires_fresh_owner_approval"))
  assert.doesNotMatch(status, /\/api\/v1\/send\/text/)
})
