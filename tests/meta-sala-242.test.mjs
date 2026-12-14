import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8")
const keys = read("lib/crm/agent-keys.ts")
const chat = read("app/api/ai-chat/route.ts")
const workspace = read("components/copiloto/agent-workspace.tsx")
const settings = read("components/copiloto/crm/ajustes.tsx")
const settingsRoute = read("app/api/crm/settings/agents/route.ts")
const threads = read("app/api/agent-threads/route.ts")
const grants = read("lib/crm/agent-grants.ts")
const health = read("app/api/agents/health/route.ts")
const sql = read("supabase/migrations/20261213190000_sala242_meta_agent.sql")
const manual = read("components/copiloto/how-it-works-screen.tsx")

test("§242 Meta un solo agente, ambas rutas declaradas", () => {
  assert.match(keys, /META_OPENROUTER_MODEL = "meta\/muse-ember-1\.1:free"/)
  assert.match(keys, /META_DIRECT_FAST_MODEL = "muse-ember-1\.1"/)
  assert.match(keys, /META_DIRECT_STRONG_MODEL = "muse-spark-1\.3"/)
  assert.match(keys, /route: "meta-direct" as const/)
  assert.match(keys, /route: "openrouter" as const/)
  assert.match(workspace, /\{ id: "meta", name: "Meta"/)
  assert.match(workspace, /meta: "https:\/\/dev\.meta\.ai"/)
})

test("§242 despacho sin sustitución, firma ruta/modelo/ms", () => {
  assert.match(chat, /provider === "meta"/)
  assert.match(chat, /Meta via OpenRouter/)
  // §245 analítico: misma base declarada (variante :free) firma;
  // base distinta se rechaza sin sustitución silenciosa.
  assert.match(chat, /baseModel\(returnedModel\) !== baseModel\(resolved\.model\)/)
  assert.match(chat, /elapsedMs: Date\.now\(\) - opts\.start/)
  // §259: Ember razona obligatorio y ese razonamiento cuenta en
  // max_tokens — el tope 400 lo cortaba vacío (finish_reason=length,
  // probado en vivo 2026-12-14). Tope real 2400 + effort low en
  // OpenRouter + reintento mismo modelo 4800 si vacío.
  assert.match(chat, /__maxTokens \|\| 2400/)
  assert.match(chat, /reasoning: \{ effort: "low" \}/)
  assert.match(chat, /__maxTokens = 4800/)
  assert.doesNotMatch(chat, /max_tokens: 400/)
  assert.doesNotMatch(chat, /answerWithMeta[\s\S]{0,3000}Could not generate/)
})

test("§242 Settings llave directa solo servidor + probe oficial", () => {
  assert.match(settings, /Meta Model API key — direct route/)
  assert.match(settings, /keyUrl="https:\/\/dev\.meta\.ai"/)
  assert.match(settingsRoute, /https:\/\/api\.meta\.ai\/v1\/models/)
})

test("§242 participante, FULL, SQL y health-check configurado+activo", () => {
  assert.match(threads, /"meta"/)
  assert.match(threads, /participantIds\.length > 21/)
  assert.match(grants, /"netmind", "meta"/)
  assert.match(sql, /'meta','muse'/)
  assert.match(health, /body\.active !== true/)
  assert.match(health, /No disponible — no probado/)
  assert.match(health, /elapsedMs/)
  assert.match(manual, /§242 META EN SALA POR AMBAS RUTAS/)
})

test("§243 Meta 402 cae visiblemente a OpenRouter declarado", () => {
  assert.match(keys, /resolveMetaRoutes/)
  assert.match(chat, /\[402, 409, 429, 500, 502, 503\]/)
  assert.match(chat, /fallbackFrom/)
  assert.match(chat, /Meta via OpenRouter/)
  assert.match(health, /fallbackFrom/)
  assert.match(manual, /§243 META 402/)
})

test("§244 Meta 409 cae declarado + proveedor primero", () => {
  assert.match(chat, /\[402, 409, 429, 500, 502, 503\]/)
  assert.match(workspace, /§244 proveedor primero/)
  assert.match(workspace, /AbortSignal\.timeout\(6000\)/)
})
