import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import { mergeThreadMessages } from "../lib/crm/sala-message-merge.ts"

// §273 (Miguel, 2026-12-15 11:49-11:50 EST): chat como WhatsApp — cada
// mensaje de cada agente queda fijo, identificado, en orden, guardado
// mientras Miguel no borre el chat; nada se mueve ni desaparece.
test("dos agentes responden, cerrar/reabrir: ambos siguen identificados en orden", () => {
  const local = [
    { id: "m1", role: "user", agentName: "You", content: "Revisen el scanner" },
    { id: "m2", role: "assistant", agentId: "deepseek", agentName: "DeepSeek", content: "Revisado." },
  ]
  const cloud = [
    ...local,
    { id: "m3", role: "assistant", agentId: "anthropic", agentName: "Claude", content: "De acuerdo." },
  ]
  const reopened = mergeThreadMessages(local, cloud)
  assert.deepEqual(reopened.map((m) => m.id), ["m1", "m2", "m3"])
  assert.deepEqual(reopened.map((m) => m.agentName), ["You", "DeepSeek", "Claude"])
  // Reabrir otra vez con copia vieja no borra ni mueve nada.
  assert.deepEqual(mergeThreadMessages(reopened, local).map((m) => m.id), ["m1", "m2", "m3"])
})

test("ningún mensaje desaparece por cantidad: sin corte a 600", () => {
  const many = Array.from({ length: 900 }, (_, i) => ({ id: `m${i}`, agentName: i % 2 ? "Claude" : "DeepSeek", content: `msg ${i}` }))
  const merged = mergeThreadMessages(many.slice(0, 450), many)
  assert.equal(merged.length, 900)
  assert.equal(merged[0].id, "m0")
  assert.equal(merged[899].id, "m899")
})

test("inventario WhatsApp: burbuja ancha sin bolita, nombre dentro, letra grande, caja fija, micrófono y +", () => {
  const sala = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
  assert.ok(sala.includes("w-full max-w-full"), "burbuja edge-to-edge")
  assert.ok(sala.includes("18 * fontScale"), "letra grande 18px con A-/A+")
  assert.ok(sala.includes("h-[54px]"), "caja de trabajo pequeña fija 54px")
  assert.ok(sala.includes('aria-label="Add photo or file"'), "botón + foto/archivo")
  assert.ok(sala.includes("Start voice input"), "micrófono dicta")
  assert.ok(sala.includes("Search Historical"), "búsqueda de temas legible")
  assert.ok(sala.includes("New topic"), "temas nuevos")
  assert.ok(sala.includes("Topic memo"), "memo del tema")
  assert.ok(sala.includes("Test active agents (real ms + model)"), "prueba agentes con ms y modelo reales")
  assert.ok(sala.includes("Not available — not tested"), "sin API/apagado se declara, nunca éxito simulado")
  assert.ok(sala.includes("ACTIVATE") && sala.includes("FULL") && sala.includes("toggleMasterAll"), "ACTIVATE, FULL y master")
})

test("Sala en inglés: sin textos en español en la pantalla", () => {
  const sala = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
  for (const bad of ['"configurado"', "> Volver<", "Decisiones:", "Pendientes:", "En tiempo real", "Estado de llaves"]) {
    assert.ok(!sala.includes(bad), `sin «${bad}»`)
  }
})
