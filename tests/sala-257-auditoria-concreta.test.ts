import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
  auditRangeEvidence,
  auditReplyProblems,
  extractFileInventory,
  resolveAuditTarget,
} from "../lib/crm/agent-full-tools.ts"

const ORDEN = "Reacer auditoria: inventario amplio pixel por pixel del Chat de CRM — pantalla, funciones, botones, lógica, hecho/no hecho con evidencia, defecto/causa/corrección/verificación y sugerencias. Lee mensajes.tsx completo por rangos con repo_read hasta nextStartLine=null."

test("§257 el servidor resuelve el tema a su archivo, no el agente", () => {
  assert.equal(resolveAuditTarget(ORDEN)?.path, "components/copiloto/crm/mensajes.tsx")
  assert.equal(resolveAuditTarget("auditoria de la sala de agentes")?.path, "components/copiloto/agent-workspace.tsx")
  assert.equal(resolveAuditTarget("inventario de ajustes")?.path, "components/copiloto/crm/ajustes.tsx")
  assert.equal(resolveAuditTarget("audita components/copiloto/crm/mensajes.tsx")?.path, "components/copiloto/crm/mensajes.tsx")
  assert.equal(resolveAuditTarget("Hi"), null)
})

test("§257 precarga completa de mensajes.tsx: evidencia sin huecos + inventario real", () => {
  const content = readFileSync(new URL("../components/copiloto/crm/mensajes.tsx", import.meta.url), "utf8")
  const total = content.split("\n").length
  const ev = auditRangeEvidence(content, "components/copiloto/crm/mensajes.tsx")
  assert.match(ev, /preloaded COMPLETE/)
  assert.match(ev, new RegExp(`of ${total} · nextStartLine=null`))
  assert.ok(ev.startsWith("SERVER EVIDENCE §257: components/copiloto/crm/mensajes.tsx preloaded COMPLETE by line ranges 1–"))
  const inv = extractFileInventory(content, "components/copiloto/crm/mensajes.tsx")
  assert.match(inv, /120839 bytes/)
  assert.match(inv, /Components\/functions \(\d+\)/)
  assert.match(inv, /Buttons <button> \(\d+\)/)
  assert.ok(inv.length < 9000, `inventario cabe en el turno: ${inv.length}`)
})

test("§257 respuestas de la ronda fallida se rechazan por incoherentes", () => {
  const target = resolveAuditTarget(ORDEN)!
  const total = readFileSync(new URL("../components/copiloto/crm/mensajes.tsx", import.meta.url), "utf8").split("\n").length
  // Gemini/Claude: otro archivo.
  const otro = auditReplyProblems("Leí components/copiloto/crm/ajustes.tsx líneas 1–226. Hecho: x. No hecho: y. Defectos: z. Corrección: a. Verificación: b. Sugerencias: c. " + "x".repeat(400), target, total)
  assert.ok(otro.some((p) => p.includes("another file")), otro.join(";"))
  // ChatGPT: afirma completo en 197 líneas, falso.
  const falso = auditReplyProblems("Leí components/copiloto/crm/mensajes.tsx completo líneas 1–197, sin defectos. Hecho: todo. No hecho: nada. Defectos: ninguno. Corrección: ninguna. Verificación: ok. Sugerencias: ninguna. " + "x".repeat(400), target, total)
  assert.ok(falso.some((p) => p.includes("claims a complete read")), falso.join(";"))
  // Genérica / repetida corta.
  assert.ok(auditReplyProblems("Hi Miguel. Aquí estoy. Dime qué necesitas ahora.", target, total).length > 0)
  // Concreta y coherente: pasa.
  const buena = [
    `Inventario de ${target.path} (${total} líneas, precargado completo por rangos).`,
    "Pantalla/funciones/botones/lógica: bandeja, detalle, chips de entrega.",
    "Hecho: lectura completa con evidencia de tramos del servidor.",
    "No hecho: corrección del chip pendiente de palabra de Miguel.",
    "Defectos: sending sin claim pinta SENDING para siempre; causa: guard solo sms_transport.",
    "Corrección: condición de stale tras 5 minutos sin claim.",
    "Verificación: suite verde y prueba en teléfono.",
    "Sugerencias: dividir el archivo en módulos.",
    "x".repeat(300),
  ].join("\n")
  assert.deepEqual(auditReplyProblems(buena, target, total), [])
})

test("§257 ruta y ejecutor traen precarga, rechazo de otro archivo y bloqueo exacto", () => {
  const route = readFileSync(new URL("../app/api/ai-chat/route.ts", import.meta.url), "utf8")
  assert.match(route, /preloadAuditTarget/)
  assert.match(route, /REJECTED repo_read/)
  assert.match(route, /EXACT BLOCKER \(§257\)/)
  const executor = readFileSync(new URL("../lib/crm/full-tool-executor.ts", import.meta.url), "utf8")
  assert.match(executor, /export async function preloadAuditTarget/)
  assert.match(executor, /auditRangeEvidence/)
})

test("§257 canal manda: aviso línea colapsable y Meta con deadline/causa", () => {
  const ws = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
  assert.match(ws, /<details className="shrink-0 px-3 pt-1\.5/)
  assert.match(ws, /cursor-pointer truncate/)
  assert.doesNotMatch(ws, /max-h-\[15dvh\] min-h-0 shrink space-y-1\.5 overflow-y-auto px-3 pt-2/)
  assert.match(ws, /no response from its provider in 60000 ms/)
  assert.match(ws, /Did not respond: " \+ failures\.join/)
  assert.doesNotMatch(ws, /quedó marcado como colgado en el panel de progreso/)
})

test("§257 cuadrito fijo de quién trabaja: altura constante, sin rejuego", () => {
  const ws = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
  assert.match(ws, /min-h-\[54px\] max-h-\[110px\] overflow-y-auto rounded-xl/) // §274: cada agente trabajando por nombre, scroll dentro de la cajita
  assert.match(ws, /Nobody working — waiting for your message/)
  assert.doesNotMatch(ws, /Cuadritos en vivo por agente/)
  assert.doesNotMatch(ws, /MOVIMIENTO EN VIVO/)
  assert.match(ws, /h-7 truncate rounded-lg bg-slate-50/)
  // §259 (foto Miguel 2026-12-14 07:04 EST): el cuadrito NO puede
  // vivir dentro del scroll antes de los mensajes — al bajar al
  // final quedaba fuera de pantalla y en reposo no se veía. Va
  // fijo tras el cierre del scroll (bottomRef) y antes del
  // composer (Write a message), siempre visible.
  const boxAt = ws.indexOf('min-h-[54px] max-h-[110px] overflow-y-auto')
  assert.ok(boxAt > ws.indexOf('ref={bottomRef}'), "cuadrito fuera del scroll")
  assert.ok(boxAt < ws.indexOf('aria-label="Write a message"'), "cuadrito sobre el composer")
  assert.match(ws, /§259 cuadrito FIJO de quién trabaja/)
})
