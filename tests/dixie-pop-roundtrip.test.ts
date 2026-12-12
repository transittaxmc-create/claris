/**
 * Dixie pop/round-trip (paquete ex-ChatGPT, puntos 2-3, LOCAL sin publicar):
 * pop de recogida diseño Gemini + round trip que nunca se cierra
 * al completar la ida. Datos sintéticos, sin clientes reales
 * (el texto de Mrs. Shah es el caso dictado por Miguel).
 */
import { test } from "node:test"
import assert from "node:assert/strict"
import { isPickupAlert } from "../lib/crm/pickup-alert.ts"
import { buildDraftReply, detectDraftIntent } from "../lib/crm/draft-reply.ts"
import { defaultReplyFrom } from "../lib/crm/reply-from.ts"
import { completionPatch, returnLegPatch, stageButtonPress } from "../lib/crm/stage.ts"

test("Dixie caso Shah 13:50 clasifica pop + sugerencia tailored 2:15", () => {
  const body = "You can pick us up by 2.15 pm mrs Shah"
  assert.equal(isPickupAlert({ body, lane: "sms_transport" }), true)
  assert.equal(detectDraftIntent(body), "pickup_time_change")
  const d = buildDraftReply({
    body, lane: "sms_transport",
    reservation: { serviceDate: "2026-12-11", pickupTime: "10:30", pickupAddress: "1283 York Avenue, New York, NY", dropoffAddress: "62 Riviera Drive South, Massapequa, NY" },
  })
  assert.match(d, /2:15 PM/)
  assert.match(d, /1283 York Avenue/)
})

test("Dixie REPLY FROM preselecciona la línea de origen", () => {
  assert.equal(defaultReplyFrom("sms_transport"), "sms_transport")
  assert.equal(defaultReplyFrom("wa_business_transport"), "wa_business_transport")
  assert.equal(defaultReplyFrom("wa_personal"), "wa_personal")
})

test("Dixie bills y papeles NO pop, aunque digan pickup/hora", () => {
  assert.equal(isPickupAlert({ body: "Your Verizon bill is ready for pickup at 5 pm", lane: "sms_transport" }), false)
  assert.equal(isPickupAlert({ body: "Thanks for promising to pay $38.03 by 12/25/26", lane: "sms_transport" }), false)
  assert.equal(isPickupAlert({ body: "Can you pick up my documents this week?", lane: "wa_personal", fn: "taxes" }), false)
  assert.equal(isPickupAlert({ body: "Thank you, see you next week", lane: "sms_transport" }), false)
})

test("Dixie recogida general: frases reales que antes no pop", () => {
  for (const body of [
    "¿Me recoges a las 3?",
    "Ven por mí, ya estoy listo",
    "Can I book tomorrow at 6 am to JFK?",
    "Make it 2:15 pm instead",
    "I'm at the curb",
    "Necesito que me recojas a las 4",
  ]) assert.equal(isPickupAlert({ body, lane: "sms_transport" }), true, body)
})

const rt = {
  roundTrip: true, leg: "", notes: "Round trip",
  pickupAddress: "62 Riviera Drive South, Massapequa, NY",
  dropoffAddress: "1283 York Avenue, New York, NY",
  returnTime: "14:15",
}

test("Dixie completar ida por CUALQUIER vía voltea a regreso con hora, nunca Completed", () => {
  // Botón Completed de TODAY (Past-open) y cobro comparten completionPatch.
  const p = completionPatch(rt, "Completed", "2026-12-11T16:00:00Z")
  assert.equal(p.status, "Confirmed")
  assert.equal(p.leg, "return")
  assert.equal(p.pickupTime, "14:15")
  assert.equal(p.pickupAddress, "1283 York Avenue, New York, NY")
  assert.equal(p.dropoffAddress, "62 Riviera Drive South, Massapequa, NY")
  assert.equal(p.paid, false)
  // FINISH TRIP ida.
  const press = stageButtonPress("onboard", "2026-12-11T16:00:00Z", rt)
  assert.equal(press.completes, false)
  assert.equal(press.patch.status, "Confirmed")
  assert.equal(press.patch.pickupTime, "14:15")
  // Round trip solo en notas (reserva vieja) también voltea.
  assert.equal(completionPatch({ notes: "round trip", pickupAddress: "A", dropoffAddress: "B" }, "Completed", "2026-12-11T16:00:00Z").status, "Confirmed")
  // Cancelar explícito sí cancela; regreso terminado sí completa; one-way completa.
  assert.equal(completionPatch(rt, "Cancelled", "2026-12-11T16:00:00Z").status, "Cancelled")
  assert.equal(completionPatch({ ...rt, leg: "return" }, "Completed", "2026-12-11T21:00:00Z").status, "Completed")
  assert.equal(completionPatch({ notes: "" }, "Completed", "2026-12-11T16:00:00Z").status, "Completed")
})

test("Dixie hora de regreso guardada antes del volteo se aplica al voltear", () => {
  const patch = returnLegPatch({ ...rt, returnTime: "14:15" }, "2026-12-11T16:00:00Z")
  assert.equal(patch.pickupTime, "14:15")
  const noTime = returnLegPatch({ ...rt, returnTime: "" }, "2026-12-11T16:00:00Z")
  assert.equal(noTime.pickupTime, undefined)
  assert.equal(noTime.status, "Confirmed")
})
