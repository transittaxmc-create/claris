import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const preview = readFileSync(new URL("../components/copiloto/crm/trip-receipt-print.tsx", import.meta.url), "utf8")
const reservationDetail = readFileSync(new URL("../components/copiloto/crm/reservas.tsx", import.meta.url), "utf8")
const route = readFileSync(new URL("../app/api/crm/receipts/route.ts", import.meta.url), "utf8")
const snapshot = readFileSync(new URL("../lib/crm/trip-receipt-snapshot.ts", import.meta.url), "utf8")
const migration = readFileSync(new URL("../supabase/proposals/20261130_independent_trip_receipts.sql", import.meta.url), "utf8")

test("Trip Detail exposes receipt management for the reservation", () => {
  assert.match(reservationDetail, /TripReceiptPrint/)
  assert.match(preview, /CREATE \/ VIEW RECEIPT/)
  assert.match(preview, /role="dialog" aria-modal="true"/)
})

test("receipt creation is persisted through the authenticated API and refreshes history", () => {
  assert.match(preview, /fetch\("\/api\/crm\/receipts"/)
  assert.match(preview, /method: "POST"/)
  assert.match(preview, /reservationId: reservation\.id, businessArea/)
  assert.match(preview, /setReceipt\(result\.receipt\)/)
  assert.match(preview, /await refreshHistory\(\)/)
  assert.match(preview, /fetch\("\/api\/crm\/receipts\?reservationId="/)
  assert.match(preview, /cache: "no-store"/)
})

test("saved receipt history opens the selected immutable snapshot", () => {
  assert.match(preview, /SAVED RECEIPTS/)
  assert.match(preview, /history\.map\(\(item\)/)
  assert.match(preview, /onClick=\{\(\) => openSavedReceipt\(item\)\}/)
  assert.match(preview, /setReceipt\(item\)/)
  assert.match(preview, /SAVED RECEIPT · IMMUTABLE SNAPSHOT/)
})

test("print action records a request before opening the browser print dialog", () => {
  assert.match(preview, /action: "print_requested", receiptId: receipt\.id/)
  assert.match(preview, /window\.print\(\)/)
  assert.match(route, /physicalPrintConfirmed: false/)
  assert.match(preview, /Physical printing is not confirmed/)
  assert.match(migration, /channel in \('browser_print'\)/)
})

test("email action is explicitly a draft and does not claim delivery", () => {
  assert.match(preview, /OPEN EMAIL DRAFT/)
  assert.match(preview, /window\.location\.href = "mailto:"/)
  assert.match(preview, /Email opens a draft and is not sent/)
  assert.doesNotMatch(preview, /sendSms|sendEmail|\/api\/.*email/i)
})

test("receipt snapshot includes tip once, handles all-in fare and hashes canonical content", () => {
  assert.match(snapshot, /const tip = money\(row\.tip_amount\)/)
  assert.match(snapshot, /fare \+ tolls \+ waiting\) \+ tip/)
  assert.match(snapshot, /row\.fare_all_in === true \? fare/)
  assert.match(snapshot, /Object\.freeze\(/)
  assert.match(snapshot, /createHash\("sha256"\)/)
})

test("test-only receipts cannot be represented as paid receipts", () => {
  assert.match(snapshot, /row\.payment_method === "TEST_ONLY" \|\| row\.receipt_choice === "TEST_ONLY"/)
  assert.match(snapshot, /paid: row\.paid === true && !testOnly/)
  assert.match(preview, /TEST RECORD — NOT A PAYMENT RECEIPT/)
})

test("receipt business identity and thermal print are business-specific and black on white", () => {
  assert.match(preview, /name: "Island City Transit"/)
  assert.match(preview, /name: "Brakha Group Tax Services"/)
  assert.match(preview, /const identity = BUSINESS\[businessArea\]/)
  assert.match(preview, /@page \{ size:80mm auto; margin:4mm; \}/)
  assert.match(preview, /background:#fff; color:#000/)
  assert.match(preview, /DONE/)
})
