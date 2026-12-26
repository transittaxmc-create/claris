import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
  isPassengerPaymentLabel,
  platformEarningsRecordNote,
  resolvePlatformEarnings,
} from "../lib/crm/platform-earnings.ts"
import { sanitizeReservationScanBooking } from "../lib/crm/reservation-scan-validation.ts"
import {
  completeIncomeTotals,
  ensureIncomeLineItems,
  incomeTripAmounts,
  platformEarningsFromDraft,
  type PlatformIncomeDraft,
} from "../components/copiloto/platform-income.ts"
import { grossOf, netOf, type Trip } from "../components/copiloto/types.ts"

// §300 LENTE — orden de Miguel 2026-12-26 09:54 EST, foto de cierre
// Mark/Lyft: Passenger payment $69.20 − Est. Lyft fee $12.23 − Est.
// insurance, taxes, gov't fees $10.48 + Tips $11.40 = Your earnings
// $57.89. Gross de Miguel = net + tips = 57.89, nunca 69.20 ni 80.60.

const lyftDraft = (): PlatformIncomeDraft => ({
  schemaVersion: 1,
  platform: "lyft",
  platformIdentified: true,
  documentType: "trip_receipt",
  date: "2026-12-26",
  pickupTime: "6:45 AM",
  dropoffTime: "7:27 AM",
  lineItems: [
    { id: "1", label: "Passenger payment", kind: "other", amount: 69.2 },
    { id: "2", label: "Est. Lyft fee", kind: "fee", amount: -12.23 },
    { id: "3", label: "Est. insurance, taxes, gov't fees", kind: "tax", amount: -10.48 },
    { id: "4", label: "Tips", kind: "tip", amount: 11.4 },
  ],
  passengerPayment: 69.2,
  yourEarnings: 57.89,
  grossAmount: 80.6,
  deductionsTotal: 22.71,
  netAmount: 57.89,
  displayedTotal: 57.89,
  unrecognizedFields: [],
  uncertainFields: [],
  sourceText:
    "Ride route Total trip: 57 min 59 sec & 32.75 mi Picked up passenger 6:45 AM Dropped off passenger 7:27 AM Earnings Scheduled Ride Passenger payment $69.20 Est. Lyft fee -$12.23 Est. insurance, taxes, gov't fees -$10.48 Tips $11.40 Your earnings $57.89",
})

