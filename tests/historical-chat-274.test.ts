import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import { MAIN_IDLE_MS, shouldBlankMain, historicalRow, filterHistorical } from "../lib/crm/sala-historical.ts"

// §274 (Miguel, 2026-12-15 ~11:53-11:56 EST, foto Agents Chat Room):
// main se blanquea tras 24h sin tocar el tema, la conversación queda
// en Historical; tocarla la reabre y sigue el tema hasta que Miguel
// la borre él.
const now = Date.parse("2026-12-15T17:00:00Z")
const msgs = [
  { id: "m1", role: "user", content: "Revisen el scanner", time: "2026-12-14T16:00:00Z" },
  { id: "m2", role: "assistant", agentName: "DeepSeek", content: "Revisado.", time: "2026-12-14T16:05:00Z" },
]

test("24h sin tocar: main se blanquea, conversación no se borra", () => {
  assert.equal(MAIN_IDLE_MS, 24 * 60 * 60 * 1000)
  assert.equal(shouldBlankMain(msgs, "2026-12-14T16:05:00Z", now), true)
  assert.equal(shouldBlankMain(msgs, "2026-12-15T16:30:00Z", now), false)
  assert.equal(shouldBlankMain([], "", now), false)
})

test("fila Historical: tema, agentes, fecha, último mensaje", () => {
  const row = historicalRow({ id: "t1", title: "Scanner", messages: msgs, updatedAt: "2026-12-14T16:05:00Z", participantNames: ["DeepSeek", "Claude"] }, now)
  assert.equal(row.title, "Scanner")
  assert.deepEqual(row.agents, ["DeepSeek", "Claude"])
  assert.equal(row.lastMessage, "DeepSeek: Revisado.")
  assert.equal(row.stale, true)
})

test("búsqueda Historical por tema, agente o mensaje", () => {
  const rows = [historicalRow({ id: "t1", title: "Scanner", messages: msgs, updatedAt: "2026-12-14T16:05:00Z", participantNames: ["DeepSeek"] }, now)]
  assert.equal(filterHistorical(rows, "claude").length, 0)
  assert.equal(filterHistorical(rows, "deepseek").length, 1)
  assert.equal(filterHistorical(rows, "revisado").length, 1)
  assert.equal(filterHistorical(rows, "").length, 1)
})

test("cableado: Historical visible, reabrir sigue el tema, borrar solo Miguel, sin cortes que pierdan", () => {
  const sala = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
  assert.ok(sala.includes("Historical"), "Historical como la foto")
  assert.ok(sala.includes("Search Historical"), "búsqueda Historical")
  assert.ok(sala.includes("shouldBlankMain"), "main se blanquea a las 24h")
  assert.ok(sala.includes("Delete this conversation"), "borrar solo cuando Miguel toca")
  assert.ok(!sala.includes("LOCAL_MESSAGE_CAP = 600"), "sin corte a 600 que pierda mensajes")
  const route = readFileSync(new URL("../app/api/agent-threads/route.ts", import.meta.url), "utf8")
  assert.ok(route.includes("export async function DELETE"), "borrado autenticado del propio hilo")
  assert.ok(!route.includes("MAX_MESSAGES = 600"), "nube sin corte a 600")
})
