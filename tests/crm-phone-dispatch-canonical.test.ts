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

test("live SMS claim excludes synthetic QA, other lanes and every inbound row", () => {
  assert.match(migration, /m\.is_test=coalesce\(p_test_mode,false\)/)
  assert.match(migration, /m\.lane='sms_transport'/)
  assert.equal((migration.match(/m\\.direction\\s*=\\s*'outbound'/g) ?? []).length, 2)
  assert.doesNotMatch(migration, /m\\.direction\\s*=\\s*'inbound'/)
  assert.match(migration, /p_test_mode boolean/)
  assert.match(migration, /p_allowed_phones text\[\]/)
  assert.match(migration, /dispatch_test_allowlist_required/)
  assert.match(migration, /any\(normalized_allowed_phones\)/)
  assert.match(migration, /test_mode boolean not null default false/)
  assert.match(migration, /allowed_phones text\[\] not null default/)
  assert.match(migration, /existing_request\.test_mode is distinct from/)
  assert.match(migration, /existing_request\.allowed_phones is distinct from/)
  assert.match(migration, /'shah'=any\(regexp_split_to_array/)
  assert.match(migration, /m\.send_state='sending'/)
  assert.match(migration, /m\.dispatch_claim_token=\(entry\.value->>'dispatch_claim_token'\)::uuid/)
  assert.match(migration, /sms_consent_status='opted_out'/)
  assert.match(migration, /sms_consent_status='opted_in'/)
  assert.match(migration, /create or replace function public\.crm_check_sms_dispatch_consent/)
  assert.equal((migration.match(/crm_check_sms_dispatch_consent\\(m\\.user_id,m\\.to_phone,'outbound'\\)/g) ?? []).length, 2)
  assert.match(migration, /grant execute on function public\.crm_check_sms_dispatch_consent.*to service_role/is)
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
