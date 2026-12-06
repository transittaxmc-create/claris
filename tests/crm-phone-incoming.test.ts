import test from "node:test"
import assert from "node:assert/strict"
import { createHmac, randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { parseMusePhoneInbound } from "../lib/crm/phone-incoming.ts"
import { verifyPhoneDispatchSignature } from "../lib/crm/phone-dispatch-security.ts"

const route = readFileSync(new URL("../app/api/crm/incoming/sms/route.ts", import.meta.url), "utf8")

test("Muse SMS ingress accepts a bounded inbound SMS and normalizes its sender", () => {
  const parsed = parseMusePhoneInbound({
    messageId: "android-sms-123",
    from: "+1 (631) 555-0100",
    fromName: "Synthetic Sender",
    body: "  Synthetic inbox test  ",
    receivedAt: "2026-12-06T13:00:00Z",
    deviceId: "samsung-s26-ultra",
  })
  assert.deepEqual(parsed, {
    messageId: "android-sms-123",
    fromPhone: "16315550100",
    fromName: "Synthetic Sender",
    body: "Synthetic inbox test",
    receivedAt: "2026-12-06T13:00:00.000Z",
    deviceId: "samsung-s26-ultra",
  })
})

test("Muse SMS ingress rejects missing IDs, invalid phones, blank or oversized bodies", () => {
  assert.equal(parseMusePhoneInbound({ from: "16315550100", body: "hello" }), null)
  assert.equal(parseMusePhoneInbound({ messageId: "m1", from: "123", body: "hello" }), null)
  assert.equal(parseMusePhoneInbound({ messageId: "m1", from: "16315550100", body: "  " }), null)
  assert.equal(parseMusePhoneInbound({ messageId: "m1", from: "16315550100", body: "x".repeat(4097) }), null)
  assert.equal(parseMusePhoneInbound({ messageId: "m1", from: "16315550100", body: "hello", receivedAt: "not-a-date" }), null)
})

test("phone payload cannot choose owner, direction, lane, channel or status", () => {
  for (const forbidden of ["userId", "ownerId", "direction", "lane", "channel", "status", "clientId"]) {
    assert.equal(parseMusePhoneInbound({
      messageId: "m1", from: "16315550100", body: "hello", [forbidden]: "forged",
    }), null, forbidden)
  }
})

test("phone ingress uses the exact timestamp/request-ID HMAC and rejects tampering", () => {
  const secret = "synthetic-phone-bridge-secret-with-32-chars"
  const timestamp = String(Math.floor(Date.now() / 1000))
  const requestId = randomUUID()
  const raw = JSON.stringify({ messageId: "m1", from: "16315550100", body: "hello" })
  const signature = "sha256=" + createHmac("sha256", secret).update(timestamp + "." + requestId + "." + raw).digest("hex")
  assert.equal(verifyPhoneDispatchSignature(raw, timestamp, requestId, signature, secret), true)
  assert.equal(verifyPhoneDispatchSignature(raw + " ", timestamp, requestId, signature, secret), false)
  assert.equal(verifyPhoneDispatchSignature(raw, timestamp, requestId, signature, "wrong-secret"), false)
})

test("route binds inbound SMS to the owner and never accepts anonymous client inserts", () => {
  assert.ok(route.includes("CRM_OWNER_USER_ID"))
  assert.ok(route.includes("crmSupabaseAdminReady"))
  assert.ok(route.includes("verifyPhoneDispatchSignature"))
  assert.ok(route.includes('direction: "inbound"'))
  assert.ok(route.includes('lane: "sms_transport"'))
  assert.ok(route.includes('channel: "SMS"'))
  assert.ok(route.includes('ext_source: "muse_phone"'))
  assert.ok(route.includes('status: "pending"'))
  assert.ok(route.includes('eq("ext_source", "muse_phone")'))
  assert.ok(route.includes('eq("ext_id", externalId)'))
  assert.doesNotMatch(route, /\.from\(["']crm_messages["']\)\.insert\(\{[^}]*user_id:\s*payload/i)
})
