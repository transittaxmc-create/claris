import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import { applyRouteTollAddition, scanTollMath, incomeTripAmounts, type PlatformIncomeDraft } from "../components/copiloto/platform-income.ts"
import { grossOf, netOf, type Trip } from "../components/copiloto/types.ts"
import { incomeCloseBreakdown } from "../components/copiloto/reconciliation.ts"
import { placeDetectedRouteTolls } from "../components/copiloto/toll-detect.ts"

/** §291 (Miguel, 2026-12-21 14:19 EST): AMOUNT = lo que ellos le van
 * a pagar, no el neto. Foto Classic Ryde: Charges $50.00 impreso,
 * toll detectado RFK Bridge $7.46 no impreso → due $57.46, toll
 * pagado $7.46, neto contable $50.00. Nunca $42.54. */

test("§291 foto: 50.00 + 7.46 = 57.46 due; neto secundario 50.00", () => {
  const lines = [
    { id: "c", label: "Charges", kind: "base_fare", amount: 50 },
    { id: "t", label: "Robert F. Kennedy Bridge (Triboro)", kind: "toll", amount: 7.46, note: "Detected from route — RFK. Not printed on the document; correct or remove before saving (§272)." },
  ]
  const m = scanTollMath(lines, "classic_ryde")
  assert.equal(m.amountDue, 57.46)
  assert.equal(m.addedToll, 7.46)
  assert.equal(m.tollPaid, 7.46)
  assert.equal(m.netEarning, 50)
  assert.equal(m.tollCase, "added")
  const added = applyRouteTollAddition(
    { platform: "classic_ryde", lineItems: [lines[0]] as never, grossAmount: 50, netAmount: 50, displayedTotal: 50 },
    { plazaName: "Robert F. Kennedy Bridge (Triboro)", amount: 7.46 },
  )
  assert.equal(added.amountDelta, 7.46)
  assert.equal(added.displayedTotal, 57.46)
  assert.equal(added.netAmount, 57.46)
})

test("§291 toll impreso incluido en total: se coloca, no se suma otra vez", () => {
  const lines = [
    { id: "c", label: "Charges", kind: "base_fare", amount: 42.54 },
    { id: "t", label: "Tolls & Parking", kind: "toll", amount: 7.46 },
  ]
  const m = scanTollMath(lines, "classic_ryde")
  assert.equal(m.amountDue, 50)
  assert.equal(m.printedToll, 7.46)
  assert.equal(m.netEarning, 42.54)
  assert.equal(m.tollCase, "included")
  // Detección de ruta no duplica toll impreso misma plaza.
  const placed = placeDetectedRouteTolls(lines as never, [{ plazaName: "Robert F. Kennedy Bridge (Triboro)", amount: 7.46, source: "route" } as never])
  assert.equal(placed.added.length, 0)
  assert.equal(placed.lineItems.length, 2)
})

test("§291 Earnings/receivable: due una vez, toll gasto una vez, neto 50", () => {
  const draft = { schemaVersion: 1, platform: "classic_ryde", platformIdentified: true, documentType: "voucher", unrecognizedFields: [], uncertainFields: [], lineItems: [
    { id: "c", label: "Charges", kind: "base_fare", amount: 50 },
    { id: "t", label: "Robert F. Kennedy Bridge (Triboro)", kind: "toll", amount: 7.46, note: "Detected from route — RFK." },
  ] } as unknown as PlatformIncomeDraft
  const a = incomeTripAmounts(draft, 57.46)
  assert.deepEqual(a, { earnings: 50, tips: 0, toll: 7.46, tollReimbursed: 7.46, platformFee: 0 })
  const trip = { id: "x", platform: "Classic Ryde", isVoucher: true, earnings: a.earnings, extraCash: 0, tips: a.tips, toll: a.toll, tollReimbursed: a.tollReimbursed, platformFee: 0, pickup: "", dropoff: "", time: "14:12", ref: "", status: "pending" } as Trip
  assert.equal(grossOf(trip), 57.46)
  assert.equal(netOf(trip), 57.46)
  const day = incomeCloseBreakdown([trip])
  assert.equal(day.base, 50)
  assert.equal(day.tolls, 7.46)
  assert.equal(day.tollsPaid, 7.46)
  assert.equal(day.net, 57.46)
  assert.equal(Math.round((day.net - day.tollsPaid) * 100) / 100, 50)
})

test("§291 Uber/Lyft: toll ya dentro del fare, due no se mueve", () => {
  const m = scanTollMath([
    { id: "f", label: "Fare", kind: "base_fare", amount: 59.67 },
    { id: "t", label: "Queens Midtown Tunnel", kind: "toll", amount: 7.46, note: "Detected from route — QMT." },
  ] as never, "uber")
  assert.equal(m.amountDue, 59.67)
  assert.equal(m.tollCase, "included")
})

test("§291 pantalla dice el caso y Amount es due, sin resta fantasma", () => {
  const scanner = readFileSync(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")
  assert.match(scanner, /Toll added — included in amount due/)
  assert.match(scanner, /Toll included in document total — not added again/)
  assert.match(scanner, /Amount due from platform\/company/)
  assert.match(scanner, /Net earning/)
  assert.doesNotMatch(scanner, /detected route tolls subtract/)
  assert.doesNotMatch(scanner, /2 \* paidToll/)
})
