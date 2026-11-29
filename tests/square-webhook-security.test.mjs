import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const route = readFileSync(new URL("../app/api/square/webhooks/route.ts", import.meta.url), "utf8")
const migration = readFileSync(new URL("../supabase/migrations/20261129060000_claris_square_webhook_inbox.sql", import.meta.url), "utf8")
const paymentService = readFileSync(new URL("../lib/square/payment-service.ts", import.meta.url), "utf8")
const security = readFileSync(new URL("../lib/square/webhook-security.mjs", import.meta.url), "utf8")

test("Square webhook validates HMAC-SHA256 against configured notification URL plus exact raw body", () => {
  assert.match(security, /createHmac\("sha256", signatureKey\)/)
  assert.match(security, /\.update\(notificationUrl \+ rawBody, "utf8"\)/)
  assert.match(security, /timingSafeEqual\(received, expected\)/)
  assert.match(route, /verifySquareWebhookSignature\(rawBody, signature, notificationUrl, signatureKey\)/)
  assert.match(route, /x-square-hmacsha256-signature/i)
  assert.match(route, /SQUARE_SANDBOX_WEBHOOK_SIGNATURE_KEY/)
  assert.match(route, /SQUARE_SANDBOX_WEBHOOK_NOTIFICATION_URL/)
  assert.match(route, /request\.text\(\)/)
})

test("Webhook inbox is private, event-id deduplicated, and stores no raw webhook body", () => {
  assert.match(migration, /event_id text primary key/)
  assert.match(migration, /enable row level security/i)
  assert.match(migration, /revoke all on table public\.crm_square_webhook_events from anon, authenticated/i)
  assert.match(migration, /grant all on table public\.crm_square_webhook_events to service_role/i)
  assert.match(migration, /processing_lock_id/)
  assert.match(route, /processing_status === "processed" \|\| prior\.processing_status === "ignored"/)
  assert.doesNotMatch(migration, /raw_body|payload jsonb/i)
})

test("Webhook processing is limited to payment events and one Sandbox merchant owner", () => {
  assert.match(route, /eventType === "payment\.created" \|\| eventType === "payment\.updated"/)
  assert.match(route, /\.eq\("environment", "sandbox"\)/)
  assert.match(route, /\.eq\("connection_status", "connected"\)/)
  assert.match(route, /\.limit\(2\)/)
  assert.match(route, /hasSingleMerchantOwner\(owners\.length\)/)
  assert.match(route, /const locationId = process\.env\.SQUARE_SANDBOX_LOCATION_ID/)
  assert.match(route, /payment\.location_id !== locationId/)
  assert.match(route, /if \(!signatureKey \|\| !notificationUrl \|\| !locationId\)/)
})

test("Webhook reconciles only the matching owner ledger row and validates amount, currency, and tender", () => {
  assert.match(route, /payment\.reference_id/)
  assert.match(route, /\.eq\("user_id", userId\)/)
  assert.match(route, /squarePaymentMatchesLedger\(payment, ledger, locationId\)/)
  assert.match(security, /payment\.amount_money\?\.amount === amountMinor/)
  assert.match(security, /payment\.amount_money\?\.currency === ledger\.currency/)
  assert.match(security, /payment\.source_type === expectedSource/)
  assert.match(security, /actualTender\?\.amount === expectedTender/)
  assert.match(security, /actualChange === expectedChange/)
  assert.match(paymentService, /reference_id: paymentLedgerId/)
})

test("Out-of-order events cannot regress a newer payment snapshot", () => {
  assert.match(route, /incomingUpdatedAt/)
  assert.match(route, /priorUpdatedAt/)
  assert.match(route, /shouldIgnoreStalePaymentEvent\(ledger\.status, status, priorUpdatedAt, incomingUpdatedAt\)/)
  assert.match(route, /if \(!await finish\("processed"/)
  assert.match(route, /stale_event_ignored/)
  assert.match(security, /if \(incomingRank < currentRank\) return true/)
  assert.match(security, /incomingRank <= currentRank/)
})

test("Only a completed Square payment can mark its owned reservation paid", () => {
  const rpc = readFileSync(new URL("../supabase/migrations/20261129070000_claris_square_payment_reconcile_rpc.sql", import.meta.url), "utf8")
  assert.match(route, /p_new_status: status/)
  assert.match(route, /p_square_payment_id: paymentId/)
  assert.match(rpc, /if p_new_status = 'completed' and v_payment\.reservation_id is not null/)
  assert.match(rpc, /pay_ref = p_square_payment_id/)
  assert.match(rpc, /paid = true/)
  assert.match(rpc, /Square Cash Record \(Sandbox\)/)
  assert.match(rpc, /Square Sandbox API/)
})


test("Webhook uses transactional ledger/reservation RPC and retries race conflicts", () => {
  assert.match(route, /admin\.rpc\("crm_square_reconcile_payment"/)
  assert.match(route, /p_expected_status: ledger\.status/)
  assert.match(route, /p_expected_square_response: ledger\.square_response/)
  assert.match(route, /result\.outcome !== "applied"/)
  assert.match(route, /response\(\{ ok: true, retry: true \}, 202\)/)
})

test("Transactional RPC locks ledger and reservation rows, is owner-scoped and service-only", () => {
  const rpc = readFileSync(new URL("../supabase/migrations/20261129070000_claris_square_payment_reconcile_rpc.sql", import.meta.url), "utf8")
  assert.match(rpc, /auth\.role\(\) is distinct from 'service_role'/)
  assert.match(rpc, /where id = p_payment_ledger_id\s+and user_id = p_user_id\s+for update/i)
  assert.match(rpc, /where id = v_payment\.reservation_id\s+and user_id = p_user_id\s+for update/i)
  assert.match(rpc, /revoke all on function[\s\S]*?from public, anon, authenticated/i)
  assert.match(rpc, /grant execute on function[\s\S]*?to service_role/i)
})

test("Transactional RPC supports safe retry after an already-completed payment", () => {
  const rpc = readFileSync(new URL("../supabase/migrations/20261129070000_claris_square_payment_reconcile_rpc.sql", import.meta.url), "utf8")
  assert.match(rpc, /elsif v_payment\.status = p_new_status/)
  assert.match(rpc, /v_payment\.square_payment_id = p_square_payment_id/)
  assert.match(rpc, /if p_new_status = 'completed' and v_payment\.reservation_id is not null/)
  assert.match(route, /repairError/)
  assert.match(route, /payment_reconciliation_retry_failed/)
})
