import test from "node:test"
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { readFileSync } from "node:fs"
import { buildPhoneGatewaySendRequest, normalizeGatewayPhone, parsePhoneGatewayEvent, phoneGatewayEventKey, verifyPhoneGatewayWebhook } from "../lib/crm/phone-gateway-sms.ts"

const secret = "synthetic-test-secret"
const now = 1796560000
const sig = (body: string, ts = String(now)) => createHmac("sha256", secret).update(body + ts).digest("hex")

test("verifies HMAC over raw body + timestamp and rejects tampering, expiry and bad input", () => {
  const body = JSON.stringify({ event: "sms:received" })
  assert.equal(verifyPhoneGatewayWebhook(body, sig(body), String(now), secret, now), true)
  assert.equal(verifyPhoneGatewayWebhook(body + " ", sig(body), String(now), secret, now), false)
  assert.equal(verifyPhoneGatewayWebhook(body, sig(body), String(now - 301), secret, now), false)
  assert.equal(verifyPhoneGatewayWebhook(body, sig(body), String(now + 301), secret, now), false)
  assert.equal(verifyPhoneGatewayWebhook(body, "zz", String(now), secret, now), false)
  assert.equal(verifyPhoneGatewayWebhook(body, sig(body), String(now), "", now), false)
  assert.equal(verifyPhoneGatewayWebhook(body, sig(body), "12", secret, now), false)
})

test("parses a received SMS and normalizes the sender", () => {
  const ev = parsePhoneGatewayEvent(JSON.stringify({ id: "w1", event: "sms:received", payload: { messageId: "m1", sender: "(516) 555-0100", message: "Hola", receivedAt: "2026-12-06T22:00:00Z" } }))
  assert.deepEqual(ev, { kind: "received", eventId: "phone_gateway:w1", deviceId: "", messageId: "m1", from: "15165550100", text: "Hola", at: "2026-12-06T22:00:00.000Z" })
  const alt = parsePhoneGatewayEvent(JSON.stringify({ id: "w2", event: "sms:received", payload: { messageId: "m2", phoneNumber: "+15165550100", message: "x" } }))
  assert.equal(alt?.kind, "received")
  const pinned = parsePhoneGatewayEvent(JSON.stringify({ id: "w3", deviceId: "dev-1", event: "sms:received", payload: { messageId: "m3", sender: "5165550100", recipient: null, simNumber: null, message: "x" } }))
  assert.equal((pinned as any).deviceId, "dev-1")
})

test("rejects malformed events; ignores unknown ones", () => {
  assert.equal(parsePhoneGatewayEvent("nope"), null)
  assert.equal(parsePhoneGatewayEvent(JSON.stringify({ id: "w", event: "sms:received", payload: { messageId: "m", message: "" } })), null)
  assert.equal(parsePhoneGatewayEvent(JSON.stringify({ event: "sms:received", payload: { messageId: "m", sender: "5165550100", message: "x" } })), null)
  assert.deepEqual(parsePhoneGatewayEvent(JSON.stringify({ id: "w", event: "system:ping", payload: {} })), { kind: "ignored", event: "system:ping" })
})

test("delivered only comes from the phone's own delivered event", () => {
  const sent = parsePhoneGatewayEvent(JSON.stringify({ id: "a", event: "sms:sent", payload: { messageId: "m" } }))
  const del = parsePhoneGatewayEvent(JSON.stringify({ id: "b", event: "sms:delivered", payload: { messageId: "m" } }))
  const bad = parsePhoneGatewayEvent(JSON.stringify({ id: "c", event: "sms:failed", payload: { messageId: "m", reason: "no signal" } }))
  assert.equal((sent as any).status, "sent")
  assert.equal((del as any).status, "delivered")
  assert.equal((bad as any).status, "failed")
  assert.equal((bad as any).error, "no signal")
})

test("helpers: phone, event key, send-request builder", () => {
  assert.equal(normalizeGatewayPhone("(516) 555-0100"), "15165550100")
  assert.equal(normalizeGatewayPhone("bad"), "")
  assert.equal(phoneGatewayEventKey(""), "")
  assert.deepEqual(buildPhoneGatewaySendRequest("5165550100", "hi"), { to: "+15165550100", message: "hi" })
  assert.equal(buildPhoneGatewaySendRequest("bad", "hi"), null)
  assert.equal(buildPhoneGatewaySendRequest("5165550100", "  "), null)
})

test("route is inbound-only, inert without config, quarantine-only, and nothing can send", () => {
  const route = readFileSync(new URL("../app/api/crm/incoming/phone-gateway/route.ts", import.meta.url), "utf8")
  const lib = readFileSync(new URL("../lib/crm/phone-gateway-sms.ts", import.meta.url), "utf8")
  const security = readFileSync(new URL("../lib/crm/communications-security.ts", import.meta.url), "utf8")
  assert.ok(route.includes("phone_gateway_webhook_not_configured"))
  assert.ok(route.includes("verifyPhoneGatewayWebhook"))
  assert.ok(route.includes("phone_gateway_device_not_allowlisted"))
  assert.ok(route.includes('.eq("user_id", ownerId)'))
  assert.ok(route.includes('lane: "sms_transport"'))
  assert.ok(route.includes('status: "pending"'))
  assert.doesNotMatch(route, /fetch\(|buildPhoneGatewaySendRequest|client_id: (?!null)|draft_reply: "[^"]|approved_reply: "[^"]|notify|sendPush/)
  assert.ok(security.includes("OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY = false"))
  assert.doesNotMatch(lib, /fetch\(|https?:\/\/api\./)
  const sendProvider = readFileSync(new URL("../app/api/crm/send/provider/route.ts", import.meta.url), "utf8")
  assert.doesNotMatch(sendProvider, /phone-gateway|phone_gateway/)
  const migration = readFileSync(new URL("../supabase/migrations/20261206180000_crm_phone_gateway_provider.sql", import.meta.url), "utf8")
  assert.ok(migration.includes("'phone_gateway'"))
})
