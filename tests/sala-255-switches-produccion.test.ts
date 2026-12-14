import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { FULL_ACCESS_TOOLS, LEGACY_FULL_ACCESS_TOOLS, fullAccessOn, fullGrantFallbackKeys, isToolKeyConstraintError } from "../lib/crm/agent-grants.ts"

const prodError = { code: "23514", message: 'new row for relation "agent_tool_permissions" violates check constraint "agent_tool_permissions_tool_key_check"' }

test("§255 producción: el check viejo de tool_key se reconoce y cae a legacy", () => {
  assert.equal(isToolKeyConstraintError(prodError), true)
  assert.deepEqual(fullGrantFallbackKeys([...FULL_ACCESS_TOOLS], prodError), [...LEGACY_FULL_ACCESS_TOOLS])
  assert.equal(fullGrantFallbackKeys(["github.read"], prodError), null)
  assert.equal(fullGrantFallbackKeys([...FULL_ACCESS_TOOLS], { code: "42501", message: "permission denied" }), null)
})

test("§255 estado mixto real: unos ON que no apagan, otros OFF que no prenden", () => {
  // Estado como el de producción 22:16: solo filas legacy guardadas.
  const rows = (agent: string, enabled: boolean, at: string) =>
    LEGACY_FULL_ACCESS_TOOLS.map((tool_key) => ({ agent_id: agent, tool_key, enabled, access_level: tool_key === "github.write" ? "write" : "read", approval_required: false, updated_at: at }))
  let state = [...rows("deepseek", true, "2026-12-13T20:21:00Z"), ...rows("meta", false, "2026-12-13T20:21:00Z")]
  assert.equal(fullAccessOn(state, "deepseek"), true)
  assert.equal(fullAccessOn(state, "meta"), false)
  // Toque de Miguel con fallback legacy: apaga DeepSeek, prende Meta.
  state = [...state, ...rows("deepseek", false, "2026-12-14T03:20:00Z"), ...rows("meta", true, "2026-12-14T03:20:00Z")]
  assert.equal(fullAccessOn(state, "deepseek"), false)
  assert.equal(fullAccessOn(state, "meta"), true)
})

test("§255 roster: la ronda no encoge activeAgentIds y los guardados van en cola", () => {
  const src = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
  assert.doesNotMatch(src, /saveCloud\(threadId, activeIds,/)
  assert.match(src, /cloudQueueRef/)
  assert.match(src, /participantsRef\.current = next/)
  assert.doesNotMatch(src, /\[\.\.\.participantsRef\.current, "muse"/)
  // La app abierta recibe el deployment nuevo sin reabrir.
  assert.match(src, /setInterval\(\(\) => \{ if \(!document\.hidden\) void check\(\) \}, 60000\)/)
})

test("§255 ruta FULL: reintenta legacy en el mismo toque", () => {
  const route = readFileSync(new URL("../app/api/agent-tool-permissions/route.ts", import.meta.url), "utf8")
  assert.match(route, /fullGrantFallbackKeys\(toolKeys, error\)/)
  assert.match(route, /legacyFallback/)
})
