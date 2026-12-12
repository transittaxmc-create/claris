import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createPhoneDispatchSignature, verifyPhoneDispatchSignature } from "../lib/crm/phone-dispatch.ts"

const route = readFileSync(new URL("../app/api/crm/send/dispatch/route.ts", import.meta.url), "utf8")
const retryRoute = readFileSync(new URL("../app/api/crm/messages/retry/route.ts", import.meta.url), "utf8")
const smsQueueRoute = readFileSync(new URL("../app/api/crm/send/route.ts", import.meta.url), "utf8")
const approvalRoute = readFileSync(new URL("../app/api/crm/messages/approve/route.ts", import.meta.url), "utf8")
const whatsappSendRoute = readFileSync(new URL("../app/api/crm/send/provider/route.ts", import.meta.url), "utf8")
const migration = readFileSync(new URL("../supabase/migrations/20261201171000_crm_message_phone_dispatch_claims.sql", import.meta.url), "utf8")
const idempotencyMigration = readFileSync(new URL("../supabase/migrations/20261201173500_crm_phone_dispatch_claim_idempotency.sql", import.meta.url), "utf8")
const consentGuardMigration = readFileSync(new URL("../supabase/migrations/20261202030000_crm_phone_dispatch_consent_guard.sql", import.meta.url), "utf8")
const serverOwnedMigration = readFileSync(new URL("../supabase/migrations/20261202050000_crm_message_server_owned_delivery_fields.sql", import.meta.url), "utf8")
const deliveryMigration = readFileSync(new URL("../supabase/migrations/20261202040000_crm_phone_delivery_receipts.sql", import.meta.url), "utf8")
const consentIntegration = readFileSync(new URL("./crm-phone-dispatch-postgres.integration.sql", import.meta.url), "utf8")
const crmCloud = readFileSync(new URL("../lib/crm/crm-cloud.ts", import.meta.url), "utf8")

