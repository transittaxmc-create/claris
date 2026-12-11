import { test } from "node:test"
import assert from "node:assert/strict"
import { isPickupAlert } from "../lib/crm/pickup-alert.ts"

test("§192 recogida/cambio de hora SÍ pop (caso Mrs. Shah)", () => {
  assert.equal(isPickupAlert({ body: "You can pick us up by 2.15 pm mrs Shah", lane: "sms_transport" }), true)
  assert.equal(isPickupAlert({ body: "Please confirm pickup tomorrow at 10:30 am at 62 Riviera Drive", lane: "sms_transport" }), true)
  assert.equal(isPickupAlert({ body: "Estoy fuera esperando", lane: "wa_business_transport" }), true)
  assert.equal(isPickupAlert({ body: "I need a ride to JFK at 6 pm", lane: "sms_transport" }), true)
  assert.equal(isPickupAlert({ body: "Necesito reservar una recogida mañana", lane: "sms_transport" }), true)
})

test("§192 lo que puede esperar NO pop", () => {
  assert.equal(isPickupAlert({ body: "Thank you so much, see you next week", lane: "sms_transport" }), false)
  assert.equal(isPickupAlert({ body: "Thanks for promising to pay $38.03 by 12/25/26", lane: "sms_transport" }), false)
  assert.equal(isPickupAlert({ body: "Your Verizon bill is due at 5 pm", lane: "sms_transport" }), false)
  assert.equal(isPickupAlert({ body: "Le mando los documentos de taxes esta semana", lane: "wa_personal", fn: "taxes" }), false)
  assert.equal(isPickupAlert({ body: "Your verification code is 123456", lane: "sms_transport" }), false)
  assert.equal(isPickupAlert({ body: "You can pick us up by 2.15 pm", direction: "outbound" }), false)
  assert.equal(isPickupAlert({ body: "" }), false)
})

test("§192 taxes solo pop con recogida urgente con hora", () => {
  assert.equal(isPickupAlert({ body: "Can you pick me up at 3 pm today?", lane: "wa_personal", fn: "taxes" }), true)
  assert.equal(isPickupAlert({ body: "Can you pick up my documents this week?", lane: "wa_personal", fn: "taxes" }), false)
})

import { notesWithRoundTrip, roundTripFromNotes } from "../lib/crm/crm-cloud.ts"
test("§192 round trip viaja en la nube (leg/returnTime no se pierden)", () => {
  const notes = notesWithRoundTrip({ notes: "Round trip RETURN leg open.", roundTrip: true, leg: "return", returnTime: "14:15" })
  assert.deepEqual(roundTripFromNotes(notes), { roundTrip: true, leg: "return", returnTime: "14:15", outboundDoneAt: "" })
  assert.equal(notesWithRoundTrip({ notes: "Round trip RETURN leg open. [Copiloto roundtrip: leg=return returnTime=14:15]" }), "Round trip RETURN leg open. [Copiloto roundtrip: leg=return returnTime=14:15]")
})

import { buildDraftReply, detectDraftIntent } from "../lib/crm/draft-reply.ts"
import { returnLegPatch, isRoundTripReservation } from "../lib/crm/stage.ts"
test("§192 sugerencia confirma hora de recogida (Mrs. Shah, número nuevo)", () => {
  assert.equal(detectDraftIntent("You can pick us up by 2.15 pm mrs Shah"), "pickup_time_change")
  const d = buildDraftReply({ body: "You can pick us up by 2.15 pm mrs Shah", lane: "sms_transport" })
  assert.match(d, /2:15 PM/)
  assert.doesNotMatch(d, /Pickup address:/)
})
test("§192 ida cobrada: regreso no nace pagado; roundtrip por nota", () => {
  const patch = returnLegPatch({ notes: "Round trip return later", pickupAddress: "A", dropoffAddress: "B" }, "2026-12-11T19:00:00Z")
  assert.equal(patch.status, "Confirmed"); assert.equal(patch.leg, "return")
  assert.equal(patch.paid, false); assert.equal(patch.pickupAddress, "B")
  assert.equal(isRoundTripReservation({ notes: "round trip" }), true)
})
test("§192 marcador sobrevive edición vieja sin campos", () => {
  const notes = "Round trip. [Copiloto roundtrip: leg=return returnTime=14:15]"
  assert.equal(notesWithRoundTrip({ notes }), notes)
})
