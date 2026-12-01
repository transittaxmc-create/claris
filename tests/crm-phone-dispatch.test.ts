import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createPhoneDispatchSignature, verifyPhoneDispatchSignature } from "../lib/crm/phone-dispatch.ts"

const route = readFileSync(new URL("../app/api/crm/send/dispatch/route.ts", import.meta.url), "utf8")
const migration = readFileSync(new URL("../supabase/migrations/20261201171000_crm_message_phone_dispatch_claims.sql", import.meta.url), "utf8")

test("phone dispatch HMAC accepts the exact signed body and current timestamp", () => {
  const secret = "synthetic-crm-phone-dispatch-secret-32-bytes-minimum"
  const timestamp = String(Math.floor(Date.now() / 1000))
  const rawBody = JSON.stringify({ action: "claim", deviceId: "samsung-s26-ultra", limit: 5 })
  const signature = createPhoneDispatchSignature(secret, timestamp, rawBody)
  assert.equal(verifyPhoneDispatchSignature({ secret, timestamp, signature, rawBody }), true)
  assert.equal(verifyPhoneDispatchSignature({ secret, timestamp, signature, rawBody: rawBody + " " }), false)
})

test("phone dispatch HMAC rejects stale timestamps, malformed signatures and short secrets", () => {
  const secret = "synthetic-crm-phone-dispatch-secret-32-bytes-minimum"
  const timestamp = String(Math.floor(Date.now() / 1000) - 600)
  const rawBody = '{"action":"claim"}'
  const signature = createPhoneDispatchSignature(secret, timestamp, rawBody)
  assert.equal(verifyPhoneDispatchSignature({ secret, timestamp, signature, rawBody }), false)
  assert.equal(verifyPhoneDispatchSignature({ secret, timestamp: "bad", signature, rawBody }), false)
  assert.equal(verifyPhoneDispatchSignature({ secret: "short", timestamp, signature, rawBody }), false)
  assert.equal(verifyPhoneDispatchSignature({ secret, timestamp: String(Math.floor(Date.now() / 1000)), signature: "00", rawBody }), false)
})

test("dispatch endpoint is disabled unless explicit CRM-only configuration and HMAC are present", () => {
  assert.match(route, /CRM_PHONE_DISPATCH_ENABLED === "true"/)
  assert.match(route, /CRM_PHONE_DISPATCH_SECRET/)
  assert.match(route, /CRM_PHONE_DISPATCH_OWNER_ID/)
  assert.match(route, /X-CRM-Dispatch-Timestamp|x-crm-dispatch-timestamp/)
  assert.match(route, /x-crm-dispatch-signature/)
  assert.match(route, /crmSupabaseAdmin/)
  assert.match(route, /phone_dispatch_not_configured/)
  assert.doesNotMatch(route, /outcome: "delivered"/)
})

test("database claim is atomic, owner-scoped and result callbacks are idempotent", () => {
  assert.match(migration, /for update skip locked/i)
  assert.match(migration, /m\.user_id = p_user_id/)
  assert.match(migration, /m\.send_state = 'queued'/)
  assert.match(migration, /m\.status = 'approved'/)
  assert.match(migration, /dispatch_claim_token = gen_random_uuid\(\)/)
  assert.match(migration, /dispatch_attempts = coalesce\(m\.dispatch_attempts, 0\) \+ 1/)
  assert.match(migration, /dispatch_claim_mismatch/)
  assert.match(migration, /dispatch_device_mismatch/)
  assert.match(migration, /status = case when normalized_outcome = 'sent' then 'sent'/)
  assert.match(migration, /alreadyProcessed/)
  assert.match(migration, /send_state = normalized_outcome/)
  assert.match(migration, /not carrier delivery/)
  assert.match(migration, /revoke all on function public\.crm_claim_outbox_messages/i)
  assert.match(migration, /grant execute on function public\.crm_claim_outbox_messages.*to service_role/is)
})