test("§300 resolver: la foto Lyft cuadra, gross 57.89, net sin tip 46.49", () => {
  const r = resolvePlatformEarnings({
    passengerPayment: 69.2,
    deductions: [
      { label: "Est. Lyft fee", amount: 12.23 },
      { label: "Est. insurance, taxes, gov't fees", amount: 10.48 },
    ],
    tips: 11.4,
    yourEarnings: 57.89,
  })
  assert.equal(r.status, "balanced")
  assert.equal(r.gross, 57.89)
  assert.equal(r.netBeforeTip, 46.49)
  assert.equal(r.deductionsTotal, 22.71)
  assert.equal(r.difference, 0)
  assert.equal(r.requiresReview, false)
  const note = platformEarningsRecordNote(r, "Lyft")
  assert.match(note, /Passenger payment \$69\.20/)
  assert.match(note, /Est\. Lyft fee -\$12\.23/)
  assert.match(note, /Your earnings \$57\.89 \(gross\)/)
  assert.match(note, /never Miguel's gross, never subtracted twice/)
})

test("§300 sin Your earnings impreso se calcula y se marca calculado", () => {
  const r = resolvePlatformEarnings({
    passengerPayment: 69.2,
    deductions: [{ label: "Est. Lyft fee", amount: 12.23 }, { label: "Fees", amount: 10.48 }],
    tips: 11.4,
    yourEarnings: null,
  })
  assert.equal(r.status, "calculated")
  assert.equal(r.gross, 57.89)
})

test("§300 componente faltante = POR CONFIRMAR, nunca adivinado", () => {
  const r = resolvePlatformEarnings({
    passengerPayment: 69.2,
    deductions: [],
    tips: 11.4,
    yourEarnings: null,
  })
  assert.equal(r.status, "needs_review")
  assert.equal(r.gross, null)
  assert.equal(r.requiresReview, true)
})

test("§300 suma que no cuadra se marca, no se fuerza", () => {
  const r = resolvePlatformEarnings({
    passengerPayment: 69.2,
    deductions: [{ label: "Fee", amount: 12.23 }],
    tips: 11.4,
    yourEarnings: 57.89,
  })
  assert.equal(r.status, "discrepancy")
  assert.equal(r.gross, 57.89)
  assert.equal(r.difference, 10.48)
  assert.equal(r.requiresReview, true)
})

test("§300 incomeTripAmounts: earnings 46.49 + tip 11.40, platformFee 0", () => {
  const amounts = incomeTripAmounts(lyftDraft(), 57.89)
  assert.deepEqual(amounts, {
    earnings: 46.49,
    tips: 11.4,
    toll: 0,
    tollReimbursed: 0,
    platformFee: 0,
  })
  // TODAY/Earnings gross y neto: 57.89 una sola vez, fees no se
  // restan otra vez.
  const trip = {
    platform: "Lyft",
    earnings: amounts.earnings,
    extraCash: 0,
    tips: amounts.tips,
    toll: amounts.toll,
    platformFee: amounts.platformFee,
  } as Trip
  assert.equal(grossOf(trip), 57.89)
  assert.equal(netOf(trip), 57.89)
})

test("§300 completeIncomeTotals: Gross del formulario 57.89, nunca 80.60", () => {
  const d = completeIncomeTotals(lyftDraft())
  assert.equal(d.grossAmount, 57.89)
  assert.equal(d.netAmount, 57.89)
  assert.equal(d.yourEarnings, 57.89)
  assert.equal(d.passengerPayment, 69.2)
  assert.equal(d.deductionsTotal, 22.71)
  assert.match(d.notes || "", /earnings record \(§300\)/)
})

test("§300 ensureIncomeLineItems no re-infla el gross", () => {
  const d = ensureIncomeLineItems(lyftDraft())
  assert.equal(d.grossAmount, 57.89)
  assert.equal(platformEarningsFromDraft(d)?.gross, 57.89)
})

test("§300 caso Uber equivalente: passenger fare no es gross", () => {
  const draft: PlatformIncomeDraft = {
    ...lyftDraft(),
    platform: "uber",
    lineItems: [
      { id: "1", label: "Passenger fare", kind: "other", amount: 40 },
      { id: "2", label: "Uber service fee", kind: "fee", amount: -9 },
      { id: "3", label: "Insurance", kind: "tax", amount: -3 },
      { id: "4", label: "Tip", kind: "tip", amount: 5 },
    ],
    passengerPayment: 40,
    yourEarnings: 33,
    grossAmount: 45,
    deductionsTotal: 12,
    netAmount: 33,
    displayedTotal: 33,
  }
  assert.equal(isPassengerPaymentLabel("Passenger fare"), true)
  assert.deepEqual(incomeTripAmounts(draft, 33), {
    earnings: 28,
    tips: 5,
    toll: 0,
    tollReimbursed: 0,
    platformFee: 0,
  })
  assert.equal(completeIncomeTotals(draft).grossAmount, 33)
})

test("§300 puerta reserva: fare net 46.49 + tip 11.40, récord en notas", () => {
  const r = sanitizeReservationScanBooking({
    sourcePlatform: "Lyft",
    passengerName: "Mark",
    serviceDate: "2026-12-26",
    pickupTime: "6:45 AM",
    pickupAddress: "533 N Lewis Ave",
    dropoffAddress: "JFK, Terminal 4, John F. Kennedy International Airport",
    fare: 69.2,
    tipAmount: 11.4,
    passengerPayment: 69.2,
    platformDeductions: 22.71,
    yourEarnings: 57.89,
    notes: "Est. Lyft fee $12.23; Est. insurance, taxes, gov't fees $10.48.",
    missingFields: [],
    uncertainFields: [],
    imageIndices: [1],
  }, 1)
  assert.equal(r?.fare, 46.49)
  assert.equal(r?.tipAmount, 11.4)
  assert.equal(r?.yourEarnings, 57.89)
  assert.match(String(r?.notes), /Passenger payment \$69\.20/)
  assert.match(String(r?.notes), /never subtracted twice/)
})

test("§300 puerta reserva sin componente: fare vacío, nunca passenger", () => {
  const r = sanitizeReservationScanBooking({
    sourcePlatform: "Lyft",
    fare: 69.2,
    passengerPayment: 69.2,
    missingFields: [],
    uncertainFields: [],
    imageIndices: [1],
  }, 1)
  assert.equal(r?.fare, null)
  assert.ok((r?.missingFields as string[]).includes("fare"))
})

test("§300 lectores llevan la regla passenger-payment (wiring)", () => {
  const income = readFileSync(new URL("../app/api/scan-receipt/route.ts", import.meta.url), "utf8")
  assert.match(income, /PASSENGER-PAYMENT STRUCTURE/)
  assert.match(income, /69\.20 − 12\.23 − 10\.48 \+ 11\.40 = 57\.89/)
  const reservation = readFileSync(new URL("../app/api/crm/reservation-scan/route.ts", import.meta.url), "utf8")
  assert.match(reservation, /PASSENGER-PAYMENT RULE/)
  assert.match(reservation, /never passenger payment as fare/)
  const how = readFileSync(new URL("../components/copiloto/how-it-works-screen.tsx", import.meta.url), "utf8")
  assert.match(how, /§300 LENTE — GROSS = YOUR EARNINGS/)
})
