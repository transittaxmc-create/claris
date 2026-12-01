import test from "node:test"
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import {
  normalizeCrmIncomingChannel,
  resolveCrmWebhookAccount,
  verifyCrmIncomingWebhookSignature,
} from "../lib/crm/incoming-webhook-security.ts"

const secret = "synthetic-webhook-secret-with-at-least-32-characters"
const now = 1_800_000_000_000
const timestamp = String(Math.floor(now / 1000))
const body = JSON.stringify({ providerAccountId: "synthetic-phone-number-id", from: "+15550000001", body: "Synthetic request" })
const sign = (raw: string, ts = timestamp) =>
  "sha256=" + createHmac("sha256", secret).update(ts + ".").update(raw).digest("hex")

test("accepts exact timestamp-bound raw-body HMAC", () => {
  assert.equal(verifyCrmIncomingWebhookSignature(body, sign(body), timestamp, secret, now), true)
})

test("rejects tampering, missing headers, weak secrets and malformed signatures", () => {
  assert.equal(verifyCrmIncomingWebhookSignature(body + " ", sign(body), timestamp, secret, now), false)
  assert.equal(verifyCrmIncomingWebhookSignature(body, null, timestamp, secret, now), false)
  assert.equal(verifyCrmIncomingWebhookSignature(body, sign(body), timestamp, "short", now), false)
  assert.equal(verifyCrmIncomingWebhookSignature(body, "sha256=bad", timestamp, secret, now), false)
  assert.equal(verifyCrmIncomingWebhookSignature(body, sign(body), null, secret, now), false)
})

test("rejects stale and future timestamps outside the replay window", () => {
  const stale = String(Number(timestamp) - 301)
  const future = String(Number(timestamp) + 301)
  assert.equal(verifyCrmIncomingWebhookSignature(body, sign(body, stale), stale, secret, now), false)
  assert.equal(verifyCrmIncomingWebhookSignature(body, sign(body, future), future, secret, now), false)
})

test("resolves exact provider account IDs to explicit owner and isolated business lane", () => {
  const ownerA = "11111111-1111-4111-8111-111111111111"
  const ownerB = "22222222-2222-4222-8222-222222222222"
  const config = JSON.stringify({
    "tax-phone-id": { userId: ownerA, lane: "tax" },
    "transport-phone-id": { userId: ownerB, lane: "transport" },
  })
  assert.deepEqual(resolveCrmWebhookAccount("tax-phone-id", config), {
    userId: ownerA, lane: "taxes", fn: "tax_preparation",
  })
  assert.deepEqual(resolveCrmWebhookAccount("transport-phone-id", config), {
    userId: ownerB, lane: "transport_reservations", fn: "transport",
  })
  assert.equal(resolveCrmWebhookAccount("unknown-phone-id", config), null)
})

test("rejects malformed account maps, owner IDs and unapproved lanes", () => {
  assert.equal(resolveCrmWebhookAccount("phone", "{bad"), null)
  assert.equal(resolveCrmWebhookAccount("phone", JSON.stringify({ phone: { userId: "owner", lane: "tax" } })), null)
  assert.equal(resolveCrmWebhookAccount("phone", JSON.stringify({ phone: { userId: "11111111-1111-4111-8111-111111111111", lane: "admin" } })), null)
  assert.equal(resolveCrmWebhookAccount("phone", null), null)
})

test("normalizes only explicitly supported message channels", () => {
  assert.equal(normalizeCrmIncomingChannel("sms"), "SMS")
  assert.equal(normalizeCrmIncomingChannel("wa1"), "WhatsApp")
  assert.equal(normalizeCrmIncomingChannel("WhatsApp"), "WhatsApp")
  assert.equal(normalizeCrmIncomingChannel("Other"), "Other")
  assert.equal(normalizeCrmIncomingChannel("unexpected"), null)
  assert.equal(normalizeCrmIncomingChannel(42), null)
})
