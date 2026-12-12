import { test } from "node:test"
import assert from "node:assert/strict"
import { approvedWithoutOutbox, isConcluded, signedName } from "../lib/crm/message-conclude.ts"

// Caso foto Miguel 2026-12-11 19:33 EST. Ningún mensaje se envía en pruebas.
const mrsShah = {
  id: "in-shah", direction: "inbound", status: "approved", sendState: "",
  fromPhone: "15166477422", createdAt: "2026-12-11T18:50:00.000Z",
  body: "You can pick us up by 2.15 pm\nmrs Shah",
}
const manualReply = {
  id: "out-manual", direction: "outbound", status: "sent", sendState: "sent",
  sendVia: "phone_manual", toPhone: "+1 (516) 647-7422",
  createdAt: "2026-12-11T19:05:00.000Z", sentAt: "2026-12-11T19:05:00.000Z", body: "On my way",
}
const testOut = {
  id: "out-test", direction: "outbound", status: "sent", sendState: "sent",
  toPhone: "19342008109", createdAt: "2026-12-11T14:33:00.000Z", body: "Prueba Copiloto",
}

test("§196 Mrs. Shah respondida a mano: concluida, sale de bandeja, no se reenvía", () => {
  assert.equal(isConcluded(mrsShah, [mrsShah, manualReply], null), true)
  assert.equal(approvedWithoutOutbox(mrsShah, [mrsShah, manualReply]), false)
})
test("§196 aprobado sin cola y sin respuesta: no concluido, salidas claras", () => {
  assert.equal(isConcluded(mrsShah, [mrsShah], null), false)
  assert.equal(approvedWithoutOutbox(mrsShah, [mrsShah]), true)
})
test("§196 viaje completado (attended) concluye aunque no haya saliente registrado", () => {
  assert.equal(isConcluded(mrsShah, [mrsShah], "reservation"), true)
})
test("§196 texto de prueba enviado no ocupa bandeja; saliente en cola sí", () => {
  assert.equal(isConcluded(testOut, [testOut], null), true)
  assert.equal(isConcluded({ ...testOut, status: "approved", sendState: "queued" }, [], null), false)
  assert.equal(isConcluded({ ...testOut, status: "approved", sendState: "failed" }, [], null), false)
})
test("§196 respuesta anterior al entrante no concluye; otro número tampoco", () => {
  const before = { ...manualReply, createdAt: "2026-12-11T17:00:00.000Z", sentAt: "2026-12-11T17:00:00.000Z" }
  assert.equal(isConcluded(mrsShah, [mrsShah, before], null), false)
  assert.equal(isConcluded(mrsShah, [mrsShah, { ...manualReply, toPhone: "15168526314" }], null), false)
})
test("§196 firma en el texto pinta nombre, no número crudo", () => {
  assert.equal(signedName(mrsShah.body), "Mrs. Shah")
  assert.equal(signedName("See you at 2.15"), "")
  assert.equal(signedName(""), "")
})
test("§196 descartado/archivado concluido; pendiente vivo no", () => {
  assert.equal(isConcluded({ ...mrsShah, status: "discarded" }, [], null), true)
  assert.equal(isConcluded({ ...mrsShah, status: "pending" }, [], null), false)
})
