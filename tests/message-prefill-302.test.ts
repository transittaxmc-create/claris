// §302 (Miguel, 2026-12-30): crear reservación DESDE el mensaje
// pone TODA la información del caso en el formulario; Miguel
// completa solo lo que falte. Caso Isabel: dirección, vuelo y
// hora en tres textos seguidos.
import { test } from "node:test"
import assert from "node:assert/strict"
import { buildMessageReservationPrefill } from "../lib/crm/message-reservation-prefill.ts"

const isabel = [
  { id: "m1", clientId: "c-isabel", reservationId: "", direction: "inbound", lane: "wa_personal", fromName: "Isabel", fromPhone: "19143341210", body: "9 Stewards street Bay Shore,NY11706", createdAt: "2026-12-30T12:13:24Z" },
  { id: "m2", clientId: "c-isabel", reservationId: "", direction: "inbound", lane: "wa_personal", fromName: "Isabel", fromPhone: "19143341210", body: "El vuelo sale a las 9:30 pm y comenzamos a bordar a las 8:45pm.", createdAt: "2026-12-30T12:15:17Z" },
  { id: "m3", clientId: "c-isabel", reservationId: "", direction: "inbound", lane: "wa_personal", fromName: "Isabel", fromPhone: "19143341210", body: "Creeo que debo salir a las 5:00 pm", createdAt: "2026-12-30T12:16:47Z" },
]
const client = { id: "c-isabel", name: "Isabel", phone: "19143341210", address: "" }

for (const anchor of isabel) {
  test(`Isabel desde ${anchor.id}: formulario completo, destino vacío`, () => {
    const built = buildMessageReservationPrefill({ anchor, messages: isabel, reservations: [], client })
    assert.equal(built.editId, "")
    assert.deepEqual(built.messageIds, ["m1", "m2", "m3"])
    assert.equal(built.prefill.passengerName, "Isabel")
    assert.equal(built.prefill.passengerPhone, "19143341210")
    assert.equal(built.prefill.pickupAddress, "9 Stewards street Bay Shore,NY11706")
    assert.equal(built.prefill.serviceDate, "2026-12-30")
    assert.equal(built.prefill.pickupTime, "17:00")
    assert.match(String(built.prefill.notes), /Flight departs 9:30 PM/)
    assert.match(String(built.prefill.notes), /Boarding 8:45 PM/)
    assert.equal(built.prefill.flightDate, "2026-12-30")
    // El mensaje no dice aeropuerto: destino vacío, nada inventado.
    assert.equal(built.prefill.dropoffAddress, undefined)
    assert.equal(built.prefill.airport, undefined)
  })
}

test("mensaje completo de transporte llena también destino", () => {
  const msgs = [{
    id: "x1", clientId: "c2", reservationId: "", direction: "inbound", lane: "wa_business_transport",
    fromName: "Laura", fromPhone: "15165550100",
    body: "Hi, please pick me up tomorrow at 6:30 AM from 62 Riviera Drive South, Massapequa to JFK Airport, 2 passengers",
    createdAt: "2026-12-30T14:00:00Z",
  }]
  const built = buildMessageReservationPrefill({ anchor: msgs[0], messages: msgs, reservations: [], client: { id: "c2", name: "Laura", phone: "15165550100" } })
  assert.equal(built.prefill.serviceDate, "2026-12-31")
  assert.equal(built.prefill.pickupTime, "06:30")
  assert.match(String(built.prefill.pickupAddress), /Riviera/)
  assert.match(String(built.prefill.dropoffAddress || built.prefill.airport), /JFK/)
  assert.equal(built.prefill.passengers, 2)
})

test("mensaje sin datos abre formulario limpio, sin inventar", () => {
  const msgs = [{
    id: "y1", clientId: "c3", reservationId: "", direction: "inbound", lane: "wa_personal",
    fromName: "Pedro", fromPhone: "15165550200", body: "Hola, buenos días",
    createdAt: "2026-12-30T14:00:00Z",
  }]
  const built = buildMessageReservationPrefill({ anchor: msgs[0], messages: msgs, reservations: [], client: { id: "c3", name: "Pedro", phone: "15165550200" } })
  assert.equal(built.prefill.pickupAddress, undefined)
  assert.equal(built.prefill.dropoffAddress, undefined)
  assert.equal(built.prefill.serviceDate, undefined)
  assert.equal(built.prefill.pickupTime, undefined)
})

