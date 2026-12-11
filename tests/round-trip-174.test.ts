/**
 * §174 — Round trip (Miguel 2026-12-11 11:59 EST, Mr. Shah):
 * terminar/pagar la IDA archiva lo de la mañana y el REGRESO sigue
 * vivo; solo el regreso terminado completa la reserva.
 */
import assert from "node:assert/strict"
import { isRoundTripReservation, isReturnLeg, paymentCompletionPatch, returnLegPatch, stageButtonPress } from "../lib/crm/stage.ts"

let n = 0
const eq = (a: unknown, b: unknown, label: string) => { assert.deepEqual(a, b, label); n++ }

const shah = {
  roundTrip: true, leg: "", notes: "Round trip, return time not fixed",
  pickupAddress: "62 Riviera Drive South, Massapequa", dropoffAddress: "1283 York Avenue",
}
eq(isRoundTripReservation(shah), true, "marca roundTrip")
eq(isRoundTripReservation({ notes: "Round trip — bring back" }), true, "nota vieja round trip")
eq(isRoundTripReservation({ notes: "ida y vuelta" }), true, "ida y vuelta")
eq(isRoundTripReservation({ notes: "one way" }), false, "one way no")
eq(isRoundTripReservation(null), false, "null no")

// FINISH TRIP en la ida: NO completa; regreso vivo, direcciones invertidas.
let press = stageButtonPress("onboard", "2026-12-11T16:00:00Z", shah)
eq(press.completes, false, "ida no completa")
eq(press.returnLeg, true, "ida pasa a regreso")
eq(press.patch.status, "Confirmed", "reserva sigue Confirmed")
eq(press.patch.leg, "return", "tramo return")
eq(press.patch.stage, "", "etapa en cero para regreso")
eq(press.patch.pickupAddress, "1283 York Avenue", "recogida regreso = destino ida")
eq(press.patch.dropoffAddress, "62 Riviera Drive South, Massapequa", "destino regreso = casa")
eq(press.patch.outboundDoneAt, "2026-12-11T16:00:00Z", "marca archivo mañana")

// Desde arrived también.
press = stageButtonPress("arrived", "2026-12-11T16:00:00Z", shah)
eq([press.completes, press.returnLeg], [false, true], "arrived ida -> regreso")

// Regreso terminado: ahora sí Completed.
const back = { ...shah, leg: "return", pickupAddress: shah.dropoffAddress, dropoffAddress: shah.pickupAddress }
eq(isReturnLeg(back), true, "isReturnLeg")
press = stageButtonPress("onboard", "2026-12-11T21:00:00Z", back)
eq([press.completes, press.patch.status], [true, "Completed"], "regreso completa")

// Cobro de la ida (llegó a pagos): no completa, regreso vivo.
eq(paymentCompletionPatch(shah, "2026-12-11T16:05:00Z").status, "Confirmed", "pago ida no completa")
eq(paymentCompletionPatch(shah, "2026-12-11T16:05:00Z").leg, "return", "pago ida -> return")
eq(paymentCompletionPatch(back, "2026-12-11T21:05:00Z").status, "Completed", "pago regreso completa")
eq(paymentCompletionPatch({ notes: "" }, "2026-12-11T16:05:00Z").status, "Completed", "one way completa al pagar")

// Sin round trip, FINISH sigue completando como antes.
press = stageButtonPress("onboard", "2026-12-11T16:00:00Z", { notes: "" })
eq([press.completes, press.patch.status], [true, "Completed"], "one way finish completa")
press = stageButtonPress("", "2026-12-11T15:00:00Z", shah)
eq(press.patch.stage, "enroute", "on the way igual")
eq(returnLegPatch(shah, "2026-12-11T16:00:00Z").roundTrip, true, "parche sella roundTrip")

console.log(`round-trip-174: ${n}/${n} OK`)

// Recordatorios: SOLO día antes / 2h / 30min, ida y retorno.
import { dueTripReminders } from "../lib/crm/trip-reminders.ts"
const base = { id: "r1", status: "Confirmed", serviceDate: "2026-12-12", pickupTime: "10:30" }
eq(dueTripReminders([base], new Date(2026, 11, 11, 9, 0)).map((d) => d.kind), ["day-before"], "día antes")
eq(dueTripReminders([{ ...base, serviceDate: "2026-12-11" }], new Date(2026, 11, 11, 8, 45)).map((d) => d.kind), ["two-hours"], "2h antes")
eq(dueTripReminders([{ ...base, serviceDate: "2026-12-11" }], new Date(2026, 11, 11, 10, 10)).map((d) => d.kind), ["thirty-min"], "30min antes")
eq(dueTripReminders([{ ...base, serviceDate: "2026-12-11" }], new Date(2026, 11, 11, 7, 0)), [], "3.5h antes nada continuo")
const ret = { ...base, serviceDate: "2026-12-11", leg: "return", returnTime: "15:00", pickupTime: "10:30" }
eq(dueTripReminders([ret], new Date(2026, 11, 11, 13, 30)).map((d) => d.kind + "|" + d.leg), ["two-hours|return"], "retorno 2h con su hora")
eq(dueTripReminders([{ ...ret, returnTime: "" }], new Date(2026, 11, 11, 13, 30)), [], "retorno sin hora: pin, sin spam")
console.log(`round-trip-174 reminders OK (${n} asserts)`)
