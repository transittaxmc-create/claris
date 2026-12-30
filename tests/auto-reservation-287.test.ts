// §287 (Miguel, 2026-12-20): automatico de raiz. Caso real Shah:
// 4 mensajes entraron solos al servidor y nadie creo la
// reservacion. Estas pruebas fijan la funcion general completa:
// crear, mover la hora sin duplicar, confirmar enlazando, cancelar,
// codigo fuera, taxes fuera, y el parser de la direccion suelta.
import test from "node:test"
import assert from "node:assert/strict"
import { planAutoReservation, newYorkWallDate, dateKeyOf } from "../lib/crm/auto-reservation.ts"
import { parseMessageForReservation } from "../lib/crm/parse-message.ts"

const shah1 = "Monday, December 21 st,\n Pick up at 5:45 AM.\n62,Riviera Drive South, Massapequa \nMr shah"
const shah2 = "Please come at 6 AM on Monday ( instead of 5:45AM)\nPlease confirm.\nThanks \nMr Shah"
const shah3 = "GM \nPlease confirm."
const shah4 = "Make it 6 AM pick up ( instead of 5:45AM)"
const phone = "15168526314"

test("parser: direccion suelta de Shah y hora sola nunca es direccion", () => {
  const p1 = parseMessageForReservation(shah1, newYorkWallDate(new Date("2026-12-17T18:33:15Z")))
  assert.equal(p1.serviceDate, "2026-12-21")
  assert.equal(p1.pickupTime, "05:45")
  assert.match(p1.pickupAddress || "", /62 Riviera Drive South, Massapequa/)
  const p2 = parseMessageForReservation(shah2, newYorkWallDate(new Date("2026-12-18T18:07:12Z")))
  assert.equal(p2.pickupTime, "06:00")
  assert.equal(p2.serviceDate, "2026-12-21")
  assert.notEqual(p2.pickupAddress, "6 AM")
})

test("Shah 1: crea reservacion Requested visible con lo que el mensaje trae", () => {
  const plan = planAutoReservation({
    body: shah1, fn: "transport", direction: "inbound", phone,
    clientId: null, existing: [], eventAt: new Date("2026-12-17T18:33:15Z"),
  })
  assert.equal(plan.action, "create")
  if (plan.action !== "create") return
  assert.equal(plan.row.status, "Requested")
  assert.equal(plan.row.service_date, "2026-12-21")
  assert.equal(plan.row.pickup_time, "05:45")
  assert.match(String(plan.row.pickup_address), /62 Riviera Drive South/)
  assert.equal(plan.row.dropoff_address, "")
  assert.match(String(plan.row.notes), /Needs:.*drop-off/)
  assert.equal(plan.row.passenger_name, "Mr. Shah")
})

test("Shah 2 y 4: mueven la hora a 6 AM sin duplicar", () => {
  const existing = [{
    id: "res-1", client_id: null, passenger_phone: phone,
    service_date: "2026-12-21", pickup_time: "05:45", status: "Requested",
    pickup_address: "62 Riviera Drive South, Massapequa", dropoff_address: "",
  }]
  for (const [body, at] of [[shah2, "2026-12-18T18:07:12Z"], [shah4, "2026-12-19T15:29:29Z"]] as const) {
    const plan = planAutoReservation({
      body, fn: "transport", direction: "inbound", phone,
      clientId: null, existing, eventAt: new Date(at),
    })
    assert.equal(plan.action, "update")
    if (plan.action === "update") {
      assert.equal(plan.id, "res-1")
      assert.equal(plan.patch.pickup_time, "06:00")
    }
  }
})

test("Shah 3: confirmar sin datos nuevos enlaza, no crea otra", () => {
  const plan = planAutoReservation({
    body: shah3, fn: "transport", direction: "inbound", phone,
    clientId: "c1",
    existing: [{
      id: "res-1", client_id: "c1", passenger_phone: phone,
      service_date: "2026-12-21", pickup_time: "06:00", status: "Requested",
    }],
    eventAt: new Date("2026-12-19T14:27:11Z"),
  })
  assert.deepEqual(plan, { action: "link", id: "res-1" })
})

