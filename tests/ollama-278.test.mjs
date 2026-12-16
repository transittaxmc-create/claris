// §278 OLLAMA CLOUD (Miguel, 2026-12-16 07:14 EST): agente 22 con
// ACTIVATE/FULL, identidad propia firmada Ollama + modelo real,
// campo seguro en Settings validado contra la lista oficial,
// selector dinámico /api/tags, modelo elegido persistido y usado
// por Sala y Test active agents, 402 exacto sin culpar la llave,
// y el personalizado «Ollama» ya guardado reconocido sin re-pegar.
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8")
const keys = read("lib/crm/agent-keys.ts")
const identity = read("lib/crm/agent-identity.ts")
const settings = read("app/api/crm/settings/agents/route.ts")
const ajustes = read("components/copiloto/crm/ajustes.tsx")
const workspace = read("components/copiloto/agent-workspace.tsx")
const aiChat = read("app/api/ai-chat/route.ts")
const health = read("app/api/agents/health/route.ts")
const grants = read("lib/crm/agent-grants.ts")
const threads = read("app/api/agent-threads/route.ts")
const gateway = read("lib/crm/gateway-channel.ts")
const bridge = read("app/api/agents/sala-bridge/route.ts")
const hiw = read("components/copiloto/how-it-works-screen.tsx")
const migration = read("supabase/migrations/20261216073000_sala278_ollama.sql")

test("default model is the direct ollama.com name, no -cloud suffix", () => {
  assert.match(keys, /OLLAMA_DEFAULT_MODEL = "deepseek-v4\.1-flash:1214"/)
  assert.doesNotMatch(keys, /deepseek-v4\.1-flash:1214-cloud/)
})

test("identity: Ollama signs as Ollama, never DeepSeek", () => {
  assert.match(identity, /ollama: \{ name: "Ollama", provider: "Ollama Cloud" \}/)
  assert.match(aiChat, /OLLAMA_SYSTEM_PROMPT/)
  assert.match(aiChat, /never DeepSeek the agent/)
  assert.match(aiChat, /signSuffix: "Ollama"/)
})

test("key resolution: built-in field, custom «Ollama» alias, env fallback", () => {
  assert.match(keys, /ollama: "ollama",/)
  assert.match(keys, /OLLAMA_API_KEY/)
  assert.match(keys, /"ollama"\]/) // BUILT_IN_AGENT_IDS
})

test("settings probe validates against the official model list", () => {
  assert.match(settings, /ollama: \(key\) =>\s*\n\s*fetch\("https:\/\/ollama\.com\/api\/tags"/)
})

test("dynamic selector: live list, exact error, choice persisted and preserved", () => {
  assert.match(settings, /ollamaModels/)
  assert.match(settings, /Ollama does not list/)
  assert.match(settings, /cfg\.ollamaModel = model/)
  // writeConfig/readConfig carry ollamaModel (neighbour trap)
  assert.match(settings, /cfg\.ollamaModel \? \{ ollamaModel: cfg\.ollamaModel \}/)
  assert.match(ajustes, /Ollama model — live list from Ollama Cloud/)
  assert.match(ajustes, /https:\/\/ollama\.com\/settings\/keys/)
})

test("sala dispatch: single chosen model, ollama.com/v1, 402 exact", () => {
  assert.match(aiChat, /provider === "ollama"/)
  assert.match(aiChat, /https:\/\/ollama\.com\/v1\/chat\/completions/)
  assert.match(aiChat, /getOllamaModel\(\)/)
  assert.match(aiChat, /needs usage credits or a subscription \(the key itself is valid\)/)
})

test("custom «Ollama» entry corrected inside: endpoint + chosen model", () => {
  assert.match(aiChat, /customNameAliasId\(agent\.name\) === "ollama"/)
  assert.match(aiChat, /isOllamaCustom \? "https:\/\/ollama\.com\/v1"/)
})

test("health test uses chosen model and declares 402 exactly", () => {
  assert.match(health, /provider === "ollama"/)
  assert.match(health, /Ollama needs usage credits or a subscription/)
  assert.match(health, /Not available — not tested/)
})

test("roster, switches, threads, grants, gateway include ollama", () => {
  assert.match(workspace, /\{ id: "ollama", name: "Ollama"/)
  assert.match(workspace, /ollama: "https:\/\/ollama\.com\/settings\/keys"/)
  assert.match(grants, /"meta", "ollama"/)
  assert.match(threads, /"meta", "ollama"/)
  assert.match(threads, /participantIds\.length > 22/)
  assert.match(gateway, /ollama: "ollama"/)
  assert.match(bridge, /"netmind", "ollama"/)
})

test("how it works §278 and migration register agent 22", () => {
  assert.match(hiw, /§278 OLLAMA CLOUD/)
  assert.match(migration, /copiloto_v7_ollama_agent_key/)
  assert.match(migration, /'ollama'/)
})

test("neighbours intact: other providers still enumerated", () => {
  for (const id of ["deepseek", "anthropic", "alibaba", "netmind", "meta"]) {
    assert.ok(keys.includes(`"${id}"`), id + " in agent-keys")
    assert.ok(workspace.includes(`"${id}"`), id + " in workspace")
  }
  assert.match(ajustes, /Alibaba — Qwen/)
  assert.match(ajustes, /Meta — Model API/)
})
