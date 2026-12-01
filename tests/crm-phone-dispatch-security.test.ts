import test from "node:test"
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { verifyPhoneDispatchSignature } from "../lib/crm/phone-dispatch-security.ts"

const secret = "synthetic-only-secret-value-at-least-32-characters"
const requestId = "550e8400-e29b-41d4-a716-446655440000"
const raw = JSON.stringify({ action: "claim" })
const now = 1_800_000_000_000
const timestamp = String(now / 1000)
const signature = createHmac("sha256", secret).update(timestamp + "." + requestId + "." + raw).digest("hex")

test("accepts a valid signed request with a fresh timestamp and UUID", () => {
  assert.equal(verifyPhoneDispatchSignature(raw, timestamp, requestId, "sha256=" + signature, secret, now), true)
})

test("rejects a modified body, stale timestamp, malformed UUID and wrong secret", () => {
  assert.equal(verifyPhoneDispatchSignature(raw + " ", timestamp, requestId, signature, secret, now), false)
  assert.equal(verifyPhoneDispatchSignature(raw, String(now / 1000 - 301), requestId, signature, secret, now), false)
  assert.equal(verifyPhoneDispatchSignature(raw, timestamp, "not-a-uuid", signature, secret, now), false)
  assert.equal(verifyPhoneDispatchSignature(raw, timestamp, requestId, signature, "short", now), false)
})

test("rejects malformed and non-hex signatures without throwing", () => {
  assert.equal(verifyPhoneDispatchSignature(raw, timestamp, requestId, "sha256=bad", secret, now), false)
  assert.equal(verifyPhoneDispatchSignature(raw, timestamp, requestId, "z".repeat(64), secret, now), false)
})
