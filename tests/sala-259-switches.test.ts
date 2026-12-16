import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { GRANT_AGENTS, fullAccessOn, salaFullSwitchRows } from "../lib/crm/agent-grants.ts"

// Estado REAL de producción leído 2026-12-14 07:15 EST: 14 agentes con
// filas FULL en la tabla; meta/pollinations/scaleway/alibaba/requesty/
// vercel-gateway/netmind con CERO filas (check viejo de agent_id).
const PROD_TABLE_AGENTS = ["muse","openai","anthropic","gemini","deepseek","xai","openrouter","zai","groq","cloudflare","antigravity","siliconflow","mistral","cohere"]
const ALL = [...GRANT_AGENTS]

test("§259 los 21 agentes existen y el FULL de Meta prende sin filas en la tabla", () => {
  assert.equal(ALL.length, 22) // §278 Ollama
  assert.ok(!PROD_TABLE_AGENTS.includes("meta"))
  const vehicle = JSON.parse(JSON.stringify({ salaFullSwitches: { meta: { enabled: true, at: "2026-12-14T12:15:00Z" } } }))
  const rows = salaFullSwitchRows(vehicle.salaFullSwitches) // persistencia cerrar/reabrir = releer el JSON guardado
  assert.equal(fullAccessOn(rows, "meta"), true)
  const off = salaFullSwitchRows({ meta: { enabled: false, at: "2026-12-14T12:16:00Z" } })
  assert.equal(fullAccessOn([...rows, ...off], "meta"), false)
})

test("§259 maestro: encender todos y apagar todos, agente por agente", () => {
  for (const enabled of [true, false]) {
    const store = Object.fromEntries(ALL.map((id) => [id, { enabled, at: "2026-12-14T12:15:00Z" }]))
    const rows = salaFullSwitchRows(JSON.parse(JSON.stringify(store)))
    for (const id of ALL) assert.equal(fullAccessOn(rows, id), enabled, id)
  }
})

test("§259 el ejecutor y la ruta leen el guardado del servidor; maestro toca los 42", () => {
  const executor = readFileSync(new URL("../lib/crm/full-tool-executor.ts", import.meta.url), "utf8")
  assert.match(executor, /readFullSwitchRows/)
  const route = readFileSync(new URL("../app/api/agent-tool-permissions/route.ts", import.meta.url), "utf8")
  assert.match(route, /writeFullSwitches/)
  assert.match(route, /agentIds\.length > 1/)
  const ui = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
  assert.match(ui, /toggleMasterAll/)
  assert.match(ui, /agentIds: PROVIDER_IDS/)
  assert.match(ui, /Turn all off/)
  assert.match(ui, /Turn all on/)
})
