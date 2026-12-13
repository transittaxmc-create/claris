// §233 — ACTIVATE abre/persiste; FULL limitado bajo autorización exacta.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { activeRosterFromTopicMemory, agentCanToggleActivate, toggleRoster } from "../lib/crm/sala-switches.ts"
import { appendAgentAudit, sanitizeAgentAudit } from "../lib/crm/agent-audit.ts"
import { parseOwnerActionApprovals } from "../lib/crm/agent-action-authorization.ts"

const ALLOWED = ["muse", "deepseek", "openai", "gemini"]
test("§233 roster ACTIVATE se restaura del tema, sin inventar agentes", () => {
  assert.deepEqual(activeRosterFromTopicMemory({ activeAgentIds: ["muse", "muse", "bogus", 7] }, ALLOWED), ["muse"])
  assert.deepEqual(activeRosterFromTopicMemory({}, ALLOWED), [])
  assert.deepEqual(toggleRoster([], "muse"), ["muse"])
  assert.deepEqual(toggleRoster(["muse"], "muse"), [])
})
test("§233 Amani activa sin llave; apagar siempre; sin llave no enciende", () => {
  assert.equal(agentCanToggleActivate("muse", false, false), true)
  assert.equal(agentCanToggleActivate("deepseek", false, true), true)
  assert.equal(agentCanToggleActivate("deepseek", false, false), false)
  assert.equal(agentCanToggleActivate("deepseek", true, false), true)
})
test("§233 FULL exige línea exacta de Miguel para ese agente y archivo", () => {
  assert.deepEqual(parseOwnerActionApprovals("hazlo\nAUTORIZO AGENTE deepseek PARA github_write_file EN lib/x.ts", "deepseek"), [{ agentId: "deepseek", target: "lib/x.ts" }])
  assert.deepEqual(parseOwnerActionApprovals("AUTORIZO AGENTE deepseek PARA github_write_file EN lib/x.ts", "openai"), [])
  assert.deepEqual(parseOwnerActionApprovals("tienes permiso full, haz lo que quieras", "deepseek"), [])
})
test("§233 auditoría ordena y descarta basura", () => {
  const list = appendAgentAudit([{ at: "2026-12-13T16:05:00Z", agent: "muse", kind: "denied", text: "x" }], [{ at: "2026-12-13T16:00:00Z", agent: "muse", kind: "read", text: "y" }])
  assert.deepEqual(list.map((e) => e.kind), ["read", "denied"])
  assert.deepEqual(sanitizeAgentAudit([null, "junk"]), [])
})
test("§233 cableado: mismo roster, persistencia, master, audit, SQL, manual", () => {
  const ui = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
  assert.match(ui, /activeAgentIds/)
  assert.match(ui, /agentCanToggleActivate/)
  assert.match(ui, /Master service switch/)
  assert.match(ui, /Who did what — agent audit/)
  assert.match(ui, /AbortSignal\.timeout\(15000\)/)
  const svc = readFileSync(new URL("../lib/crm/service-keys.ts", import.meta.url), "utf8")
  assert.match(svc, /recordAgentAudit/)
  assert.match(svc, /grantThreadId/)
  const sql = readFileSync(new URL("../supabase/migrations/20261213180000_sala233_agent_authorization.sql", import.meta.url), "utf8")
  assert.match(sql, /consume_agent_action_authorization/)
  assert.match(sql, /agent_action_authorizations/)
  const manual = readFileSync(new URL("../components/copiloto/how-it-works-screen.tsx", import.meta.url), "utf8")
  assert.match(manual, /§233 SWITCHES QUE ABREN Y PERSISTEN/)
})
