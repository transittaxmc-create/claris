/**
 * §148 — GRANTS POR AGENTE (§122): el grant guardado manda.
 * Ejecutar: npx tsx --test tests/grants-148.test.ts
 */
import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
import {
  allowedToolsFor,
  grantAllows,
  isSalaSqlPendingError,
  SALA_SQL_PENDING_MESSAGE,
} from "../lib/crm/agent-grants.ts"

const row = (agent_id: string, tool_key: string, extra: Record<string, unknown> = {}) => ({
  agent_id,
  tool_key,
  access_level: "read",
  enabled: true,
  approval_required: false,
  ...extra,
})

test("grant habilitado autoriza a ese agente y esa herramienta", () => {
  const rows = [row("gemini", "github.read")]
  assert.equal(grantAllows(rows, "gemini", "github.read"), true)
  assert.deepEqual([...allowedToolsFor(rows, "gemini")], ["github.read"])
})

test("sin grant no hay acceso; el grant de otro agente no presta", () => {
  const rows = [row("gemini", "github.read"), row("openai", "vercel.deployments.read")]
  assert.equal(grantAllows(rows, "deepseek", "github.read"), false)
  assert.equal(grantAllows(rows, "gemini", "vercel.deployments.read"), false)
  assert.equal(allowedToolsFor(rows, "deepseek").size, 0)
  assert.equal(allowedToolsFor([], "gemini").size, 0)
})

test("grant apagado, no-lectura o esperando aprobación no autoriza", () => {
  assert.equal(grantAllows([row("gemini", "github.read", { enabled: false })], "gemini", "github.read"), false)
  assert.equal(grantAllows([row("gemini", "github.read", { access_level: "write" })], "gemini", "github.read"), false)
  assert.equal(grantAllows([row("gemini", "github.read", { approval_required: true })], "gemini", "github.read"), false)
})

test("el check viejo de la base se reconoce como SQL pendiente", () => {
  assert.equal(isSalaSqlPendingError({ code: "23514", message: 'violates check constraint "agent_threads_participants_allowed"' }), true)
  assert.equal(isSalaSqlPendingError({ code: "23514", message: 'violates check constraint "agent_tool_permissions_agent_id_check"' }), true)
  assert.equal(isSalaSqlPendingError({ code: "23514", message: "participant_ids check" }), true)
  assert.equal(isSalaSqlPendingError({ code: "42501", message: "permission denied" }), false)
  assert.equal(isSalaSqlPendingError(null), false)
  assert.match(SALA_SQL_PENDING_MESSAGE, /20261208_agent_threads_allow_all_agents\.sql/)
  assert.match(SALA_SQL_PENDING_MESSAGE, /Nothing was granted/)
})

test("cableado: ruta nombra sala_sql_pending, servicio filtra por grant, pantalla avisa", () => {
  const route = readFileSync("app/api/agent-tool-permissions/route.ts", "utf8")
  assert.match(route, /sala_sql_pending/)
  assert.match(route, /isSalaSqlPendingError/)
  const service = readFileSync("lib/crm/service-keys.ts", "utf8")
  assert.match(service, /allowedToolsFor\(grants \|\| \[\], agentId\)/)
  const ui = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  assert.match(ui, /sala_sql_pending/)
  assert.match(ui, /20261208_agent_threads_allow_all_agents\.sql/)
})
