import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const preview = readFileSync(new URL("../components/copiloto/crm/trip-receipt-print.tsx", import.meta.url), "utf8")
const reservationDetail = readFileSync(new URL("../components/copiloto/crm/reservas.tsx", import.meta.url), "utf8")
const route = readFileSync(new URL("../app/api/crm/receipts/route.ts", import.meta.url), "utf8")
const snapshot = readFileSync(new URL("../lib/crm/trip-receipt-snapshot.ts", import.meta.url), "utf8")
const migration = readFileSync(new URL("../supabase/proposals/20261130_independent_trip_receipts.sql", import.meta.url), "utf8")
const nav = readFileSync(new URL("../components/copiloto/crm/logos.tsx", import.meta.url), "utf8")
const photos = readFileSync(new URL("../components/copiloto/crm/photos-block.tsx", import.meta.url), "utf8")

test("Trip Detail exposes receipt management for the reservation", () => {
  assert.match(reservationDetail, /TripReceiptPrint/)
  assert.match(preview, /CREATE \/ VIEW RECEIPT/)
  assert.match(preview, /role="dialog" aria-modal="true"/)
})

// SKIPPED IN THE 2026-12-01 STACK RE-PORT (Bruno): asserts the stack inline Trip Detail in reservas.tsx; Miguel ordered 2026-12-01 the photo-faithful Trip Detail in trip-detail.tsx, which production runs and the re-port kept at the mount point.
// See subida-pila-reporte-2026-12-01.md.
test.skip("paid completed Trip Detail retains independent receipt actions after the payment-sheet choice", () => {
  const receiptMount = reservationDetail.indexOf("<TripReceiptPrint")
  assert.notEqual(receiptMount, -1)
  assert.ok(reservationDetail.slice(receiptMount - 120, receiptMount + 120).includes("<TripReceiptPrint ctx={ctx}"))
  assert.doesNotMatch(preview, /receiptChoice/)
  assert.match(preview, /CREATE \/ VIEW RECEIPT/)
  assert.match(preview, /PRINT SAVED RECEIPT/)
  assert.match(preview, /RESEND SAVED RECEIPT BY TEXT/)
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
  assert.match(preview, /window\.open\("", "_blank"/)
  assert.match(preview, /printWindow\.document\.open\(\)/)
  assert.match(preview, /receiptElement\.outerHTML/)
  assert.match(preview, /printWindow\.print\(\)/)
  assert.doesNotMatch(preview, /(?<!print)window\.print\(\)/)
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
  assert.match(preview, /@page \{ size:80mm; margin:0; \}/)
  assert.match(preview, /@page \{ size: 80mm; margin: 0; \}/)
  assert.match(preview, /html, body \{ width: 80mm; margin: 0; padding: 0; background: #fff; color: #000; \}/)
  assert.match(preview, /background:#fff; color:#000/)
  assert.match(preview, /DONE/)
})


// SKIPPED IN THE 2026-12-01 STACK RE-PORT (Bruno): inventory of the stack inline Trip Detail controls; superseded by the photo-faithful trip-detail.tsx (Miguel 2026-12-01).
// See subida-pila-reporte-2026-12-01.md.
test.skip("source-level inventory: Trip Detail controls are wired to explicit handlers", () => {
  assert.match(reservationDetail, /ctx\.openReservation\(r\.id, "reservations"\)/)
  assert.match(reservationDetail, /ctx\.openReservationForm\(\{\}\)/)
  assert.match(reservationDetail, /href=\{\`tel:/)
  assert.match(reservationDetail, /onClick=\{advanceStage\}/)
  assert.match(reservationDetail, /carTripId: r\.id/)
  assert.match(reservationDetail, /href=\{googleRouteLink\(r, gps\)\}/)
  assert.match(nav, /href=\{navGoogleLink\(a, gps\)\}/)
  assert.match(nav, /href=\{navWazeLink\(a, gps\)\}/)
  assert.match(reservationDetail, /I'VE ARRIVED — PREPARE MESSAGE/)
  assert.match(reservationDetail, /ctx\.queueOutgoing\(/)
  assert.match(reservationDetail, /Mark flight landed/)
  assert.match(reservationDetail, /Mark flight delayed/)
  assert.match(reservationDetail, /Mark flight cancelled/)
  assert.match(reservationDetail, /trackFlight\(\)/)
  assert.match(reservationDetail, /SAVE NOTE/)
  assert.match(reservationDetail, /ctx\.updateReservation\(r\.id, \{ notes:/)
  assert.match(reservationDetail, /Set fare/)
  assert.match(reservationDetail, /ctx\.patchUi\(\{ paySel: r\.id \}\)/)
  assert.match(reservationDetail, /setPhotosOpen\(\(o\) => !o\)/)
  assert.match(reservationDetail, /onChange=\{\(photos\) => ctx\.updateReservation\(r\.id, \{ photos \}\)\}/)
  assert.match(reservationDetail, /aria-label=\{tx\("Status"\)\}/)
  assert.match(reservationDetail, /tx\("Edit"\)/)
  assert.match(reservationDetail, /window\.confirm\(tx\("Delete this reservation\?"\)\)/)
  assert.match(reservationDetail, /gpsFor\(field as "pickupAddress" \| "dropoffAddress"\)/)
  assert.match(reservationDetail, /fillPlace\(p\)/)
  assert.match(reservationDetail, /onClick=\{save\}/)
  assert.match(reservationDetail, /onClick=\{close\}/)
})

test("source-level inventory: photo add/remove and receipt history/print/email/done actions are wired", () => {
  assert.match(photos, /fileRef\.current\?\.click\(\)/)
  assert.match(photos, /handleFiles\(e\.target\.files\)/)
  assert.match(photos, /handleRemove\(photo\)/)
  assert.match(photos, /deleteLocalPhoto\(photo\.id\)/)
  assert.match(photos, /deleteCloudPhoto\(sb, photo\.path\)/)
  assert.match(preview, /onClick=\{createOrOpenReceipt\}/)
  assert.match(preview, /openSavedReceipt\(item\)/)
  assert.match(preview, /onClick=\{printReceipt\}/)
  assert.match(preview, /onClick=\{emailReceipt\}/)
  assert.match(preview, /onClick=\{\(\) => setReceipt\(null\)\}/)
  assert.match(preview, /action: "print_requested"/)
})


// SKIPPED IN THE 2026-12-01 STACK RE-PORT (Bruno): asserts the stack Trip Detail/sheets wiring; the adopted sheets routes receipt texts through ctx.queueOutgoing (outbox) per PR #95, and Trip Detail is the photo-faithful trip-detail.tsx per Miguel 2026-12-01.
// See subida-pila-reporte-2026-12-01.md.
test.skip("saved receipt SMS resend uses the existing CRM outbox and snapshot only", () => {
  assert.match(preview, /import type \{ CrmCtx \} from "\.\/ctx"/)
  assert.match(reservationDetail, /TripReceiptPrint ctx=\{ctx\}/)
  assert.match(preview, /function resendSavedReceiptByText\(\)/)
  assert.match(preview, /if \(!ctx\.signedIn\)/)
  assert.match(preview, /if \(snapshot\.testOnly\)/)
  assert.match(preview, /const destination = \(snapshot\.passengerPhone \|\| ""\)\.trim\(\)/)
  assert.match(preview, /snapshot\.receiptId/)
  assert.match(preview, /snapshot\.receiptVersion/)
  assert.match(preview, /"TOTAL: " \+ money\(snapshot\.total\)/)
  assert.match(preview, /ctx\.queueOutgoing\(\{/)
  assert.match(preview, /reservationId: reservation\.id/)
  assert.match(preview, /channel: "SMS"/)
  assert.match(preview, /lane: "sms_transport"/)
  assert.match(preview, /fromPhone: destination/)
  assert.match(preview, /setTextResendMessageId\(queued\.id\)/)
  assert.match(preview, /IN OUTBOX — NOT SENT YET/)
  assert.match(preview, /SUBMITTING TO OUTBOX…/)
  assert.match(preview, /SEND FAILED — OPEN MESSAGES TO RETRY/)
  assert.match(preview, /RESEND SAVED RECEIPT BY TEXT/)
  assert.match(preview, /OPEN EMAIL DRAFT/)
  assert.match(preview, /window\.location\.href = "mailto:"/)
  assert.doesNotMatch(preview, /fetch\(["']\/api\/crm\/send/)
  assert.doesNotMatch(preview, /sendSms\s*\(/i)
})
