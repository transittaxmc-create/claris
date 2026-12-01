import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const route = readFileSync(new URL("../app/api/square/customers/sync/route.ts", import.meta.url), "utf8")
const service = readFileSync(new URL("../lib/square/customer-sync.ts", import.meta.url), "utf8")
const guard = readFileSync(new URL("../supabase/migrations/20261129040000_claris_square_customer_link_guard.sql", import.meta.url), "utf8")
const customerService = readFileSync(new URL("../lib/square/customer-sync.ts", import.meta.url), "utf8")
const tokenService = readFileSync(new URL("../lib/square/token-service.ts", import.meta.url), "utf8")

test("Customer sync requires a verified CRM user and reads client data through owner-scoped RLS", () => {
  assert.match(route, /supabase\.auth\.getClaims\(\)/)
  assert.match(route, /\.eq\("id", body\.clientId\)/)
  assert.match(route, /\.eq\("user_id", userId\)/)
  assert.match(route, /select\("id,name,company,email,phone,square_customer_id"\)/)
  assert.doesNotMatch(route, /body\.(name|email|phone|company|user_id)/)
})

test("Customer sync uses only the fixed Square Sandbox API host and current version", () => {
  assert.match(service, /https:\/\/connect\.squareupsandbox\.com\/v2/)
  assert.match(service, /"Square-Version": SQUARE_API_VERSION/)
  assert.match(service, /getSquareSandboxAccessToken\(userId\)/)
})

test("Customer matching uses exact email and phone filters and rejects ambiguous matches", () => {
  assert.match(service, /email_address: \{ exact: email \}/)
  assert.match(service, /phone_number: \{ exact: phone \}/)
  assert.match(service, /matches\.size > 1/)
  assert.match(service, /reason: "multiple_matches"/)
})

test("Customer creation uses a stable idempotency key and Claris reference ID", () => {
  assert.match(service, /createHash\("sha256"\)/)
  assert.match(service, /idempotency_key: customerIdempotencyKey\(userId, client\.id\)/)
  assert.match(service, /reference_id: client\.id/)
})

test("Only trusted server code updates Square linkage fields and the database guard rejects browser forgery", () => {
  assert.match(service, /admin\.from\("crm_clients"\)\.update/)
  assert.match(service, /\.eq\("user_id", userId\)/)
  assert.match(guard, /current_user <> 'service_role'/)
  assert.match(guard, /square_link_fields_are_server_managed/)
  assert.match(guard, /before insert or update of square_customer_id, square_sync_state, square_synced_at/i)
})

test("Existing Square customer updates use optimistic concurrency with the Square version", () => {
  const customerSync = readFileSync(new URL("../lib/square/customer-sync.ts", import.meta.url), "utf8")
  assert.match(customerSync, /typeof current\.version !== "number"/)
  assert.match(customerSync, /version: current\.version/)
  assert.match(customerSync, /accessToken, patch, "PUT"/)
  assert.match(customerSync, /updateExistingSquareCustomer\(squareCustomerId, client, token\.accessToken\)/)
})

test("Privileged Square token and customer services are marked server-only", () => {
  assert.match(customerService, /^import "server-only"/)
  assert.match(tokenService, /^import "server-only"/)
})
