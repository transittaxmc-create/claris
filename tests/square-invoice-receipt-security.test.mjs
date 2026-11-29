import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const invoices = readFileSync(new URL("../app/api/square/invoices/route.ts", import.meta.url), "utf8")
const receipt = readFileSync(new URL("../app/api/square/payments/receipt/route.ts", import.meta.url), "utf8")
const oauth = readFileSync(new URL("../lib/square/oauth.ts", import.meta.url), "utf8")
const invoicePanel = readFileSync(new URL("../components/copiloto/crm/square-invoices.tsx", import.meta.url), "utf8")
const charges = readFileSync(new URL("../components/copiloto/crm/cobros.tsx", import.meta.url), "utf8")
const receiptButton = readFileSync(new URL("../components/copiloto/crm/square-receipt.tsx", import.meta.url), "utf8")
const invoiceDraft = readFileSync(new URL("../app/api/square/invoices/draft/route.ts", import.meta.url), "utf8")
const invoiceDraftMigration = readFileSync(new URL("../supabase/migrations/20261129080000_claris_square_invoice_drafts.sql", import.meta.url), "utf8")
const billingClaimMigration = readFileSync(new URL("../supabase/migrations/20261129090000_claris_square_reservation_billing_claims.sql", import.meta.url), "utf8")
const paymentCreateRoute = readFileSync(new URL("../app/api/square/payments/create/route.ts", import.meta.url), "utf8")
const paymentCashRoute = readFileSync(new URL("../app/api/square/payments/cash/route.ts", import.meta.url), "utf8")

test("Invoice listing is authenticated, Sandbox-only, owner-bound and requires INVOICES_READ", () => {
  assert.match(invoices, /supabase\.auth\.getClaims\(\)/)
  assert.match(invoices, /\.eq\("user_id", userId\)/)
  assert.match(invoices, /\.eq\("environment", "sandbox"\)/)
  assert.match(invoices, /connection\.scopes\.includes\("INVOICES_READ"\)/)
  assert.match(invoices, /https:\/\/connect\.squareupsandbox\.com\/v2/)
  assert.match(invoices, /location_id: locationId/)
  assert.match(invoices, /SQUARE_API_VERSION/)
  assert.match(oauth, /"INVOICES_READ"/)
})

test("Invoice listing paginates and returns only allowlisted invoice fields", () => {
  assert.match(invoices, /cursor\.length > 1000/)
  assert.match(invoices, /limit: "50"/)
  assert.match(invoices, /nextCursor: payload\.cursor/)
  assert.match(invoices, /invoice\.primary_recipient\?\.customer_id/)
  assert.match(invoices, /publicUrl: safeSquareInvoiceUrl\(invoice\.public_url\)/)
  assert.match(invoices, /function safeSquareInvoiceUrl/)
  assert.match(invoices, /url\.protocol !== "https:"/)
  assert.match(invoices, /squareup\.com/)
  assert.doesNotMatch(invoices, /console\.(log|error)|payload\.invoices\s*,/)
})

