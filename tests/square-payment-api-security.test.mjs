import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const cashRoute = readFileSync(new URL("../app/api/square/payments/cash/route.ts", import.meta.url), "utf8")
const createRoute = readFileSync(new URL("../app/api/square/payments/create/route.ts", import.meta.url), "utf8")
const service = readFileSync(new URL("../lib/square/payment-service.ts", import.meta.url), "utf8")
const cardUi = readFileSync(new URL("../components/copiloto/crm/square-card-checkout.tsx", import.meta.url), "utf8")

test("Payment routes require authenticated CRM claims and owner-scoped reservation/client reads", () => {
  assert.match(cashRoute, /supabase\.auth\.getClaims\(\)/)
  assert.match(cashRoute, /\.eq\("user_id", userId\)/)
  assert.match(cashRoute, /calculateChargeMinor\(reservation\)/)
  assert.match(createRoute, /supabase\.auth\.getClaims\(\)/)
  assert.match(createRoute, /\.eq\("user_id", userId\)/)
  assert.match(createRoute, /createSquarePayment/)
  assert.doesNotMatch(createRoute, /body\.(userId|squareCustomerId|status|squarePaymentId)/)
})

test("Browser cannot choose the final charge amount or inject unsupported payment fields", () => {
  assert.match(cashRoute, /expectedAmountMinor/)
  assert.match(cashRoute, /amount_mismatch/)
  assert.match(createRoute, /unsupported_payment_fields/)
  assert.match(service, /calculateChargeMinor\(input\.reservation\)/)
  assert.match(service, /input\.expectedAmountMinor !== amountMinor/)
})

test("Cash and card payment requests use Square Sandbox and tokenized payment sources only", () => {
  assert.match(service, /https:\/\/connect\.squareupsandbox\.com\/v2/)
  assert.match(service, /source_id: input\.method === "cash" \? "CASH" : input\.sourceId/)
  assert.match(service, /cash_details:\s*\{\s*buyer_supplied_money:/)
  assert.match(service, /location_id: locationId/)
  assert.match(createRoute, /card_token_required/)
  assert.match(createRoute, /cash_payment_must_not_include_card_tokens/)
  assert.match(cardUi, /cardApi\.card\.tokenize\(\)/)
  assert.match(cardUi, /verifyBuyer/)
})

test("Payment ledger uses user-scoped idempotency and stores no raw card or provider payload", () => {
  assert.match(service, /idempotency_key: input\.idempotencyKey/)
  assert.match(service, /existing\.amount_minor/)
  assert.match(service, /existing\.reservation_id/)
  assert.match(service, /square_response:\s*\{/)
  assert.doesNotMatch(service, /response\.text\(\)|response\.clone\(\)|console\.(log|error)/)
  assert.doesNotMatch(service, /card_number|cvv|pan|raw_card/)
})

test("Reservation is marked paid only after Square returns COMPLETED", () => {
  assert.match(service, /status === "completed"\s*\?\s*await markReservationPaid/)
  assert.match(service, /paid: true/)
  assert.match(service, /status: "Completed"/)
  assert.match(cardUi, /result\.status !== "completed"/)
})

test("Timeout and ambiguous Square results are not silently marked paid", () => {
  assert.match(service, /status: "unknown"/)
  assert.match(service, /provider_unknown/)
  assert.match(cashRoute, /result\.status === "completed" \? 200 : 202/)
  assert.match(cardUi, /reservation has not been marked paid/)
})
