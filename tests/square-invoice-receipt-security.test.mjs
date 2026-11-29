import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const invoices = readFileSync(new URL("../app/api/square/invoices/route.ts", import.meta.url), "utf8")
const receipt = readFileSync(new URL("../app/api/square/payments/receipt/route.ts", import.meta.url), "utf8")
const oauth = readFileSync(new URL("../lib/square/oauth.ts", import.meta.url), "utf8")
const invoicePanel = readFileSync(new URL("../components/copiloto/crm/square-invoices.tsx", import.meta.url), "utf8")
const charges = readFileSync(new URL("../components/copiloto/crm/cobros.tsx", import.meta.url), "utf8")
const receiptButton = readFileSync(new URL("../components/copiloto/crm/square-receipt.tsx", import.meta.url), "utf8")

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

test("Invoice UI is read-only and does not publish or send invoices", () => {
  assert.doesNotMatch(invoicePanel, /publish|sendInvoice|sendEmail|sendSms|delivery_method/)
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
