import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { cashOverage, internalNet, receiptLines, receiptTotal } from "../lib/crm/receipt-lines.ts"
import { cashClose289 } from "../lib/crm/cash-payment.ts"
import { bookingBucket, isTodayCompleted } from "../lib/crm/stage.ts"
import { notesWithRoundTrip, receiptMetaFromNotes } from "../lib/crm/crm-cloud.ts"

/** §289 — Miguel 2026-12-21 10:56 EST: viaje cerrado seguía OPEN en
 *  UPCOMING; switch INCLUDE IN RECEIPT TOTAL por línea; exceso cash
 *  = KEEP AS TIP o GIVE CHANGE BACK. Ejemplo obligatorio $90/$107. */
const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8")
const TODAY = "2026-12-21"

test("§289 regreso Completed hoy: PAST, contador 1, nunca UPCOMING", () => {
  const shah = { status: "Completed", serviceDate: TODAY, paidAt: TODAY, leg: "return", roundTrip: true }
  assert.equal(bookingBucket(shah, TODAY), "past")
  assert.equal(isTodayCompleted(shah, TODAY), true)
  assert.equal(bookingBucket({ status: "Confirmed", serviceDate: TODAY }, TODAY), "upcoming")
  assert.equal(bookingBucket({ status: "Cancelled", serviceDate: TODAY }, TODAY), "past")
  const reservas = read("components/copiloto/crm/reservas.tsx")
  assert.match(reservas, /bookingBucket\(r, today\) === "upcoming"/)
  assert.match(reservas, /r\.status === "Completed" \|\| r\.status === "Cancelled" \? r\.status/)
})

test("§289 $90 recibido $107 KEEP AS TIP: Fare 90 Tip 17 Total/Paid 107", () => {
  const d = cashOverage(90, 107, "tip")
  assert.equal(d.tipFromOverage, 17); assert.equal(d.changeBack, 0); assert.equal(d.receiptTotalAfter, 107)
  const r = { fare: 90, tipAmount: 17, paid: true, paymentMethod: "Efectivo", cashTendered: 107, cashChange: 0, cashOverageChoice: "tip" }
  assert.equal(receiptTotal(r), 107)
  assert.deepEqual(receiptLines(r), [
    { label: "Fare", amount: 90 }, { label: "Tip", amount: 17 }, { label: "Amount received", amount: 107 },
  ])
  const c = cashClose289(90, 0, 107, "tip")
  assert.equal(c.canConfirm, true); assert.equal(c.tipFromOverage, 17); assert.equal(c.changeBack, 0)
})

test("§289 $90 recibido $107 GIVE CHANGE BACK: Total 90 Received 107 Change 17 Tip 0", () => {
  const r = { fare: 90, tipAmount: 0, paid: true, paymentMethod: "Efectivo", cashTendered: 107, cashChange: 17, cashOverageChoice: "change" }
  assert.equal(receiptTotal(r), 90)
  assert.deepEqual(receiptLines(r), [
    { label: "Fare", amount: 90 }, { label: "Amount received", amount: 107 }, { label: "Change back", amount: 17 },
  ])
  const c = cashClose289(90, 0, 107, "change")
  assert.equal(c.canConfirm, true); assert.equal(c.changeBack, 17); assert.equal(c.tipFromOverage, 0)
})

test("§289 sin decisión no cierra; exacto sin pregunta; menor = balance due", () => {
  assert.equal(cashClose289(90, 0, 107, "").needsChoice, true)
  assert.equal(cashClose289(90, 0, 107, "").canConfirm, false)
  assert.equal(cashClose289(90, 0, 90, "").canConfirm, true)
  assert.equal(cashClose289(90, 0, 90, "").overage, 0)
  const short = cashClose289(90, 0, 80, "")
  assert.equal(short.balanceDue, 10); assert.equal(short.canConfirm, false); assert.equal(short.tipFromOverage, 0)
})

test("§289 switch OFF: tolls/fee no suman ni salen; ON suma y sale", () => {
  const off = { fare: 90, tolls: 14.92, tollsIncludeInReceiptTotal: false, fees: [{ label: "Airport", amount: 5, includeInReceiptTotal: false }] }
  assert.equal(receiptTotal(off), 90)
  assert.deepEqual(receiptLines(off), [{ label: "Fare", amount: 90 }, { label: "Tolls included", amount: null }])
  const on = { fare: 90, tolls: 14.92, tollsIncludeInReceiptTotal: true, fees: [{ label: "Airport", amount: 5, includeInReceiptTotal: true }] }
  assert.equal(receiptTotal(on), 109.92)
  assert.deepEqual(receiptLines(on).map((l) => l.label), ["Fare", "Tolls", "Airport"])
  // Default histórico: fareAllIn OFF, estándar ON.
  assert.equal(receiptTotal({ fare: 90, tolls: 10, fareAllIn: true }), 90)
  assert.equal(receiptTotal({ fare: 90, tolls: 10 }), 100)
  // Waiting switch.
  assert.equal(receiptTotal({ fare: 90, waitIncludeInReceiptTotal: false }, 12), 90)
  assert.equal(receiptTotal({ fare: 90, waitIncludeInReceiptTotal: true }, 12), 102)
})

test("§289 switches y decisión persisten en el marcador de nube, Notes visible limpio", () => {
  const notes = notesWithRoundTrip({
    notes: "Toll Queens Midtown Tunnel $7.46", roundTrip: true, leg: "return",
    tollsIncludeInReceiptTotal: false, waitIncludeInReceiptTotal: true, cashOverageChoice: "tip",
    fees: [{ label: "Airport", amount: 5, includeInReceiptTotal: false }],
  })
  const meta = receiptMetaFromNotes(notes)
  assert.equal(meta.tollsIncludeInReceiptTotal, false)
  assert.equal(meta.waitIncludeInReceiptTotal, true)
  assert.equal(meta.cashOverageChoice, "tip")
  assert.equal(meta.fees?.[0].includeInReceiptTotal, false)
})

test("§289 UI: botones grandes y switch en formulario", () => {
  const sheets = read("components/copiloto/crm/sheets.tsx")
  assert.match(sheets, /KEEP AS TIP/); assert.match(sheets, /GIVE CHANGE BACK/)
  assert.match(sheets, /AMOUNT RECEIVED FROM CUSTOMER/)
  const reservas = read("components/copiloto/crm/reservas.tsx")
  assert.match(reservas, /INCLUDE IN RECEIPT TOTAL/)
})

test("§289 caso Shah: $200, tip $17, tolls incluidos — cliente sin neto, Miguel neto exacto", () => {
  // Precio cobrado con tolls incluidos $183 + tip $17 = $200 recibidos.
  const r = { fare: 183, tolls: 14.92, tollsIncludeInReceiptTotal: false, tipAmount: 17,
    paid: true, paymentMethod: "Efectivo", cashTendered: 200, cashChange: 0, cashOverageChoice: "tip" }
  assert.equal(receiptTotal(r), 200)
  assert.deepEqual(receiptLines(r), [
    { label: "Fare", amount: 183 }, { label: "Tolls included", amount: null },
    { label: "Tip", amount: 17 }, { label: "Amount received", amount: 200 },
  ])
  const net = internalNet(r)
  assert.equal(net.tollsRecorded, 14.92)
  assert.equal(net.tollsIncludedInPrice, true)
  assert.equal(net.tip, 17); assert.equal(net.received, 200)
  assert.equal(net.netAfterTolls, 185.08) // 200 − 14.92, al centavo
})