test("impuestos sin viaje no fuerza datos", () => {
  const msgs = [{
    id: "z1", clientId: "c4", reservationId: "", direction: "inbound", lane: "wa_personal",
    fromName: "Ana", fromPhone: "15165550300",
    body: "Le mando mi W-2 para la declaración, vivo en 100 Main Street, Lindenhurst NY 11757",
    createdAt: "2026-12-30T14:00:00Z",
  }]
  const built = buildMessageReservationPrefill({ anchor: msgs[0], messages: msgs, reservations: [], client: { id: "c4", name: "Ana", phone: "15165550300" } })
  assert.equal(built.prefill.pickupAddress, undefined)
  assert.equal(built.prefill.serviceDate, undefined)
  assert.deepEqual(built.messageIds, ["z1"])
})

test("Requested automática abierta se completa, no se duplica", () => {
  const existing = [{
    id: "r-auto", clientId: "c-isabel", passengerName: "Isabel", passengerPhone: "19143341210",
    serviceDate: "2026-12-30", pickupTime: "17:00",
    pickupAddress: "9 Stewards street Bay Shore,NY11706", dropoffAddress: "",
    status: "Requested", notes: "Created automatically from the client's message. Needs: drop-off address — not invented.",
  }]
  const built = buildMessageReservationPrefill({ anchor: isabel[0], messages: isabel, reservations: existing, client })
  assert.equal(built.editId, "r-auto")
  assert.deepEqual(built.messageIds, ["m1", "m2", "m3"])
  // No pisa lo guardado; solo añade la nota del vuelo que faltaba.
  assert.equal(built.prefill.pickupAddress, undefined)
  assert.match(String(built.prefill.notes), /Flight departs 9:30 PM/)
  assert.match(String(built.prefill.notes), /Created automatically/)
})

test("reservación cerrada del caso no se edita: nace formulario nuevo", () => {
  const existing = [{
    id: "r-old", clientId: "c-isabel", passengerName: "Isabel", passengerPhone: "19143341210",
    serviceDate: "2026-12-30", pickupTime: "17:00",
    pickupAddress: "9 Stewards street Bay Shore,NY11706", dropoffAddress: "JFK Airport",
    status: "Completed", notes: "",
  }]
  const built = buildMessageReservationPrefill({ anchor: isabel[0], messages: isabel, reservations: existing, client })
  assert.equal(built.editId, "")
})

import { isPickupAlert, pickupAlertTitle } from "../lib/crm/pickup-alert.ts"

test("§302 aviso: Isabel por 8109/taxes SÍ dispara pop de recogida", () => {
  // Dirección sola: todavía no (puede ser de impuestos).
  assert.equal(isPickupAlert({ body: isabel[0].body, lane: "wa_personal", fn: "taxes", direction: "inbound" }), false)
  // Vuelo con hora y salida de casa con hora: POP, entre por donde entre.
  assert.equal(isPickupAlert({ body: isabel[1].body, lane: "wa_personal", fn: "taxes", direction: "inbound" }), true)
  assert.equal(isPickupAlert({ body: isabel[2].body, lane: "wa_personal", fn: "taxes", direction: "inbound" }), true)
  assert.match(pickupAlertTitle({ body: isabel[2].body, lane: "wa_personal", fn: "taxes", direction: "inbound" }), /POSSIBLE RESERVATION/)
})

test("§302 aviso: impuestos puro no dispara recogida", () => {
  assert.equal(isPickupAlert({ body: "Le mando mi W-2 para la declaración de taxes", lane: "wa_personal", fn: "taxes", direction: "inbound" }), false)
  assert.equal(isPickupAlert({ body: "Mi cita de taxes es a las 5 pm, le llevo los papeles", lane: "wa_personal", fn: "taxes", direction: "inbound" }), false)
  assert.equal(isPickupAlert({ body: "¿Cuándo llega mi reembolso del IRS?", lane: "wa_personal", fn: "taxes", direction: "inbound" }), false)
})