test("Receipt lookup proves ledger ownership and completion before Square GetPayment", () => {
  assert.match(receipt, /supabase\.auth\.getClaims\(\)/)
  assert.match(receipt, /\.eq\("user_id", userId\)/)
  assert.match(receipt, /ledger\.status !== "completed"/)
  assert.match(receipt, /squarePaymentMatchesLedger\(payment, ledger, locationId\)/)
  assert.match(receipt, /payment\.reference_id !== ledger\.id/)
  assert.match(receipt, /\/payments\/"\s*\+\s*encodeURIComponent\(paymentId\)/)
})

test("Receipt retrieval never sends email/SMS/print and stores only a safe receipt snapshot", () => {
  assert.match(receipt, /delivery: "not_sent"/)
  assert.match(receipt, /receipt_status: receiptUrl \? "available" : "not_available"/)
  assert.match(receipt, /receipt_url: receiptUrl/)
  assert.doesNotMatch(receipt, /sendEmail|sendSms|printReceipt|delivery_method:\s*"EMAIL"/)
  assert.doesNotMatch(receipt, /response\.text\(\)|console\.(log|error)/)
})

test("Square invoice list is displayed in the Claris Charges workspace with pagination", () => {
  assert.match(invoicePanel, /fetch\("\/api\/square\/invoices"/)
  assert.match(invoicePanel, /nextCursor/)
  assert.match(invoicePanel, /Load more invoices/)
  assert.match(invoicePanel, /target="_blank"/)
  assert.match(invoicePanel, /Open Square invoice page/)
  assert.match(charges, /<SquareInvoicesPanel signedIn=\{ctx\.signedIn\}/)
})

test("Invoice UI creates drafts but exposes no publish or delivery action", () => {
  assert.doesNotMatch(invoicePanel, /PublishInvoice|publishInvoice|sendInvoice|sendEmail|sendSms|delivery_method/)
  assert.match(invoicePanel, /Create draft/)
  assert.match(invoicePanel, /Refresh/)
  assert.match(invoicePanel, /No Square Sandbox invoices were found/)
})

test("Receipt URLs are restricted to HTTPS Square receipt domains", () => {
  assert.match(receipt, /function safeSquareReceiptUrl/)
  assert.match(receipt, /url\.protocol !== "https:"/)
  assert.match(receipt, /squareup\.com/)
  assert.match(receipt, /square\.site/)
})

test("Square receipt button is available from payment history without sending or printing", () => {
  assert.match(receiptButton, /\/api\/square\/payments\/receipt\?paymentId=/)
  assert.match(receiptButton, /target="_blank"/)
  assert.match(charges, /<SquareReceiptButton paymentId=\{r\.payRef\}/)
  assert.doesNotMatch(receiptButton, /sendEmail|sendSms|printReceipt/)
})


test("Invoice draft creation is authenticated, same-origin, owner-scoped and accepts only a reservation ID", () => {
  assert.match(invoiceDraft, /request\.headers\.get\("origin"\)/)
  assert.match(invoiceDraft, /supabase\.auth\.getClaims\(\)/)
  assert.match(invoiceDraft, /\.eq\("id", body\.reservationId\)/)
  assert.match(invoiceDraft, /\.eq\("user_id", userId\)/)
  assert.match(invoiceDraft, /\.select\("id,client_id,fare,tolls,fare_all_in,wait_minutes,pickup_kind,paid,status"\)/)
  assert.match(invoiceDraft, /\.select\("id,square_customer_id"\)/)
  assert.match(invoiceDraft, /unsupported_invoice_fields/)
  assert.doesNotMatch(invoiceDraft, /body\.(amount|customerId|squareCustomerId|orderId|invoiceId)/)
})

test("Draft invoice requires linked Square customer and only the minimal write scopes", () => {
  assert.match(invoiceDraft, /square_customer_not_linked/)
  assert.match(invoiceDraft, /scopes\.includes\("ORDERS_WRITE"\)/)
  assert.match(invoiceDraft, /scopes\.includes\("INVOICES_WRITE"\)/)
  assert.match(oauth, /"ORDERS_WRITE"/)
  assert.match(oauth, /"INVOICES_WRITE"/)
  assert.match(invoiceDraft, /https:\/\/connect\.squareupsandbox\.com\/v2/)
})

test("Draft invoice uses stable idempotency, verifies order amount and stores the Square draft ID", () => {
  assert.match(invoiceDraft, /order_idempotency_key/)
  assert.match(invoiceDraft, /invoice_idempotency_key/)
  assert.match(invoiceDraft, /idempotency_key: draft\.order_idempotency_key/)
  assert.match(invoiceDraft, /idempotency_key: draft\.invoice_idempotency_key/)
  assert.match(invoiceDraft, /orderPayload\.order\?\.total_money\?\.amount !== amountMinor/)
  assert.match(invoiceDraft, /orderPayload\.order\?\.location_id !== locationId/)
  assert.match(invoiceDraft, /orderPayload\.order\?\.customer_id !== client\.square_customer_id/)
  assert.match(invoiceDraft, /invoice\.status !== "DRAFT"/)
  assert.match(invoiceDraft, /invoice\.primary_recipient\?\.customer_id !== client\.square_customer_id/)
  assert.match(invoiceDraft, /square_provider_reconciliation_required/)
  assert.match(invoiceDraft, /square_invoice_id: invoice\.id/)
  assert.match(invoiceDraft, /status: "draft"/)
})

test("Draft invoice is unpublished and cannot trigger Square customer delivery", () => {
  assert.match(invoiceDraft, /delivery_method: "SHARE_MANUALLY"/)
  assert.match(invoiceDraft, /payment_requests: \[\{ request_type: "BALANCE" \}\]/)
  assert.match(invoiceDraft, /accepted_payment_methods: \{ card: true \}/)
  assert.doesNotMatch(invoiceDraft, /PublishInvoice|publishInvoice|\/publish|sendEmail|sendSms|delivery_method:\s*"EMAIL"/)
  assert.match(invoiceDraft, /invoice\.status !== "DRAFT"/)
})

test("Invoice draft persistence is tenant-isolated and separate from payment ledger", () => {
  assert.match(invoiceDraftMigration, /unique \(user_id, reservation_id\)/)
  assert.match(invoiceDraftMigration, /unique \(user_id, idempotency_key\)/)
  assert.match(invoiceDraftMigration, /enable row level security/)
  assert.match(invoiceDraftMigration, /grant all on table public\.crm_square_invoice_drafts to service_role/)
  assert.match(invoiceDraftMigration, /using \(\(select auth\.uid\(\)\) = user_id\)/)
  assert.match(invoiceDraftMigration, /unpublished Square Sandbox invoice drafts/)
})

test("Charges workspace exposes draft creation only for completed unpaid reservations", () => {
  assert.match(invoicePanel, /reservations\.filter\(\(r\) => r\.status === "Completed" && !r\.paid/)
  assert.match(invoicePanel, /\/api\/square\/invoices\/draft/)
  assert.match(invoicePanel, /reservationId: selectedReservationId/)
  assert.match(invoicePanel, /has not been published or sent/)
  assert.match(invoicePanel, /Reconnect Square Sandbox and approve Orders and Invoices write permissions/)
  assert.match(charges, /reservations=\{ctx\.reservations\} clients=\{ctx\.clients\}/)
})


test("A reservation can be claimed for payment or invoice, never both", () => {
  assert.match(billingClaimMigration, /crm_square_claim_reservation_billing_mode/)
  assert.match(billingClaimMigration, /for update/)
  assert.match(billingClaimMigration, /on conflict \(user_id, reservation_id\) do nothing/)
  assert.match(billingClaimMigration, /return 'conflict'/)
  assert.match(billingClaimMigration, /return 'claimed'/)
  assert.match(billingClaimMigration, /grant execute[\s\S]*to service_role/)
  assert.match(invoiceDraft, /p_billing_mode: "invoice"/)
  assert.match(invoiceDraft, /p_idempotency_key: "invoice:" \+ reservation\.id/)
  assert.match(paymentCreateRoute, /p_billing_mode: "payment"/)
  assert.match(paymentCreateRoute, /p_idempotency_key: "payment:" \+ reservation\.id/)
  assert.match(paymentCreateRoute, /priorPayment\.idempotency_key !== body\.idempotencyKey/)
  assert.match(paymentCreateRoute, /reservation_billing_mode_conflict/)
  assert.match(paymentCashRoute, /crm_square_claim_reservation_billing_mode/)
  assert.match(paymentCashRoute, /p_billing_mode: "payment"/)
  assert.match(paymentCashRoute, /p_idempotency_key: "payment:" \+ reservation\.id/)
  assert.match(paymentCashRoute, /reservation_has_square_invoice_draft/)
})


test("Draft invoice billing claim is made only after Sandbox connection, scopes, location and usable token preflight", () => {
  const connection = invoiceDraft.indexOf('.from("crm_square_connections")')
  const scopeCheck = invoiceDraft.indexOf('square_invoice_write_scopes_required')
  const location = invoiceDraft.indexOf('const locationId = process.env.SQUARE_SANDBOX_LOCATION_ID')
  const token = invoiceDraft.indexOf('const token = await getSquareSandboxAccessToken(userId)')
  const claim = invoiceDraft.indexOf('crm_square_claim_reservation_billing_mode')
  const orderCall = invoiceDraft.indexOf('squarePost(token.accessToken, "/orders"')
  assert.ok(connection >= 0 && scopeCheck > connection && location > scopeCheck && token > location && claim > token && orderCall > claim)
})
