import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const route = readFileSync(new URL("../app/api/square/payments/cash/route.ts", import.meta.url), "utf8")
const service = readFileSync(new URL("../lib/square/payments.ts", import.meta.url), "utf8")

test("Cash payment endpoint requires authenticated CRM claims and owner-scoped reservation/client reads", () => {
  assert.match(route, /origin !== new URL\(request\.url\)\.origin/)
  assert.match(route, /supabase\.auth\.getClaims\(\)/)
  assert.match(route, /\.eq\("user_id", userId\)/)
  assert.match(route, /client_reservation_mismatch/)
  assert.match(route, /createSquareSandboxCashPayment/)
  assert.doesNotMatch(route, /body\.(userId|squareCustomerId|status|squarePaymentId)/)
})

test("Cash payment endpoint accepts only UUID references and positive integer minor-unit amounts", () => {
  assert.match(route, /UUID_RE\.test\(body\.idempotencyKey\)/)
  assert.match(route, /Number\.isSafeInteger\(body\.amountMinor\)/)
  assert.match(route, /Number\(body\.cashTenderedMinor\) < Number\(body\.amountMinor\)/)
  assert.match(route, /!clientId && !reservationId/)
})

test("Square cash payments are pinned to Sandbox and use Square's CASH tender contract", () => {
  assert.match(service, /https:\/\/connect\.squareupsandbox\.com\/v2/)
  assert.match(service, /source_id: "CASH"/)
  assert.match(service, /cash_details:\s*\{\s*buyer_supplied_money:/)
  assert.match(service, /"Square-Version": SQUARE_API_VERSION/)
  assert.match(service, /PAYMENTS_WRITE|createSquareSandboxCashPayment/)
})

test("Payment records are server-managed, idempotent, and bind retries to the same payload", () => {
  assert.match(service, /from\("crm_square_payments"\)\s*\.insert/)
  assert.match(service, /idempotency_key: input\.idempotencyKey/)
  assert.match(service, /existing\.amount_minor/)
  assert.match(service, /existing\.cash_tendered_minor/)
  assert.match(service, /existing\.client_id/)
  assert.match(service, /existing\.reservation_id/)
  assert.match(service, /existing\.source_snapshot\?\.square_customer_id/)
  assert.match(service, /referenceId: inserted\.id/)
})

test("Payment persistence stores only allowlisted provider fields and never raw provider payloads or card data", () => {
  assert.match(service, /const safeResponse = \{/)
  assert.match(service, /square_response: safeResponse/)
  assert.doesNotMatch(service, /response\.text\(\)|response\.clone\(\)|console\.(log|error)/)
  assert.doesNotMatch(service, /card_number|cvv|pan|source_id:\s*input/)
})

test("Ambiguous provider timeout is marked unknown and retries retain the same Square idempotency key", () => {
  assert.match(service, /status: "unknown"/)
  assert.match(service, /provider_unknown/)
  assert.match(service, /duplicate_in_progress/)
  assert.match(service, /input\.idempotencyKey/)
})

test("Square response must match the expected USD amount and CASH tender before success", () => {
  assert.match(service, /returnedAmount !== input\.amountMinor/)
  assert.match(service, /returnedCurrency !== "USD"/)
  assert.match(service, /returnedSource !== "CASH"/)
  assert.match(service, /status: "unknown"/)
})
