import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { buildDraftReply, detectDraftIntent } from "../lib/crm/draft-reply.ts"

// §152 — la sugerencia evalúa el mensaje recibido, no es genérica.
// Datos de prueba; ningún cliente real. "Hoy" fijo: jueves 2026-12-10 09:05.
const NOW = new Date(2026, 11, 10, 9, 5)

test("§152 confirmación tipo Shah: confirma ESA fecha y hora, no «you're welcome»", () => {
  const body =
    "Reminder Tomorrow, Friday , December 11 th , to pick up Mr Shah at 10:30 am Thanks Please confirm"
  assert.equal(detectDraftIntent(body), "confirm")
  const draft = buildDraftReply({ body, client: { name: "Mr. Shah" }, now: NOW })
  assert.match(draft, /Good morning, Mr\. Shah/)
  assert.match(draft, /Yes, I confirm your pickup/)
  assert.match(draft, /tomorrow, Friday, December 11 at 10:30 AM/)
  assert.doesNotMatch(draft, /you're welcome/i)
  assert.doesNotMatch(draft, /Pickup address:/)
  assert.match(draft, /\nMiguel$/)
})

test("§152 precio: responde sobre ESE viaje; precio solo si la reserva lo trae", () => {
  const body = "Hi, how much is the ride from Massapequa to JFK tomorrow at 6:00 am?"
  assert.equal(detectDraftIntent(body), "price")
  const noFare = buildDraftReply({ body, now: NOW })
  assert.match(noFare, /confirm the price for your trip/)
  assert.match(noFare, /December 11/)
  assert.doesNotMatch(noFare, /\$\d/)
  const withFare = buildDraftReply({
    body,
    now: NOW,
    reservation: { serviceDate: "2026-12-11", pickupTime: "06:00", fare: 80 },
  })
  assert.match(withFare, /\$80\.00/)
})

test("§152 cambio de hora: mueve a la hora nueva pedida", () => {
  const body = "Hi Miguel, can we change my pickup tomorrow to 11:30 am instead of 10:30?"
  assert.equal(detectDraftIntent(body), "change")
  const draft = buildDraftReply({
    body,
    now: NOW,
    reservation: { serviceDate: "2026-12-11", pickupTime: "10:30", pickupAddress: "1 Test St, Massapequa" },
  })
  assert.match(draft, /move your pickup to/)
  assert.match(draft, /11:30 AM/)
  assert.doesNotMatch(draft, /Pickup address:/)
})

test("§152 cancelación: cancela ESE viaje con su fecha y hora", () => {
  const body = "Please cancel my pickup tomorrow at 10:30 am, thank you"
  assert.equal(detectDraftIntent(body), "cancel")
  const draft = buildDraftReply({ body, now: NOW })
  assert.match(draft, /cancel your pickup/)
  assert.match(draft, /December 11 at 10:30 AM/)
})

test("§152 español: confirma en español con fecha y hora", () => {
  const body = "Hola, por favor confirme mi recogida mañana viernes a las 10:30 de la mañana. Gracias"
  assert.equal(detectDraftIntent(body), "confirm")
  const draft = buildDraftReply({ body, now: NOW })
  assert.match(draft, /Sí, le confirmo su recogida/)
  assert.match(draft, /10:30 AM/)
  assert.match(draft, /\nMiguel$/)
})

test("§152 reserva nueva sigue igual: mini-formulario solo con lo que falta", () => {
  const body = "Hi, I need a ride tomorrow at 6:00 am, 2 passengers"
  assert.equal(detectDraftIntent(body), "booking")
  const draft = buildDraftReply({ body, now: NOW })
  assert.match(draft, /Pickup address:/)
  assert.match(draft, /Drop-off address:/)
  assert.doesNotMatch(draft, /Passengers:/)
})

test("§152 bandeja: sin plantilla enlatada primero; pasa la reserva del cliente", () => {
  const ui = readFileSync("components/copiloto/crm/mensajes.tsx", "utf8")
  assert.doesNotMatch(ui, /matchAutoReply/)
  assert.match(ui, /reservation: resCtx/)
  assert.match(ui, /r\.clientId === known\.id/)
})

test("§152 confirmación de envío: chip con hora y motivo de fallo visible", () => {
  const ui = readFileSync("components/copiloto/crm/mensajes.tsx", "utf8")
  assert.match(ui, /SENT FROM YOUR PHONE" \+ at\(m\.sentAt\) \+ " — DELIVERY NOT CONFIRMED/)
  assert.match(ui, /IN OUTBOX SINCE" \+ at\(m\.approvedAt\) \+ " — NOT SENT YET/)
  assert.match(ui, /DELIVERED — CARRIER CONFIRMED/)
  assert.match(ui, /m\.sendError && <small className="st-discarded">/)
  // «enviado» nunca por aprobar: aprobado sin cola lo dice claro
  assert.match(ui, /APPROVED — NOT IN OUTBOX YET/)
})
