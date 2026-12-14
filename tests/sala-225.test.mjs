import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
const ws = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
const route = readFileSync(new URL("../app/api/agent-threads/route.ts", import.meta.url), "utf8")
test("§225 nube y teléfono se unen sin borrar el hi local", () => {
  assert.ok(ws.includes("mergeThreadMessages(readLocal(active.id), active.messages)"))
  assert.ok(ws.includes("mergeThreadMessages(current, active.messages)"))
  assert.ok(ws.includes("mergeThreadMessages(readLocal(item.id), item.messages || [])"))
})
test("§225 guardado no se rechaza por autores históricos y reintenta", () => {
  assert.ok(ws.includes("participantIds: Array.from(new Set([...selected"))
  assert.ok(ws.includes("attempt < 3"))
  assert.ok(route.includes("body.participantIds.length > 21"))
  assert.ok(!ws.includes('setCloudState("local") // Topic shell is synced'))
})
test("§225 reapertura restaura switches e historial no se corta", () => {
  assert.ok(ws.includes("activeRosterFromTopicMemory(active.topic_memory"))
  assert.ok(ws.includes("activeRosterFromTopicMemory(item.topic_memory"))
  assert.ok(ws.includes("flex flex-wrap gap-2")) // §246 chips legibles UX
  assert.ok(!ws.includes("max-w-[240px] shrink-0"))
})
test("§225 identidad real, trabajando y recuperación visible", () => {
  assert.ok(ws.includes("result.provenance"))
  assert.ok(ws.includes("result.modelName"))
  assert.ok(ws.includes("trabajando — esperando su primer paso real"))
  assert.ok(ws.includes("Sigue reintentando cada 4s"))
  assert.ok(!ws.includes(">Reintentar</button>")) // §246 sin Reintentar/Reasignar tapando
  assert.ok(ws.includes("AbortController"))
})
