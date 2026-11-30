import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const snapshot = readFileSync(new URL("../components/copiloto/crm/trip-receipt.ts", import.meta.url), "utf8")
const preview = readFileSync(new URL("../components/copiloto/crm/trip-receipt-print.tsx", import.meta.url), "utf8")
const reservationDetail = readFileSync(new URL("../components/copiloto/crm/reservas.tsx", import.meta.url), "utf8")
const charges = readFileSync(new URL("../components/copiloto/crm/sheets.tsx", import.meta.url), "utf8")
const cloud = readFileSync(new URL("../lib/crm/crm-cloud.ts", import.meta.url), "utf8")
const types = readFileSync(new URL("../components/copiloto/crm/types.ts", import.meta.url), "utf8")

test("TEST_ONLY is never rendered as payment evidence or a paid receipt", () => {
  assert.match(snapshot, /const testOnly = reservation\.paymentMethod === "TEST_ONLY" \|\| reservation\.receiptChoice === "TEST_ONLY"/)
  assert.match(snapshot, /paid: reservation\.paid === true && !testOnly/)
  assert.match(snapshot, /paymentMethod: testOnly \? "" : reservation\.paymentMethod/)
  assert.match(preview, /TEST RECORD — NOT A PAYMENT RECEIPT/)
  assert.match(preview, /snapshot\.paid \? "PAID" : "UNPAID — BALANCE DUE"/)
  assert.match(snapshot, /passengerPhone: reservation\.passengerPhone/)
  assert.match(preview, /snapshot\.passengerPhone &&/)
})

test("completed Reservation Detail opens a reviewable preview before printing", () => {
  assert.match(reservationDetail, /<TripReceiptPrint reservation=\{r\} vehicle=\{ctx\.vehicle\} passengerName=\{resTitle\(ctx, r\)\}/)
  assert.match(preview, /onClick=\{createPreview\}/)
  assert.match(preview, /role="dialog" aria-modal="true"/)
  assert.match(preview, /trip-receipt-print-document/)
  assert.match(snapshot, /terminal: reservation\.terminal/)
  assert.match(snapshot, /gate: reservation\.gate/)
  assert.match(preview, /snapshot\.fareAllIn \? "Tolls \(included\)" : "Tolls"/)
  assert.match(preview, /PRINT SAVED RECEIPT/)
  assert.match(preview, /window\.print\(\)/)
  assert.match(preview, /SAVED RECEIPTS|Saved receipt history/)
})

test("receipt print surface logs print intent but does not trigger payment or communications", () => {
  assert.doesNotMatch(preview, /fetch\s*\(|\/api\/|Square|sendSms|sendEmail|payments\/create/i)
  assert.match(preview, /@page \{ size:80mm auto; margin:4mm; \}/)
})


test("approved Trip Detail layout replaces the legacy reservation detail content", () => {
  assert.match(reservationDetail, /trip-detail-approved-header/)
  assert.match(reservationDetail, /TRACK FLIGHT LIVE/)
  assert.match(reservationDetail, /NavLogos/)
  assert.match(reservationDetail, /FULL ROUTE/)
  assert.match(reservationDetail, /FARE & PAYMENT/)
  assert.match(reservationDetail, /Add Photo/)
  assert.match(reservationDetail, /Add Note/)
  assert.match(reservationDetail, /Delete this reservation\?/)
  assert.match(reservationDetail, /CREATE \/ VIEW TRIP RECEIPT|TripReceiptPrint/)
})

test("receipt action remains visible for requested, confirmed, and completed trips", () => {
  assert.doesNotMatch(preview, /reservation\.status !== "Completed"\) return null/)
  assert.match(preview, /CREATE \/ VIEW RECEIPT/)
})

test("tip is persisted, included once in total, and printed separately", () => {
  assert.match(types, /tipAmount\?: number/)
  assert.match(cloud, /tip_amount: typeof r\.tipAmount === "number" \? r\.tipAmount : null/)
  assert.match(cloud, /tipAmount: typeof r\.tip_amount === "number" \? r\.tip_amount : 0/)
  assert.match(charges, /const tip = Math\.max\(0, Number\(r\.tipAmount\) \|\| 0\)/)
  assert.match(charges, /Number\(r\.fare\) \|\| 0\) \+ tip/)
  assert.match(preview, /snapshot\.tip > 0 && <div className="tr-row"><span>Tip/)
  assert.match(reservationDetail, /Tip \(\$\)/)
})

test("receipt identity is selected by Copiloto business area", () => {
  assert.match(preview, /transport: \{/)
  assert.match(preview, /name: "Island City Transit"/)
  assert.match(preview, /taxes: \{/)
  assert.match(preview, /name: "Brakha Group Tax Services"/)
  assert.match(preview, /const identity = BUSINESS\[businessArea\]/)
  assert.match(reservationDetail, /businessArea="transport"/)
})

test("screen remains dark while print output is text-only black on white", () => {
  assert.match(preview, /background:#08182b/)
  assert.match(preview, /background:#fff; color:#000; font:11px/)
  assert.match(preview, /body \* \{ visibility:hidden !important; \}/)
  assert.match(preview, /trip-receipt-print-document,\.trip-receipt-print-document \* \{ visibility:visible/)
  assert.match(preview, /\.trip-receipt-print-document,\.trip-receipt-print-document \* \{ color:#000 !important; background:#fff !important/)
  assert.match(preview, /PRINT RECEIPT/)
  assert.match(preview, /OPEN EMAIL DRAFT/)
  assert.match(preview, />DONE</)\n  assert.match(preview, /IMMUTABLE SNAPSHOT/)\n  assert.match(preview, /Reprint uses this saved snapshot/)
})

test("Trip Detail includes passenger identity, top route, vehicle, and safe quick-message queue", () => {
  assert.match(reservationDetail, /aria-hidden="true"/)
  assert.match(reservationDetail, /IN PROGRESS/)
  assert.match(reservationDetail, /FULL ROUTE/)
  assert.match(reservationDetail, /ctx\.vehicle\.plate/)
  assert.match(reservationDetail, /NAVIGATE TO PICKUP|NavLogos/)
  assert.match(reservationDetail, /NAVIGATE TO DESTINATION|NavLogos/)
  assert.match(reservationDetail, /I'VE ARRIVED — PREPARE MESSAGE/)
  assert.match(reservationDetail, /ctx\.queueOutgoing/)
  assert.match(reservationDetail, /Arrival message queued for approval; it has not been sent/)
})
