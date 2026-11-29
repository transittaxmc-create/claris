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
  assert.match(route, /status === "completed" && ledger\.reservation_id/)
  assert.match(route, /reservation\.pay_ref === paymentId/)
  assert.match(route, /paid: true/)
  assert.match(route, /pay_via: isCash \? "Square Cash Record \(Sandbox\)" : "Square Sandbox API"/)
})


test("Concurrent events use a ledger compare-and-swap and leave losing events retryable", () => {
  assert.match(route, /\.eq\("status", ledger\.status\)/)
  assert.match(route, /\.eq\("square_response", ledger\.square_response\)/)
  assert.match(route, /paymentUpdate\.is\("square_response", null\)/)
  assert.match(route, /if \(!paymentUpdated\)/)
  assert.match(route, /finish\("failed", "payment_ledger_race"\)/)
  assert.match(route, /response\(\{ ok: true, retry: true \}, 202\)/)
})

test("A retried stale completed event repairs reservation state after a prior partial failure", () => {
  assert.match(route, /status === "completed" && ledger\.status === "completed" && ledger\.reservation_id/)
  assert.match(route, /reservationRechecked/)
  assert.match(route, /reservation\.pay_ref === paymentId/)
  assert.match(route, /payment_ledger_race/)
})
