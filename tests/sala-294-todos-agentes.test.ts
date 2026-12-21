// §294 Miguel 2026-12-21: TODOS los agentes, ACTIVE vs INACTIVE.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { ALL_SALA_AGENTS, GRANT_AGENTS, agentActiveState, fullAccessOn, isFullAgentId, salaFullSwitchRows } from "../lib/crm/agent-grants.ts"
import { isAuditReadablePath } from "../lib/crm/agent-full-tools.ts"

assert.equal(ALL_SALA_AGENTS.length, 22)
assert.equal(GRANT_AGENTS.size, 22)
for (const [id, name, model] of ALL_SALA_AGENTS) {
  assert.ok(GRANT_AGENTS.has(id), id); assert.ok(name && model, id)
  const on = salaFullSwitchRows({ [id]: { enabled: true, at: "2026-12-21T20:00:00Z" } })
  assert.equal(fullAccessOn(on, id), true, id + " ON")
  const off = salaFullSwitchRows(JSON.parse(JSON.stringify({ [id]: { enabled: false, at: "2026-12-21T20:01:00Z" } })))
  assert.equal(fullAccessOn([...on, ...off], id), false, id + " OFF persiste")
  assert.equal(fullAccessOn(on, id === "meta" ? "deepseek" : "meta"), false, id + " no presta")
}
// custom Settings agents: mismo switch, id dinámico
assert.ok(isFullAgentId("custom:abc-123")); assert.ok(!isFullAgentId("custom:../x")); assert.ok(!isFullAgentId("chavez"))
const con = salaFullSwitchRows({ "custom:abc-123": { enabled: true, at: "2026-12-21T20:00:00Z" } })
assert.equal(fullAccessOn(con, "custom:abc-123"), true)
// ACTIVE solo configurado + ACTIVATE de Miguel; inactive sin acceso
assert.equal(agentActiveState(true, true), "ACTIVE")
assert.equal(agentActiveState(true, false), "INACTIVE")
assert.equal(agentActiveState(false, true), "INACTIVE")
assert.equal(agentActiveState(false, false), "INACTIVE")
// repo_read mensajes sí, .env no, para todo agente (allowlist única)
assert.ok(isAuditReadablePath("components/copiloto/crm/mensajes.tsx"))
assert.ok(!isAuditReadablePath(".env"))
const exec = readFileSync(new URL("../lib/crm/full-tool-executor.ts", import.meta.url), "utf8")
assert.match(exec, /activeAgentIds[\s\S]*channelAgentId/, "ACTIVE roster manda en executor")
const health = readFileSync(new URL("../app/api/agents/health/route.ts", import.meta.url), "utf8")
assert.match(health, /custom:/); assert.match(health, /fullProof\(provider, body\)/)
const ajustes = readFileSync(new URL("../components/copiloto/crm/ajustes.tsx", import.meta.url), "utf8")
assert.match(ajustes, /FULL ON/); assert.match(ajustes, /toggleCustomFull/)
console.log("sala-294 todos agentes: 22 + custom, ACTIVE/INACTIVE, toggle ON/OFF OK")
