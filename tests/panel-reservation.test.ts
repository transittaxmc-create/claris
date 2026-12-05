/**
 * §95 — LA RESERVACIÓN DEL PANEL SE CREA, NO SE PROPONE.
 * El caso #1 es el de Miguel (2026-12-05): información COMPLETA +
 * orden directa «haz una reservación» → la reservación queda creada
 * en el CRM en ese turno, con la tarifa ACORDADA de la ficha y su
 * referencia. Los demás casos son el complemento: duplicado
 * bloqueado, la otra tarifa de la ficha, cliente desconocido.
 */
import assert from "node:assert/strict"
import { test } from "node:test"
import {
  agreedFareForRoute,
  buildCrmPanelContextText,
  isPanelReservationIntent,
  resolvePanelReservation,
  type PanelClientLike,
  type PanelReservationDraft,
} from "../lib/crm/panel-reservation.ts"

const SHAH: PanelClientLike = {
  id: "client-shah",
  name: "Mr. Shah",
  phone: "516-852-6314",
  accountNumber: "ACT-0-100",
  specialFare: "Manhattan $90 / JFK $55",
  notes: "CASH ACCOUNT",
  address: "Massapequa",
  status: "Active",
}

const SHAH_TRIP: PanelReservationDraft = {
  clientId: "client-shah",
  passengerName: "Mr. Shah",
  passengerPhone: "516-852-6314",
  serviceDate: "2026-12-11",
  pickupTime: "10:30",
  pickupAddress: "Massapequa",
  dropoffAddress: "1283 York Avenue, Manhattan (Hospital)",
  fare: 0,
  paymentMethod: "",
  notes: "Round trip: return to Massapequa after the appointment.",
}

const EXISTING_SHAH_BOOKING: Record<string, unknown> = {
  id: "res-shah-dec11",
  clientId: "client-shah",
  passengerName: "Mr. Shah",
  passengerPhone: "516-852-6314",
  serviceDate: "2026-12-11",
  pickupTime: "10:30",
  pickupAddress: "Massapequa",
  dropoffAddress: "1283 York Avenue, Manhattan (Hospital)",
  flightNumber: "",
  fare: 90,
  paymentMethod: "Cash",
  status: "Confirmed",
}

test("CASO #1 de Miguel: información completa + orden → creada en el turno, tarifa de la ficha, con referencia", () => {
  const out = resolvePanelReservation([SHAH], [], SHAH_TRIP)
  assert.equal(out.kind, "created")
  if (out.kind !== "created") return
  assert.match(out.ref, /^Ref-[A-Z0-9]{4}$/)
  const r = out.reservation
  assert.equal(r.clientId, "client-shah")
  assert.equal(r.serviceDate, "2026-12-11")
  assert.equal(r.pickupTime, "10:30")
  assert.equal(r.fare, 90, "la tarifa acordada de la ficha ($90 Manhattan) manda, aunque el borrador traiga 0")
  assert.equal(r.fareAllIn, true)
  assert.equal(r.paymentMethod, "Cash", "la ficha dice CASH ACCOUNT")
  assert.equal(r.status, "Requested")
  assert.ok(String(r.notes).includes(out.ref), "la referencia queda escrita en la reservación")
  assert.ok(out.label.includes("$90"))
})

test("la tarifa de la ficha se impone sobre una cifra equivocada del borrador", () => {
  const out = resolvePanelReservation([SHAH], [], { ...SHAH_TRIP, fare: 135 })
  assert.equal(out.kind, "created")
  if (out.kind === "created") assert.equal(out.reservation.fare, 90)
})

test("duplicado: el mismo viaje ya registrado NO se crea dos veces", () => {
  const out = resolvePanelReservation([SHAH], [EXISTING_SHAH_BOOKING], { ...SHAH_TRIP, pickupTime: "10:30 AM" })
  assert.equal(out.kind, "duplicate")
  if (out.kind === "duplicate") {
    assert.equal(out.existingId, "res-shah-dec11")
    assert.ok(out.label.includes("$90"), "el reporte del duplicado trae la tarifa registrada")
  }
})

test("la otra tarifa de la ficha: JFK = $55", () => {
  const out = resolvePanelReservation([SHAH], [], { ...SHAH_TRIP, serviceDate: "2026-12-18", dropoffAddress: "JFK Airport, Terminal 4", fare: 0 })
  assert.equal(out.kind, "created")
  if (out.kind === "created") assert.equal(out.reservation.fare, 55)
})

test("agreedFareForRoute: Manhattan 90 · JFK 55 · ruta fuera de la ficha = null", () => {
  assert.equal(agreedFareForRoute(SHAH, "Massapequa", "1283 York Avenue, Manhattan")?.price, 90)
  assert.equal(agreedFareForRoute(SHAH, "JFK Airport", "Massapequa")?.price, 55)
  assert.equal(agreedFareForRoute(SHAH, "Huntington", "Riverhead"), null)
  assert.equal(agreedFareForRoute(null, "Massapequa", "Manhattan"), null)
})

test("cliente desconocido = bloqueo concreto, nada creado", () => {
  const out = resolvePanelReservation([SHAH], [], { ...SHAH_TRIP, clientId: "client-nope", passengerName: "Nadie", passengerPhone: "999-999-9999" })
  assert.equal(out.kind, "invalid")
})

test("datos incompletos = bloqueo concreto, nada creado", () => {
  const out = resolvePanelReservation([SHAH], [], { ...SHAH_TRIP, serviceDate: "" })
  assert.equal(out.kind, "invalid")
})

test("intención de reservación: la orden de Miguel y el mensaje del cliente entran; una pregunta de ritmo no", () => {
  assert.equal(isPanelReservationIntent("Haz una reservación con este mensaje: Mr. Shah, viernes 11 a las 10:30, Massapequa a Manhattan", [SHAH]), true)
  assert.equal(isPanelReservationIntent("Llamó el 516-852-6314 pidiendo recogida el viernes", [SHAH]), true)
  assert.equal(isPanelReservationIntent("¿Cómo voy hoy?", [SHAH]), false)
})

test("el contexto del panel lleva la ficha completa: cuenta, tarifa acordada y reservaciones existentes", () => {
  const text = buildCrmPanelContextText([SHAH], [EXISTING_SHAH_BOOKING])
  assert.ok(text.includes("ACT-0-100"))
  assert.ok(text.includes("Manhattan $90 / JFK $55"))
  assert.ok(text.includes("EXISTING CRM RESERVATIONS"))
  assert.ok(text.includes("res-shah-dec11"))
  assert.equal(buildCrmPanelContextText([], []), "")
})
