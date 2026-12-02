import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const migration = readFileSync(new URL("../supabase/migrations/20261202060000_crm_phone_dispatch_canonical_hardening.sql", import.meta.url), "utf8")

test("canonical SMS claim is server-only, owner-scoped and request-hash bound", () => {
  assert.match(migration, /auth\.role\(\).*service_role/s)
  assert.match(migration, /m\.user_id=p_user_id/)
  assert.match(migration, /p_request_id uuid/)
  assert.match(migration, /p_request_hash text/)
  assert.match(migration, /request_hash<>normalized_hash/)
  assert.match(migration, /dispatch_request_id_conflict/)
  assert.match(migration, /for update skip locked/i)
  assert.match(migration, /revoke all on function public\.crm_claim_outbox_messages/i)
  assert.match(migration, /grant execute on function public\.crm_claim_outbox_messages.*to service_role/is)
})

test("live SMS claim excludes synthetic QA, other lanes and unknown direction", () => {
  assert.match(migration, /m\.is_test=false/)
  assert.match(migration, /m\.lane='sms_transport'/)
  assert.match(migration, /m\.direction in \('inbound','outbound'\)/)
  assert.match(migration, /m\.direction='inbound'/)
  assert.match(migration, /m\.direction='outbound'/)
  assert.match(migration, /sms_consent_status='opted_out'/)
  assert.match(migration, /sms_consent_status='opted_in'/)
})

test("QA isolation fields are server-owned at the database boundary", () => {
  assert.match(migration, /crm_guard_message_test_fields/)
  assert.match(migration, /before insert or update on public\.crm_messages/i)
  assert.match(migration, /crm_test_fields_server_owned/)
  assert.match(migration, /coalesce\(auth\.role\(\), ''\) <> 'service_role'/)
})

test("request replay returns the stored claim snapshot and does not claim a second batch", () => {
  assert.match(migration, /on conflict\(request_id\) do nothing/i)
  assert.match(migration, /existing_request\.claimed_messages/)
  assert.match(migration, /jsonb_array_elements\(coalesce\(existing_request\.claimed_messages/)
  assert.match(migration, /claimed_snapshot/)
  assert.match(migration, /update public\.crm_phone_dispatch_requests/)
})

test("the claim migration does not send SMS or automatically reclaim ambiguous sends", () => {
  assert.doesNotMatch(migration, /net\.http_post|fetch\(|twilio|zapclaw/i)
  assert.doesNotMatch(migration, /send_state\s*=\s*'queued'[\s\S]{0,200}send_state\s*=\s*'sending'/i)
})