test("cancelar marca Cancelled la abierta del mismo cliente", () => {
  const plan = planAutoReservation({
    body: "Cancel December 18th ride.\nMedical Appointment has changed.\nThanks\nMr shah",
    fn: "transport", direction: "inbound", phone, clientId: null,
    existing: [{
      id: "res-18", passenger_phone: phone, service_date: "2026-12-18",
      pickup_time: "10:30", status: "Confirmed",
    }],
    eventAt: new Date("2026-12-16T19:39:25Z"),
  })
  assert.equal(plan.action, "update")
  if (plan.action === "update") assert.equal(plan.patch.status, "Cancelled")
})

test("codigo, taxes sin viaje, saliente y mensaje comun no crean reservacion", () => {
  const base = { direction: "inbound", phone, clientId: null, existing: [], eventAt: new Date("2026-12-20T15:00:00Z") }
  assert.equal(planAutoReservation({ ...base, body: "Your verification code is 123456", fn: "transport" }).action, "none")
  // §301: el contenido manda — un pedido de recogida por el 8109
  // (fn=taxes) SI crea; taxes sin viaje no (ver 301).
  assert.equal(planAutoReservation({ ...base, body: shah1, fn: "taxes" }).action, "create")
  assert.equal(planAutoReservation({ ...base, body: shah1, fn: "transport", direction: "outbound" }).action, "none")
  assert.equal(planAutoReservation({ ...base, body: "Happy Sunday! We have a few trips in Brooklyn anyone available?", fn: "transport" }).action, "none")
})

test("cliente conocido: direccion y tarifa especial de la ficha, sin inventar", () => {
  const plan = planAutoReservation({
    body: "Please pick me up Monday at 6 AM, going to 1283 York Avenue, New York, NY. Round trip.",
    fn: "transport", direction: "inbound", phone, clientId: "c1",
    clientName: "Mr. Shah", clientAddress: "62 Riviera Drive South, Massapequa, NY",
    clientSpecialFare: "$90 each way", existing: [],
    eventAt: new Date("2026-12-20T15:00:00Z"),
  })
  assert.equal(plan.action, "create")
  if (plan.action !== "create") return
  assert.equal(plan.row.pickup_address, "62 Riviera Drive South, Massapequa, NY")
  assert.equal(plan.row.fare, 90)
  assert.match(String(plan.row.notes), /Special fare \$90 each way/)
  assert.match(String(plan.row.notes), /Copiloto roundtrip: leg=outbound/)
})

test("fecha relativa se resuelve en America/New_York, no en UTC", () => {
  // 2026-12-21T02:00Z todavia es domingo 2026-12-20 en Nueva York.
  const wall = newYorkWallDate(new Date("2026-12-21T02:00:00Z"))
  assert.equal(dateKeyOf(wall), "2026-12-20")
  const p = parseMessageForReservation("pick me up tomorrow at 6 AM", wall)
  assert.equal(p.serviceDate, "2026-12-21")
})

test("§287 Notes: internal roundtrip marker never paints as a link/code", async () => {
  const { visibleReservationNotes, notesWithInternalMarkers, roundTripFromNotes } = await import("../lib/crm/crm-cloud.ts")
  const raw = "Round trip. Return when he finishes, no fixed return time. [Copiloto roundtrip: leg=outbound op=NjIgUml2aWVyYSBEcml2ZSBTb3V0aA od=MTI4MyBZb3JrIEF2ZW51ZQ]"
  assert.equal(visibleReservationNotes(raw), "Round trip. Return when he finishes, no fixed return time.")
  const saved = notesWithInternalMarkers("Round trip. Toll: Verrazzano $12.03", raw)
  assert.match(saved, /Verrazzano \$12\.03/)
  assert.equal(roundTripFromNotes(saved).roundTrip, true)
  assert.equal(visibleReservationNotes(saved), "Round trip. Toll: Verrazzano $12.03")
})
