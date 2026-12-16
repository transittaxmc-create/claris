// §278B (Miguel 2026-12-16 08:03 EST): Ollama igual que los demás —
// switches ACTIVATE/FULL/master funcionan y persisten; diseño visible.
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8")
const workspace = read("components/copiloto/agent-workspace.tsx")
const perms = read("app/api/agent-tool-permissions/route.ts")
const threads = read("app/api/agent-threads/route.ts")
const grants = read("lib/crm/agent-grants.ts")
const hiw = read("components/copiloto/how-it-works-screen.tsx")

test("FULL individual guarda en servidor ANTES del check de participantes", () => {
  const saveAt = perms.indexOf("const vehicleSaved = toolKey")
  const threadAt = perms.indexOf('let { data: thread }')
  assert.ok(saveAt > 0 && threadAt > saveAt, "writeFullSwitches va primero")
  assert.match(perms, /if \(vehicleSaved\) return serverSavedReply\(\)/)
  assert.equal((perms.match(/if \(vehicleSaved\) return serverSavedReply\(\)/g) || []).length, 2)
})

test("ACTIVATE persiste roster con ollama vía topic_memory (fallback legacy)", () => {
  assert.match(threads, /activeAgentIds: participants/)
  assert.match(workspace, /topicMemory\.activeAgentIds = \[\.\.\.new Set\(selected\)\]/)
  assert.match(workspace, /"ollama"\]/) // PROVIDER_IDS
})

test("master cuenta todos los agentes incluido ollama, sin 21 fijo", () => {
  assert.doesNotMatch(workspace, /for the 21 agents/)
  assert.doesNotMatch(workspace, /FULL for all 21/)
  assert.match(workspace, /PROVIDER_IDS\.length \+ " agents/)
  assert.match(workspace, /agentIds: PROVIDER_IDS/)
})

test("diseño: nombre de Ollama visible, mismo switch que los demás", () => {
  assert.doesNotMatch(workspace, /ollama: "#FFFFFF"/)
  assert.match(workspace, /ollama: "#334155"/)
  assert.match(workspace, /aria-label=\{"ACTIVATE " \+ agent\.name/)
  assert.match(workspace, /aria-label=\{"PERMISSIONS FULL for " \+ agent\.name/)
})

test("grants y ejecutor respetan la fila servidor de ollama", () => {
  assert.match(grants, /"meta", "ollama"/)
  assert.match(grants, /salaFullSwitchRows/)
  const executor = read("lib/crm/full-tool-executor.ts")
  assert.match(executor, /readFullSwitchRows/)
})

test("vecinos intactos y manual §278B", () => {
  for (const id of ["deepseek", "anthropic", "meta", "alibaba", "ollama"]) {
    assert.ok(workspace.includes(`"${id}"`), id)
    assert.ok(grants.includes(`"${id}"`), id + " grants")
  }
  assert.match(hiw, /§278B OLLAMA SWITCHES SAME AS THE OTHERS/)
})