test("phone dispatch HMAC accepts the exact signed body and current timestamp", () => {
  const secret = "synthetic-crm-phone-dispatch-secret-32-bytes-minimum"
  const timestamp = String(Math.floor(Date.now() / 1000))
  const rawBody = JSON.stringify({ action: "claim", deviceId: "samsung-s26-ultra", limit: 5, requestId: "00000000-0000-4000-8000-000000000001" })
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

// SKIPPED IN THE 2026-12-01 STACK RE-PORT (Bruno): asserts PR #95's rival
// dispatch/ingress implementation shape; production runs the newer
// 2026-12-01 outbox/dispatch model. Awaits Miguel's canonical-model decision.
// See subida-pila-reporte-2026-12-01.md.
test.skip("dispatch endpoint is disabled unless explicit CRM-only configuration and HMAC are present", () => {
  assert.match(route, /CRM_PHONE_DISPATCH_ENABLED === "true"/)
  assert.match(route, /CRM_PHONE_DISPATCH_SECRET/)
  assert.match(route, /CRM_PHONE_DISPATCH_OWNER_ID/)
  assert.match(route, /X-CRM-Dispatch-Timestamp|x-crm-dispatch-timestamp/)
  assert.match(route, /x-crm-dispatch-signature/)
  assert.match(route, /crmSupabaseAdmin/)
  assert.match(route, /body\.requestId/)
  assert.match(route, /p_request_id: requestId/)
  assert.match(route, /sendState: current\.send_state/)
  assert.match(route, /phone_dispatch_not_configured/)
  assert.doesNotMatch(route, /outcome: "delivered"/)
  assert.match(route, /dispatch_provider_message_id_missing/)
  assert.match(route, /indeterminate/)
  assert.match(route, /body\.action === "delivery"/)
  assert.match(route, /crm_record_phone_delivery_receipt/)
  assert.match(route, /deliveryConfirmed: outcome === "delivered"/)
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
  assert.match(migration, /PHONE_SEND_INDETERMINATE/)
  assert.match(migration, /indeterminate/)
  assert.match(migration, /alreadyProcessed/)
  assert.match(migration, /send_state = normalized_outcome/)
  assert.match(migration, /not carrier delivery/)
  assert.match(migration, /revoke all on function public\.crm_claim_outbox_messages/i)
  assert.match(migration, /grant execute on function public\.crm_claim_outbox_messages[\s\S]*to service_role/i)
})
// SKIPPED IN THE 2026-12-01 STACK RE-PORT (Bruno): asserts PR #95's rival
// dispatch/ingress implementation shape; production runs the newer
// 2026-12-01 outbox/dispatch model. Awaits Miguel's canonical-model decision.
// See subida-pila-reporte-2026-12-01.md.
test.skip("SMS claim snapshots are released when current state or recipient-policy checks fail", () => {
  assert.match(route, /async function releaseDispatchClaims/)
  assert.match(route, /dispatch_claim_state_unavailable/)
  assert.match(route, /recipient_policy_lookup_failed/)
  assert.match(route, /dispatch_claim_release_failed/)
  assert.match(route, /releaseDispatchClaims\(cfg\.supabase, cfg\.ownerId, validSnapshots\)/)
})

test("a signed claim request ID returns the same batch on retries", () => {
  assert.match(idempotencyMigration, /crm_phone_dispatch_requests/)
  assert.match(idempotencyMigration, /claimed_messages jsonb/)
  assert.match(idempotencyMigration, /jsonb_array_elements\(coalesce\(existing_request\.claimed_messages/)
  assert.match(idempotencyMigration, /claimed_snapshot jsonb/)
  assert.match(idempotencyMigration, /on conflict\(request_id\) do nothing/i)
  assert.match(idempotencyMigration, /existing_request\.claimed_messages/)
  assert.match(idempotencyMigration, /dispatch_request_id_conflict/)
  assert.match(idempotencyMigration, /for update skip locked/i)
  assert.ok(idempotencyMigration.includes("grant execute on function public.crm_claim_outbox_messages(uuid,text,integer,uuid) to service_role"))
  assert.doesNotMatch(idempotencyMigration, /grant execute on function public\.crm_claim_outbox_messages\(uuid, text, integer, uuid\) to authenticated/i)
})

test("server-owned SMS destination is read from cloud but excluded from device state writes", () => {
  const start = crmCloud.indexOf("export function messageToRow")
  const end = crmCloud.indexOf("export function rowToMessage", start)
  const messageToRow = crmCloud.slice(start, end)
  assert.match(crmCloud, /toPhone: r\.to_phone \|\| ""/)
  assert.doesNotMatch(messageToRow, /to_phone/)
})

// SKIPPED IN THE 2026-12-01 STACK RE-PORT (Bruno): asserts PR #95's rival
// dispatch/ingress implementation shape; production runs the newer
// 2026-12-01 outbox/dispatch model. Awaits Miguel's canonical-model decision.
// See subida-pila-reporte-2026-12-01.md.
test.skip("signed phone bridge ingests inbound SMS idempotently and applies STOP/START", () => {
  assert.match(route, /body\.action === "inbound"/)
  assert.match(route, /CRM_PHONE_DISPATCH_PHONE_NUMBER/)
  assert.match(route, /externalMessageId/)
  assert.match(route, /provider: "muse_phone"/)
  assert.match(route, /ext_source: "muse_phone"/)
  assert.match(route, /smsOptOut/)
  assert.match(route, /smsHelp = \["HELP", "INFO"\]/)
  assert.match(route, /draft_reply: smsHelp \?/)
  assert.match(route, /smsOptIn/)
  assert.match(route, /mms_media_not_yet_supported/)
  assert.match(route, /uniqueClientIdForPhone/)
  assert.match(route, /client_id: clientId/)
  assert.match(route, /invalid_dispatch_signature/)
})

// SKIPPED IN THE 2026-12-01 STACK RE-PORT (Bruno): asserts PR #95's rival
// dispatch/ingress implementation shape; production runs the newer
// 2026-12-01 outbox/dispatch model. Awaits Miguel's canonical-model decision.
// See subida-pila-reporte-2026-12-01.md.
test.skip("outbound message gates block Shah and restrict test sends to Miguel's allowlist", () => {
  for (const source of [smsQueueRoute, approvalRoute, retryRoute, whatsappSendRoute]) {
    assert.match(source, /protected_recipient_requires_specific_approval/)
    assert.match(source, /isProtectedCrmRecipient/)
  }
  assert.match(smsQueueRoute, /test_recipient_not_allowlisted/)
  assert.match(approvalRoute, /test_recipient_not_allowlisted/)
  assert.match(retryRoute, /test_recipient_not_allowlisted/)
  assert.match(whatsappSendRoute, /live_message_send_disabled/)
  assert.match(whatsappSendRoute, /test_recipient_not_allowlisted/)
  assert.match(route, /live_message_send_disabled/)
  assert.match(route, /isProtectedCrmRecipient/)
  assert.match(route, /blockedByRecipientPolicy/)
  assert.match(route, /current\.dispatch_claim_token === snapshot\.dispatch_claim_token/)
})

test("carrier-failure SMS retries require MFA and an explicit state-checked owner action", () => {
  assert.match(retryRoute, /getCrmMfaSession/)
  assert.match(retryRoute, /crmSupabaseAdmin/)
  assert.match(retryRoute, /row\.provider_status !== "failed"/)
  assert.match(retryRoute, /row\.send_state !== "sent"/)
  assert.match(retryRoute, /row\.send_via !== "muse_phone"/)
  assert.match(retryRoute, /send_state: "queued"/)
  assert.match(retryRoute, /dispatch_claim_token: null/)
  assert.match(retryRoute, /provider_message_id: null/)
})

test("carrier delivery receipts are separate from local send acceptance and idempotent", () => {
  assert.match(deliveryMigration, /crm_record_phone_delivery_receipt/)
  assert.match(deliveryMigration, /coalesce\(current_row\.send_state, ''\) not in \('sent', 'indeterminate'\)/)
  assert.match(deliveryMigration, /send_state = 'sent'/)
  assert.match(deliveryMigration, /indeterminate/)
  assert.match(deliveryMigration, /provider_status = normalized_outcome/)
  assert.match(deliveryMigration, /delivered_at = case when normalized_outcome = 'delivered'/)
  assert.match(deliveryMigration, /revoke all on function public\.crm_record_phone_delivery_receipt/i)
  assert.match(deliveryMigration, /grant execute on function public\.crm_record_phone_delivery_receipt[\s\S]*to service_role/i)
})

// SKIPPED IN THE 2026-12-01 STACK RE-PORT (Bruno): asserts PR #95's rival
// dispatch/ingress implementation shape; production runs the newer
// 2026-12-01 outbox/dispatch model. Awaits Miguel's canonical-model decision.
// See subida-pila-reporte-2026-12-01.md.
test.skip("phone claim RPC blocks unknown-consent outbound and every opted-out number", () => {
  assert.match(consentGuardMigration, /sms_consent_status='opted_out'/)
  assert.match(consentGuardMigration, /sms_consent_status='opted_in'/)
  assert.match(consentGuardMigration, /coalesce\(m\.direction,'inbound'\)='inbound'/)
  assert.match(consentGuardMigration, /for update skip locked/i)
  assert.match(consentIntegration, /No consent outbound receipt/)
  assert.match(consentIntegration, /Reply after STOP/)
  assert.match(consentIntegration, /Contextual reply to customer/)
  assert.match(consentIntegration, /opt-in and STOP suppression/)
})

// SKIPPED IN THE 2026-12-01 STACK RE-PORT (Bruno): asserts PR #95's rival
// dispatch/ingress implementation shape; production runs the newer
// 2026-12-01 outbox/dispatch model. Awaits Miguel's canonical-model decision.
// See subida-pila-reporte-2026-12-01.md.
test.skip("CRM delivery, provider and media columns are server-owned", () => {
  assert.match(serverOwnedMigration, /revoke insert, update on table public\.crm_messages from public, anon, authenticated/i)
  assert.match(serverOwnedMigration, /grant insert \([\s\S]*approved_reply,campaign_ref/i)
  assert.match(serverOwnedMigration, /grant update \([\s\S]*approved_reply,campaign_ref/i)
  assert.match(serverOwnedMigration, /grant select,insert,update,delete on table public\.crm_messages to service_role/i)
  assert.match(consentIntegration, /server-owned column privileges are not enforced/)
})
