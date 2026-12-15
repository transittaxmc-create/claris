import assert from "node:assert/strict"
import test from "node:test"
import { incomeCloseBreakdown } from "../components/copiloto/reconciliation.ts"
import { grossOf, netOf, type Trip } from "../components/copiloto/types.ts"
import { incomeTripAmounts, type PlatformIncomeDraft } from "../components/copiloto/platform-income.ts"

/** §277 (Miguel, 2026-12-15 12:44 EST): «La foto no suma y los tolls
 * wrong no discount». El toll que Miguel pagó se DESCUENTA, no se suma
 * como ingreso. Solo suma el toll que el documento imprime como
 * reembolso; en Uber/Lyft ya viene dentro de lo que pagan. */

function trip(p: Partial<Trip>): Trip {
  return { id: "x", platform: "Aventus Ride", isVoucher: true, earnings: 0, extraCash: 0, tips: 0, toll: 0, platformFee: 0, pickup: "", dropoff: "", time: "10:00", ref: "", status: "pending", ...p } as Trip
}

test("§277 foto de Miguel: Aventus $190 − toll $7.46 = $182.54; otro $58 − $7.46 = $50.54; día Fare $248 − Tolls $14.92 = Net $233.08", () => {
  const a = trip({ earnings: 190, toll: 7.46 })
  const b = trip({ platform: "Classic Ryde", earnings: 58, toll: 7.46 })
  assert.equal(netOf(a), 182.54)
  assert.equal(netOf(b), 50.54)
  const day = incomeCloseBreakdown([a, b])
  assert.equal(day.base, 248)
  assert.equal(day.tollsPaid, 14.92)
  assert.equal(day.tollsReimbursed, 0)
  assert.equal(day.net, 233.08)
  assert.equal(Math.round((day.base + day.tollsReimbursed - day.tollsPaid + day.tips - day.fees) * 100) / 100, day.net)
})

test("§277 toll impreso como reembolso en el voucher: Charges $59 + reembolso $7.46 − toll pagado $7.46 − fee $2.95 = $56.05", () => {
  const t = trip({ platform: "Classic Ryde", earnings: 59, toll: 7.46, tollReimbursed: 7.46, platformFee: 2.95 })
  assert.equal(netOf(t), 56.05)
  const b = incomeCloseBreakdown([t])
  assert.equal(b.base, 59)
  assert.equal(b.tollsReimbursed, 7.46)
  assert.equal(b.tollsPaid, 7.46)
  assert.equal(b.net, 56.05)
})

test("§277 Uber/Lyft sin cambio: el toll ya viene dentro del pago, ni suma ni resta dos veces", () => {
  const t = trip({ platform: "Uber", isVoucher: false, earnings: 59.67, toll: 7.46 })
  assert.equal(grossOf(t), 59.67)
  const b = incomeCloseBreakdown([t])
  assert.equal(b.base, 52.21)
  assert.equal(b.net, 59.67)
})

test("§277 scanner: toll detectado (no impreso) nace pagado por Miguel; toll impreso nace reembolsado", () => {
  const base = { schemaVersion: 1, platform: "aventus_ride", platformIdentified: true, documentType: "voucher", unrecognizedFields: [], uncertainFields: [] } as unknown as PlatformIncomeDraft
  const detected = incomeTripAmounts({ ...base, lineItems: [
    { id: "c", label: "Charges", kind: "base_fare", amount: 190 },
    { id: "t", label: "Queens Midtown Tunnel", kind: "toll", amount: 7.46, note: "Detected from route — Queens Midtown Tunnel ($7.46 E-ZPass estimate)." },
  ] }, 182.54)
  assert.deepEqual(detected, { earnings: 190, tips: 0, toll: 7.46, tollReimbursed: 0, platformFee: 0 })
  const printed = incomeTripAmounts({ ...base, platform: "classic_ryde", lineItems: [
    { id: "c", label: "Charges", kind: "base_fare", amount: 59 },
    { id: "t", label: "Tolls & Parking", kind: "toll", amount: 7.46 },
    { id: "f", label: "Owed to Base", kind: "fee", amount: -2.95 },
  ] }, 63.51)
  assert.deepEqual(printed, { earnings: 59, tips: 0, toll: 7.46, tollReimbursed: 7.46, platformFee: 2.95 })
})
