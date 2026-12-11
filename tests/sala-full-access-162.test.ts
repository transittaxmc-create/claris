// §162 — un switch FULL por agente (los 20), pantalla grande y estable.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { FULL_ACCESS_TOOLS, GRANT_AGENTS, fullAccessOn } from "../lib/crm/agent-grants.ts"

const AGENTS = ["muse","deepseek","openai","anthropic","gemini","xai","openrouter","zai","groq","cloudflare","antigravity","siliconflow","mistral","cohere","pollinations","scaleway","alibaba","requesty","vercel-gateway","netmind"]
const rowsFor = (agent: string, enabled = true) =>
  FULL_ACCESS_TOOLS.map((tool_key) => ({
    agent_id: agent, tool_key, enabled,
    access_level: tool_key === "github.write" ? "write" : "read",
    approval_required: false,
  }))

test("§162 los 20 agentes de la Sala pueden recibir el switch FULL", () => {
  assert.equal(AGENTS.length, 20)
  for (const a of AGENTS) assert.ok(GRANT_AGENTS.has(a), a)
})

test("§162 FULL enciende las cuatro herramientas; parcial no es FULL", () => {
  assert.deepEqual([...FULL_ACCESS_TOOLS], ["github.write","github.read","vercel.deployments.read","supabase.schema.read"])
  for (const a of AGENTS) {
    assert.equal(fullAccessOn(rowsFor(a), a), true, a)
    assert.equal(fullAccessOn(rowsFor(a).slice(0, 3), a), false, a + " parcial")
    assert.equal(fullAccessOn(rowsFor(a, false), a), false, a + " apagado")
    assert.equal(fullAccessOn(rowsFor(a), "openai" === a ? "gemini" : "openai"), false, a + " no presta")
  }
})

test("§162 cableado: ruta full.access, UI un switch todos, lectura con escritura", () => {
  const route = readFileSync(new URL("../app/api/agent-tool-permissions/route.ts", import.meta.url), "utf8")
  assert.match(route, /toolKey === "full\.access"/)
  assert.match(route, /FULL_ACCESS_TOOLS/)
  const ui = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
  assert.match(ui, /PROVIDER_IDS\.map\(\(agentId\)/)
  assert.match(ui, /FULL access for/)
  assert.doesNotMatch(ui, /Enable project access/)
  assert.doesNotMatch(ui, /Per-agent read permissions/)
  const svc = readFileSync(new URL("../lib/crm/service-keys.ts", import.meta.url), "utf8")
  assert.match(svc, /if \(canWrite\) \{[\s\S]*allowed\.add\("github\.read"\)/)
})

test("§162 pantalla grande y estable: 19px, sin scroll suave que salte", () => {
  const ui = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
  assert.match(ui, /text-\[19px\] leading-8/)
  assert.doesNotMatch(ui, /behavior: "smooth"/)
})
