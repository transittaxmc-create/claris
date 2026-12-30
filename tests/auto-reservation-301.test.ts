// §301 (Miguel, 2026-12-30): «¿Por qué cuando llega eso no se
// puede producir una reservación directamente?» Caso real Isabel
// Ortegas por WhatsApp al 8109: direccion, vuelo y hora de salida
// en tres textos seguidos; entraron fn=taxes y nadie creo la
// reservacion. Regla nueva: el CONTENIDO manda sobre la linea, y
// los mensajes consecutivos del mismo cliente se unen en UN caso.
import test from "node:test"
import assert from "node:assert/strict"
import { planAutoReservation, type AutoReservationRow } from "../lib/crm/auto-reservation.ts"
import { parseMessageForReservation } from "../lib/crm/parse-message.ts"

const isabelPhone = "19143341210"
const isabelMsgs = [
  { body: "9 Stewards street Bay Shore,NY11706", at: "2026-12-30T12:13:24Z" },
  { body: "El vuelo sale a las 9:30 pm y comenzamos a bordar a las 8:45pm.", at: "2026-12-30T12:15:17Z" },
  { body: "Creeo que debo salir a las 5:00 pm", at: "2026-12-30T12:16:47Z" },
]

/** Replay como el servidor: cada mensaje ve los recientes aun sin
 *  enlazar y las reservaciones ya creadas. */
function replay(msgs: typeof isabelMsgs, fn: string, existing: AutoReservationRow[] = []) {
  const reservations: AutoReservationRow[] = [...existing]
  const unlinked: Array<{ body: string }> = []
  const actions: string[] = []
  for (const m of msgs) {
    const plan = planAutoReservation({
      body: m.body, fn, direction: "inbound", phone: isabelPhone,
      clientId: "isabel-1", clientName: "Isabel", fromName: "Isabel",
      existing: reservations, eventAt: new Date(m.at),
      recentMessages: [...unlinked],
    })
    actions.push(plan.action)
    if (plan.action === "create") {
      reservations.push({ ...(plan.row as AutoReservationRow), id: `res-${reservations.length + 1}` })
      unlinked.length = 0
    } else if (plan.action === "update") {
      const row = reservations.find((r) => r.id === plan.id)!
      Object.assign(row, plan.patch)
      unlinked.length = 0
    } else if (plan.action === "link") {
      unlinked.length = 0
    } else {
      unlinked.push({ body: m.body })
    }
  }
  return { reservations, actions }
}

test("parser §301: direccion suelta, hora de vuelo no es recogida", () => {
  const wall = new Date(2026, 11, 30, 7, 13)
  assert.equal(
    parseMessageForReservation(isabelMsgs[0].body, wall).pickupAddress,
    "9 Stewards street Bay Shore,NY11706",
  )
  assert.equal(parseMessageForReservation(isabelMsgs[1].body, wall).pickupTime, undefined)
  assert.equal(parseMessageForReservation(isabelMsgs[2].body, wall).pickupTime, "17:00")
  // Vecino: llegada de vuelo si puede ser hora de recogida.
  assert.equal(
    parseMessageForReservation("my flight lands at 9:30 pm, pick me up at JFK", wall).pickupTime,
    "21:30",
  )
})

test("Isabel por el 8109 (fn=taxes): UNA Requested con direccion y 5:00 p.m.", () => {
  const { reservations, actions } = replay(isabelMsgs, "taxes")
  assert.equal(reservations.length, 1)
  const r = reservations[0]
  assert.equal(r.status, "Requested")
  assert.equal(r.pickup_address, "9 Stewards street Bay Shore,NY11706")
  assert.equal(r.pickup_time, "17:00")
  assert.equal(r.service_date, "2026-12-30")
  assert.equal(r.dropoff_address, "")
  assert.match(String(r.notes), /Needs:.*drop-off/)
  assert.match(String(r.notes), /Flight mentioned/)
  assert.ok(actions.includes("create"))
})

test("repetir el replay de Isabel no duplica", () => {
  const first = replay(isabelMsgs, "taxes")
  const second = replay(isabelMsgs, "taxes", first.reservations)
  assert.equal(second.reservations.length, 1)
  assert.equal(second.reservations[0].pickup_time, "17:00")
})

test("impuestos tipico por el 8109 crea CERO reservaciones", () => {
  const taxMsgs = [
    { body: "Buenos dias, le envio mi W-2 para la declaracion de impuestos.", at: "2026-12-30T14:00:00Z" },
    { body: "Mi direccion es 9 Stewards street Bay Shore,NY11706", at: "2026-12-30T14:02:00Z" },
    { body: "¿Cuando estaria listo mi reembolso?", at: "2026-12-30T14:03:00Z" },
  ]
  const { reservations } = replay(taxMsgs, "taxes")
  assert.equal(reservations.length, 0)
})

test("direccion sola sin intencion de viaje no crea (puede ser de taxes)", () => {
  const plan = planAutoReservation({
    body: isabelMsgs[0].body, fn: "taxes", direction: "inbound",
    phone: isabelPhone, clientId: "isabel-1", existing: [],
    eventAt: new Date(isabelMsgs[0].at),
  })
  assert.equal(plan.action, "none")
})

test("transporte por el 1400 sigue creando como hoy", () => {
  const plan = planAutoReservation({
    body: "Please pick me up tomorrow at 6 AM from 62 Riviera Drive South, Massapequa to JFK",
    fn: "transport", direction: "inbound", phone: "15168526314",
    clientId: null, existing: [], eventAt: new Date("2026-12-30T15:00:00Z"),
  })
  assert.equal(plan.action, "create")
  if (plan.action !== "create") return
  assert.equal(plan.row.status, "Requested")
  assert.equal(plan.row.pickup_time, "06:00")
  assert.equal(plan.row.service_date, "2026-12-31")
})

test("pedido completo por el 8109 crea directo, sin esperar union", () => {
  const plan = planAutoReservation({
    body: "Necesito un viaje manana a las 5:00 am desde 9 Stewards street Bay Shore,NY11706 hasta JFK",
    fn: "taxes", direction: "inbound", phone: isabelPhone,
    clientId: "isabel-1", existing: [], eventAt: new Date("2026-12-30T15:00:00Z"),
  })
  assert.equal(plan.action, "create")
  if (plan.action !== "create") return
  assert.equal(plan.row.pickup_time, "05:00")
  assert.match(String(plan.row.pickup_address), /Stewards/)
})
