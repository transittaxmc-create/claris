import test from "node:test"
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { readFileSync } from "node:fs"
import { verifyPhoneDispatchSignature } from "../lib/crm/phone-dispatch-security.ts"

const route = readFileSync(new URL("../app/api/crm/send/dispatch/route.ts", import.meta.url), "utf8")
const migration = readFileSync(new URL("../supabase/migrations/20261202060000_crm_phone_dispatch_canonical_hardening.sql", import.meta.url), "utf8")
const consent = readFileSync(new URL("../supabase/migrations/20261202030000_crm_phone_dispatch_consent_guard.sql", import.meta.url), "utf8")
const delivery = readFileSync(new URL("../supabase/migrations/20261202040000_crm_phone_delivery_receipts.sql", import.meta.url), "utf8")
const security = readFileSync(new URL("../lib/crm/phone-dispatch-security.ts", import.meta.url), "utf8")

test("canonical phone bridge authenticates exact raw body, timestamp, request ID and HMAC", () => {
  const secret = "synthetic-only-phone-dispatch-secret-32-bytes-minimum"
  const timestamp = String(Math.floor(Date.now() / 1000))
  const requestId = "550e8400-e29b-41d4-a716-446655440000"
  const raw = JSON.stringify({ action: "claim", deviceId: "samsung-s26-ultra", limit: 1 })
  const signature = createHmac("sha256", secret).update(timestamp + "." + requestId + "." + raw).digest("hex")
  assert.equal(verifyPhoneDispatchSignature(raw, timestamp, requestId, "sha256=" + signature, secret), true)
  assert.equal(verifyPhoneDispatchSignature(raw + " ", timestamp, requestId, "sha256=" + signature, secret), false)
  assert.match(security, /timestamp \+ "\." \+ requestId \+ "\." \+ raw/)
})

test("HTTP dispatcher uses only the canonical RPC model and never claims rows directly", () => {
  assert.match(route, /crm_claim_outbox_messages/)
  assert.match(route, /p_request_hash: requestHash/)
  assert.match(route, /crm_record_outbox_dispatch_result/)
  assert.match(route, /crm_record_phone_delivery_receipt/)
  assert.doesNotMatch(route, /from\("crm_messages"\)/)
  assert.doesNotMatch(route, /crm_dispatch_requests/)
  assert.match(route, /CRM_PHONE_DISPATCH_OWNER_ID/)
  assert.match(route, /CRM_PHONE_DISPATCH_DEVICE_ID/)
})

test("test mode is a hard stop and live sends require two explicit server gates", () => {
  assert.match(route, /CRM_MESSAGE_TEST_MODE === "true"/)
  assert.match(route, /providerDispatchBlocked: true/)
  assert.match(route, /test_mode_provider_dispatch_blocked/)
  assert.match(route, /CRM_PHONE_DISPATCH_ENABLED !== "true"/)
  assert.match(route, /CRM_LIVE_MESSAGE_SEND_ENABLED !== "true"/)
  assert.match(migration, /m\.is_test=false/)
  assert.match(migration, /add column if not exists is_test boolean not null default false/)
})

test("claim RPC binds request ID to request hash, owner and device", () => {
  assert.match(migration, /request_hash text not null default ''/)
  assert.match(migration, /normalized_hash !~ '\^\[a-f0-9\]\{64\}\$'/)
  assert.match(migration, /existing_request\.user_id<>p_user_id/)
  assert.match(migration, /existing_request\.device_id<>p_device_id/)
  assert.match(migration, /existing_request\.request_hash<>normalized_hash/)
  assert.match(migration, /for update skip locked/i)
  assert.match(migration, /m\.user_id=p_user_id/)
  assert.match(migration, /m\.is_test=false/)
})

test("consent/opt-out and carrier receipts remain separate from phone send acceptance", () => {
  assert.match(consent, /sms_consent_status='opted_out'/)
  assert.match(consent, /sms_consent_status='opted_in'/)
  assert.match(consent, /coalesce\(m\.direction,'inbound'\)='inbound'/)
  assert.match(delivery, /crm_record_phone_delivery_receipt/)
  assert.match(delivery, /provider_status = normalized_outcome/)
  assert.match(delivery, /delivered_at = case when normalized_outcome = 'delivered'/)
  assert.match(route, /body\.action === "delivery"/)
  assert.match(route, /body\.action === "result"/)
})
