import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const route = readFileSync(new URL("../app/api/square/payments/create/route.ts", import.meta.url), "utf8")
const cashRoute = readFileSync(new URL("../app/api/square/payments/cash/route.ts", import.meta.url), "utf8")
const service = readFileSync(new URL("../lib/square/payment-service.ts", import.meta.url), "utf8")
const guard = readFileSync(new URL("../supabase/migrations/20261129050000_claris_square_reservation_payment_guard.sql", import.meta.url), "utf8")
const paySheet = readFileSync(new URL("../components/copiloto/crm/sheets.tsx", import.meta.url), "utf8")

test("Payment API authenticates CRM user and reads reservation through owner-scoped RLS", () => {
  assert.match(route, /supabase\.auth\.getClaims\(\)/)
  assert.match(route, /\.eq\("id", body\.reservationId\)/)
  assert.match(route, /\.eq\("user_id", userId\)/)
  assert.match(route, /reservation_not_found/)
  assert.doesNotMatch(route, /body\.userId|body\.clientId|body\.amount/)
})

test("Payment API rejects unsupported fields and accepts only one-time card tokens, never raw card data", () => {
  assert.match(route, /unsupported_payment_fields/)
  assert.match(route, /sourceId/)
  assert.match(route, /verificationToken/)
  assert.doesNotMatch(route, /cardNumber|cvv|pan|expiryMonth|expiryYear/i)
  assert.match(service, /source_id: input\.method === "cash" \? "CASH" : input\.sourceId/)
  assert.doesNotMatch(service, /card_number|cvv|pan/i)
})

test("Server calculates reservation total and rejects a browser amount mismatch", () => {
  assert.match(service, /calculateChargeMinor\(input\.reservation\)/)
  assert.match(service, /input\.expectedAmountMinor !== amountMinor/)
  assert.match(service, /fare_all_in/)
  assert.match(service, /waitFee = Math\.max\(0, wait - grace\)/)
  assert.match(cashRoute, /calculateChargeMinor\(reservation\)/)
  assert.match(cashRoute, /Number\(body\.amountMinor\) !== expectedAmountMinor/)
})

test("Cash payment uses Square CASH source and buyer-supplied tender details", () => {
  assert.match(service, /cash_details: \{ buyer_supplied_money:/)
  assert.match(service, /cashTenderedMinor < amountMinor/)
  assert.match(cashRoute, /method: "cash"/)
})

test("Card payment is sent only to Sandbox with idempotency and optional buyer verification", () => {
  assert.match(service, /https:\/\/connect\.squareupsandbox\.com\/v2/)
  assert.match(service, /idempotency_key: input\.idempotencyKey/)
  assert.match(service, /verification_token/)
  assert.match(service, /"Square-Version": SQUARE_API_VERSION/)
})

test("Ambiguous provider timeouts are stored as unknown so the same idempotency key can safely retry", () => {
  assert.match(service, /status: "unknown"/)
  assert.match(service, /reason: "provider_unknown"/)
  assert.match(route, /provider_unknown/)
  assert.match(route, /status: result\.status === "completed" \? 200 : 202/)
})

test("Only completed Square payments update reservation paid fields through service_role", () => {
  assert.match(service, /status === "completed"[\s\S]*?markReservationPaid/)
  assert.match(service, /pay_via: input\.method === "cash" \? "Square Cash Record \(Sandbox\)" : "Square Sandbox API"/)
  assert.match(guard, /current_user <> 'service_role'/)
  assert.match(guard, /square_payment_fields_are_server_managed/)
  assert.match(guard, /before insert or update of paid, paid_at, payment_method, pay_ref, pay_via/i)
})

test("Payment service and privileged database access remain server-only", () => {
  assert.match(service, /^import "server-only"/)
  const admin = readFileSync(new URL("../lib/crm/supabase-admin.ts", import.meta.url), "utf8")
  assert.match(admin, /^import "server-only"/)
})

test("Square cash UI trusts server-side reservation update instead of browser-side paid mutation", () => {
  const start = paySheet.indexOf("async function recordCashInSquare")
  const end = paySheet.indexOf("return (", start)
  const cashHandler = paySheet.slice(start, end)
  assert.match(cashHandler, /fetch\("\/api\/square\/payments\/cash"/)
  assert.match(cashHandler, /ctx\.refreshCloud\(\)/)
  assert.doesNotMatch(cashHandler, /markPaid\(/)
})
