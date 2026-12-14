// §250 (Miguel 2026-12-13 20:46 EST): «Hi» en hilo largo falló con
// «Invalid or oversized conversation». Nunca rechazar un mensaje
// corto por historial/memo largo: recortar contexto a ≤6.000.
// Ejecutar: node --experimental-strip-types --test tests/sala-250-contexto.test.ts
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { trimSalaConversation, SALA_FAST_CONTEXT_BUDGET } from "../lib/crm/sala-context.ts"

const total = (ms: Array<{ content: string }>) => ms.reduce((t, m) => t + m.content.length, 0)

test("§250 hilo enorme + «Hi»: no rechaza, recorta a ≤6000 y conserva el mensaje actual", () => {
  const context = "[BRIEF]\nDecisiones:\n- usar FULL\nPendientes:\n- probar en teléfono\n" + "historial viejo ".repeat(3000) + "\nMiguel: último tema antes del Hi"
  const out = trimSalaConversation([
    { role: "user", content: context },
    { role: "user", content: "Hi" },
  ])
  assert.ok(total(out) <= SALA_FAST_CONTEXT_BUDGET, `total ${total(out)}`)
  assert.equal(out[out.length - 1].content, "Hi")
  assert.ok(out[0].content.includes("Decisiones:"), "decisiones conservadas")
  assert.ok(out[0].content.includes("Pendientes:"), "pendientes conservados")
  assert.ok(out[0].content.includes("último tema antes del Hi"), "cola reciente conservada")
})

test("§250 muchos mensajes: caen los viejos, quedan los recientes y el actual", () => {
  const msgs = Array.from({ length: 200 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `mensaje ${i} ` + "x".repeat(500) }))
  msgs.push({ role: "user", content: "Hi" })
  const out = trimSalaConversation(msgs)
  assert.ok(total(out) <= SALA_FAST_CONTEXT_BUDGET)
  assert.equal(out[out.length - 1].content, "Hi")
  assert.ok(out.some((m) => m.content.includes("mensaje 199")), "reciente conservado")
  assert.ok(!out.some((m) => m.content.startsWith("mensaje 50 ")), "viejo recortado")
})

test("§250 mensaje actual largo no se rechaza y el total respeta el presupuesto", () => {
  const out = trimSalaConversation([{ role: "user", content: "instrucción ".repeat(3000) }])
  assert.ok(total(out) <= SALA_FAST_CONTEXT_BUDGET)
  assert.ok(out[0].content.includes("instrucción"))
})

test("§250 servidor recorta en vez de rechazar (todos los agentes)", () => {
  const route = readFileSync(new URL("../app/api/ai-chat/route.ts", import.meta.url), "utf8")
  assert.ok(route.includes("trimSalaConversation"), "route usa el recorte")
  assert.ok(!route.includes("messages.length > 80"), "sin rechazo por cantidad")
  assert.ok(!route.includes("m.content.length > 12000"), "sin rechazo por mensaje largo")
  assert.ok(!route.includes("> 120000"), "sin rechazo por total")
})
