import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const statusRoute = readFileSync(new URL("../app/api/square/status/route.ts", import.meta.url), "utf8")
const panel = readFileSync(new URL("../components/copiloto/crm/square-panel.tsx", import.meta.url), "utf8")
const settings = readFileSync(new URL("../components/copiloto/crm/ajustes.tsx", import.meta.url), "utf8")
const clients = readFileSync(new URL("../components/copiloto/crm/clientes.tsx", import.meta.url), "utf8")
const cardCheckout = readFileSync(new URL("../components/copiloto/crm/square-card-checkout.tsx", import.meta.url), "utf8")
const paySheet = readFileSync(new URL("../components/copiloto/crm/sheets.tsx", import.meta.url), "utf8")
const sheets = readFileSync(new URL("../components/copiloto/crm/sheets.tsx", import.meta.url), "utf8")

test("Square status endpoint requires authenticated CRM claims and returns no credentials", () => {
  assert.match(statusRoute, /supabase\.auth\.getClaims\(\)/)
  assert.match(statusRoute, /crmSupabaseAdmin\(\)/)
  assert.match(statusRoute, /select\("merchant_id,environment,connection_status,scopes,access_token_expires_at,refresh_token_expires_at,connected_at"\)/)
  assert.doesNotMatch(statusRoute, /encrypted_tokens|encryption_iv|encryption_tag|access_token"/)
  assert.match(statusRoute, /paymentsReady: Boolean\(process\.env\.SQUARE_SANDBOX_LOCATION_ID\)/)
  assert.match(statusRoute, /applicationId: process\.env\.SQUARE_SANDBOX_APPLICATION_ID/)
  assert.match(statusRoute, /Cache-Control/)
  assert.match(panel, /paymentsReady/)
  assert.match(panel, /payment location ID is missing/ )
})

test("Square settings panel shows setup status and only redirects to the Sandbox connect route", () => {
  assert.match(panel, /\/api\/square\/status/)
  assert.match(panel, /window\.location\.assign\("\/api\/square\/connect"\)/)
  assert.match(panel, /Square Sandbox is not configured on the server yet/)
  assert.doesNotMatch(panel, /access_token|refresh_token|encrypted_tokens/)
})

test("Square connection panel is integrated into CRM settings behind CRM sign-in", () => {
  assert.match(settings, /SquareConnectionPanel signedIn=\{ctx\.signedIn\}/)
  assert.match(settings, /from "\.\/square-panel"/)
})

test("Client detail sends only the client UUID to the server-side Square sync endpoint", () => {
  assert.match(clients, /fetch\("\/api\/square\/customers\/sync"/)
  assert.match(clients, /JSON\.stringify\(\{ clientId: c\.id \}\)/)
  assert.match(clients, /disabled=\{squareSyncing\}/)
})

test("Cash collection records in Square Sandbox before marking the reservation paid", () => {
  assert.match(sheets, /fetch\("\/api\/square\/payments\/cash"/)
  assert.match(sheets, /amountMinor: Math\.round\(total \* 100\)/)
  assert.match(sheets, /idempotencyKey: key/)
  assert.match(sheets, /markPaid\(\{/)
  assert.match(sheets, /Square Sandbox/)
  assert.match(sheets, /CONFIRM CASH IN CLARIS ONLY/)
  assert.match(sheets, /provider_unknown|status === 202/)
})

test("Card checkout uses the Square Sandbox Web Payments SDK, tokenization and buyer verification", () => {
  assert.match(cardCheckout, /https:\/\/sandbox\.web\.squarecdn\.com\/v1\/square\.js/)
  assert.match(cardCheckout, /card\.tokenize\(\)/)
  assert.match(cardCheckout, /verifyBuyer\(/)
  assert.match(cardCheckout, /sourceId: tokenized\.token/)
  assert.match(cardCheckout, /verificationToken/)
  assert.doesNotMatch(cardCheckout, /cardNumber|cvv|pan|expiryMonth|expiryYear/i)
})

test("PaySheet no longer simulates Square approval and persists one idempotency key per reservation attempt", () => {
  assert.match(paySheet, /<SquareCardCheckout/)
  assert.match(paySheet, /squareAttempt/)
  assert.match(paySheet, /crypto\.randomUUID\(\)/)
  assert.match(paySheet, /ctx\.refreshCloud\(\)/)
  assert.doesNotMatch(paySheet, /SQ-SIM-|Simulate approved payment in Square/)
  assert.match(cardCheckout, /paymentUnconfirmed/)
  assert.match(cardCheckout, /Do not retry/)
})
