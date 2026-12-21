import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import {
  alreadySent,
  emptyStatusSwitch,
  markSent,
  resetTripStatus,
  statusMessageText,
  statusScopeId,
} from "../lib/crm/status-switch.ts"

/**
 * Dixie 2026-12-11 — popup de confirmación de status (punto 1 del
 * paquete ex-ChatGPT). Fallo en vivo: Miguel tocó ON MY WAY / Arrived
 * (14:14/14:23 EST, regreso Shah) y no salió popup ni mensaje.
 * Sin mensajes a clientes: lógica pura + aserciones de fuente.
 */

const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8")
const ui = read("components/copiloto/crm/status-switch-ui.tsx")
const hoy = read("components/copiloto/crm/hoy.tsx")
const td = read("components/copiloto/crm/trip-detail.tsx")

test("round trip: la ida no bloquea el regreso (misma reserva, otro tramo)", () => {
  const outbound = { id: "shah-1", leg: "" }
  const ret = { id: "shah-1", leg: "return" }
  assert.equal(statusScopeId(outbound), "shah-1") // clave histórica, compatible
  assert.equal(statusScopeId(ret), "shah-1#return")
  let st = emptyStatusSwitch()
  st = markSent(st, statusScopeId(outbound), "onmyway", new Date(), "m1")
  st = markSent(st, statusScopeId(outbound), "arrived", new Date(), "m2")
  // El regreso puede mandar los suyos: el popup abre.
  assert.equal(alreadySent(st, statusScopeId(ret), "onmyway"), false)
  assert.equal(alreadySent(st, statusScopeId(ret), "arrived"), false)
  // Y dentro del mismo tramo nunca se repite.
  st = markSent(st, statusScopeId(ret), "arrived", new Date(), "m3")
  assert.equal(alreadySent(st, statusScopeId(ret), "arrived"), true)
  st = markSent(st, statusScopeId(ret), "arrived", new Date(), "m4")
  assert.equal(st.sent.filter((k) => k === "shah-1#return:arrived").length, 1)
})

test("RESET limpia ambos tramos y solo esa reserva", () => {
  let st = emptyStatusSwitch()
  st = markSent(st, "shah-1", "arrived", new Date(), "m1")
  st = markSent(st, "shah-1#return", "arrived", new Date(), "m2")
  st = markSent(st, "otra-1", "arrived", new Date(), "m3")
  st = resetTripStatus(st, "shah-1")
  assert.equal(alreadySent(st, "shah-1", "arrived"), false)
  assert.equal(alreadySent(st, "shah-1#return", "arrived"), false)
  assert.equal(alreadySent(st, "otra-1", "arrived"), true)
  assert.equal(st.msgIds?.["shah-1#return:arrived"], undefined)
})

test("texto exacto de los 4 status, firmado Miguel, sin precio", () => {
  assert.equal(
    statusMessageText({ kind: "onmyway", lang: "en", name: "Mr. Shah", pickupTime: "2:15 PM", now: new Date(2026, 11, 21, 9, 5) }),
    "Good morning, Mr. Shah. I am on my way to pick you up. Please let me know if you need anything. Thank you.\nPickup time: 2:15 PM.\n— Miguel",
  )
  assert.equal(statusMessageText({ kind: "arrived", lang: "en", name: "Mrs. Shah", now: new Date(2026, 11, 21, 9, 5) }), "Good morning, Mrs. Shah. I have arrived at the pickup. Please come out when you are ready. Thank you.\n— Miguel")
  assert.equal(statusMessageText({ kind: "waiting", lang: "en", name: "Shah", now: new Date(2026, 11, 21, 9, 5) }), "Good morning, Shah. I am here waiting for you at the pickup. Please take your time. Thank you.\n— Miguel")
  assert.equal(statusMessageText({ kind: "outside", lang: "en", name: "Shah", now: new Date(2026, 11, 21, 9, 5) }), "Good morning, Shah. I am outside. Please come out when you are ready. Thank you.\n— Miguel")
})

test("ningún toque queda en silencio: sin guarda muda de ya-enviado", () => {
  assert.ok(!ui.includes("if (status.wasSent(reservation.id, kind) || busy) return"), "fuera el regreso silencioso")
  assert.ok(ui.includes("already sent for this reservation"), "ya enviado avisa")
  assert.ok(ui.includes("No phone number for this client"), "sin teléfono avisa")
  // El botón ya enviado no está deshabilitado: tocarlo explica.
  assert.ok(ui.includes("disabled={confirmFlow.busy !== null || confirmFlow.sending}"))
})

test("popup al instante: preparar no espera ETA/tracking en serie", () => {
  assert.ok(ui.includes("onEnriched"), "enriquecimiento asíncrono")
  assert.ok(ui.includes("Promise.all([etaPromise, trackPromise])"), "ETA y tracking en paralelo")
  assert.ok(!/const etaMinutes = kind === "onmyway" \? await fetchEtaMinutes/.test(ui), "sin await de red antes del popup")
})

test("confirmar encola una vez; cerrar/cancelar no encola", () => {
  assert.ok(ui.includes("inFlightRef"), "guarda doble confirmación en vuelo")
  assert.ok(ui.includes("queueOutgoingConfirmed"), "espera confirmación del outbox")
  assert.ok(ui.includes("cancelPrepared"), "cancelar apaga tracking de vista previa")
  assert.ok(ui.includes('aria-label={tx("Close — do not send")}'))
  // Cancel/✕ llaman onCancel, jamás confirmStatus.
  const popup = ui.slice(ui.indexOf("export function StatusConfirmPopup"), ui.indexOf("export function useStatusConfirm"))
  assert.ok(!popup.includes("confirmStatus("), "el popup solo encola vía onConfirm")
  assert.ok(popup.includes("disabled={sending}"), "mientras envía no se puede re-tocar")
})

test("TODAY hero y CAR MODE abren el mismo popup al tocar la etapa", () => {
  assert.ok(hoy.includes("useStatusConfirm"), "hoy usa el flujo compartido")
  assert.equal((hoy.match(/statusConfirm\.tap\(/g) || []).length, 2, "hero + CAR MODE")
  assert.equal((hoy.match(/\{statusConfirm\.popup\}/g) || []).length, 2, "popup renderizado en ambas")
  assert.ok(hoy.includes('stageBefore === "" ? "onmyway" : "arrived"'))
})

test("Trip Detail: Arrived ya no es botón muerto y la etapa pide el popup", () => {
  assert.ok(!td.includes('className="td-stagebtn done" disabled'), "sin botón Arrived deshabilitado")
  assert.ok(td.includes('className="td-stagebtn done" onClick={openArrivedMessage}'))
  assert.ok(td.includes('setStatusRequest({ kind: st === "" ? "onmyway" : "arrived"'))
})
