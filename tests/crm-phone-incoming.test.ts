import test from "node:test"
import assert from "node:assert/strict"
import { createHmac, randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { parseMusePhoneInbound } from "../lib/crm/phone-incoming.ts"
import { verifyPhoneDispatchSignature } from "../lib/crm/phone-dispatch-security.ts"

const route = readFileSync(new URL("../app/api/crm/send/dispatch/route.ts", import.meta.url), "utf8")

test("Muse SMS ingress accepts a bounded inbound SMS and normalizes its sender", () => {
  const parsed = parseMusePhoneInbound({
    action: "inbound",
    externalMessageId: "android-sms-123",
    fromPhone: "+1 (631) 555-0100",
    toPhone: "+1 (934) 208-1400",
    fromName: "Synthetic Sender",
    text: "  Synthetic inbox test  ",
    receivedAt: "2026-12-06T13:00:00Z",
    deviceId: "samsung-s26-ultra",
  })
  assert.deepEqual(parsed, {
    messageId: "android-sms-123",
    fromPhone: "16315550100",
    toPhone: "19342081400",
    fromName: "Synthetic Sender",
    body: "Synthetic inbox test",
    receivedAt: "2026-12-06T13:00:00.000Z",
    deviceId: "samsung-s26-ultra",
    hasMedia: false,
  })
})

test("Muse SMS ingress rejects missing IDs, invalid phones, blank or oversized bodies", () => {
  assert.equal(parseMusePhoneInbound({ from: "16315550100", body: "hello" }), null)
  const base = { action: "inbound", externalMessageId: "m1", fromPhone: "16315550100", toPhone: "19342081400", text: "hello", deviceId: "samsung-s26-ultra" }
  assert.equal(parseMusePhoneInbound({ ...base, fromPhone: "123" }), null)
  assert.equal(parseMusePhoneInbound({ ...base, text: "  " }), null)
  assert.equal(parseMusePhoneInbound({ ...base, text: "x".repeat(4097) }), null)
  assert.equal(parseMusePhoneInbound({ ...base, receivedAt: "not-a-date" }), null)
})

test("phone payload cannot choose owner, direction, lane, channel or status", () => {
  for (const forbidden of ["userId", "ownerId", "direction", "lane", "channel", "status", "clientId"]) {
    assert.equal(parseMusePhoneInbound({
      action: "inbound", externalMessageId: "m1", fromPhone: "16315550100", toPhone: "19342081400", text: "hello", deviceId: "samsung-s26-ultra", [forbidden]: "forged",
    }), null, forbidden)
  }
})

test("phone ingress uses the exact timestamp/request-ID HMAC and rejects tampering", () => {
  const secret = "synthetic-phone-bridge-secret-with-32-chars"
  const timestamp = String(Math.floor(Date.now() / 1000))
  const requestId = randomUUID()
  const raw = JSON.stringify({ action: "inbound", deviceId: "samsung-s26-ultra", externalMessageId: "m1", fromPhone: "16315550100", toPhone: "19342081400", text: "hello" })
  const signature = "sha256=" + createHmac("sha256", secret).update(timestamp + "." + requestId + "." + raw).digest("hex")
  assert.equal(verifyPhoneDispatchSignature(raw, timestamp, requestId, signature, secret), true)
  assert.equal(verifyPhoneDispatchSignature(raw + " ", timestamp, requestId, signature, secret), false)
  assert.equal(verifyPhoneDispatchSignature(raw, timestamp, requestId, signature, "wrong-secret"), false)
})

test("canonical dispatch endpoint binds inbound SMS to the owner and protects consent", () => {
  assert.ok(route.includes("CRM_PHONE_DISPATCH_OWNER_ID"))
  assert.ok(route.includes("CRM_OWNER_USER_ID"))
  assert.ok(route.includes("crmSupabaseAdminReady"))
  assert.ok(route.includes("verifyPhoneDispatchSignature"))
  assert.ok(route.includes('body.action === "inbound"'))
  assert.ok(route.includes('direction: "inbound"'))
  assert.ok(route.includes('lane: "sms_transport"'))
  assert.ok(route.includes('channel: "SMS"'))
  assert.ok(route.includes('ext_source: "muse_phone"'))
  assert.ok(route.includes('provider: "muse_phone"'))
  assert.ok(route.includes('smsOptOut'))
  assert.ok(route.includes('smsOptIn'))
  assert.ok(route.includes("sms_opted_out_at: smsOptOut ? now : null"))
  assert.ok(route.includes("sms_consent_at: smsOptIn ? now : null"))
  assert.ok(route.includes("request_too_large"))
  assert.ok(route.includes('smsHelp'))
  assert.ok(route.includes('phone_inbound_number_not_configured'))
  assert.ok(route.includes('phone_inbound_recipient_mismatch'))
  assert.ok(route.includes('mms_media_not_yet_supported'))
  assert.ok(route.includes('eq("ext_id", inbound.messageId)'))
  assert.ok(route.includes('processed_at'))
  assert.doesNotMatch(route, /\.from\(["']crm_messages["']\)\.insert\(\{[^}]*user_id:\s*body/i)
})
