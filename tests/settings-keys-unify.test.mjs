// SETTINGS → AGENTS — API KEYS — §117 (orden y dato de Miguel,
// 2026-12-05 ~23:28–23:30 EST): las llaves SÍ aparecen activadas en
// Settings pero NO en el chat. La verificación en vivo (solo
// existencia, jamás valores) encontró la divergencia: Miguel pegó
// la llave de OpenAI y la de Cloudflare en el formulario de agente
// PERSONALIZADO — quedaron en agentConfig.custom como «Chatgpt» y
// «Cloudflare» con llave — mientras keys.openai, keys.cloudflare y
// cloudflareAccountId están VACÍOS, y la Sala lee solo los campos
// integrados (su roster ni siquiera incluye personalizados).
//
// Esta suite fija la unificación: (1) ejecuta la resolución de alias
// REAL extraída de lib/crm/agent-keys.ts — un personalizado cuyo
// nombre ES un proveedor alimenta a ese proveedor en el estado, el
// despacho y las credenciales de Cloudflare; (2) fija el arreglo de
// la ruta de guardado de Cloudflare (la ruta no leía el Account ID,
// readConfig/writeConfig no lo transportaban y no había sonda: el
// token se guardaba, el Account ID jamás persistía y el estado —
// que exige los DOS — nunca encendía); (3) fija los enlaces
// oficiales junto a cada campo y el cierre de la trampa del
// formulario personalizado (su ejemplo ya no dice «e.g. ChatGPT»).
//
// Ejecutar: npm run test:keys-unify
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const ts = require("typescript")

const agentKeys = readFileSync(new URL("../lib/crm/agent-keys.ts", import.meta.url), "utf8")
const settingsRoute = readFileSync(new URL("../app/api/crm/settings/agents/route.ts", import.meta.url), "utf8")
const ajustes = readFileSync(new URL("../components/copiloto/crm/ajustes.tsx", import.meta.url), "utf8")

// ── La resolución de alias REAL, extraída y transpilada ──────────
const aliasStart = agentKeys.indexOf("export const CUSTOM_NAME_ALIASES")
assert.ok(aliasStart > 0, "CUSTOM_NAME_ALIASES present in agent-keys.ts")
const fnStart = agentKeys.indexOf("export function customAliasAgent", aliasStart)
assert.ok(fnStart > aliasStart, "customAliasAgent present in agent-keys.ts")
const fnEnd = agentKeys.indexOf("\n}\n", fnStart)
assert.ok(fnEnd > fnStart, "customAliasAgent block closed")
const aliasBlock = agentKeys
  .slice(aliasStart, fnEnd + 3)
  .replaceAll("export const", "const")
  .replaceAll("export function", "function")
const aliasJs = ts.transpileModule(
  "type BuiltInAgentId = string\n" +
    "type CustomAgent = { id: string; name: string; apiKey: string; model?: string; endpoint?: string }\n" +
    "type AgentConfig = { keys: Partial<Record<string, string>>; custom: CustomAgent[]; cloudflareAccountId?: string }\n" +
    aliasBlock +
    "\nmodule.exports = { CUSTOM_NAME_ALIASES, customNameAliasId, customAliasAgent }\n",
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } },
).outputText
const aliasModule = { exports: {} }
new Function("module", "exports", aliasJs)(aliasModule, aliasModule.exports)
const { customNameAliasId, customAliasAgent } = aliasModule.exports
assert.equal(typeof customNameAliasId, "function", "customNameAliasId extracted")
assert.equal(typeof customAliasAgent, "function", "customAliasAgent extracted")

const cfgWith = (custom) => ({ keys: {}, custom })

test("§117 el nombre «Chatgpt» apunta a openai y «Cloudflare» a cloudflare", () => {
  assert.equal(customNameAliasId("Chatgpt"), "openai")
  assert.equal(customNameAliasId("ChatGPT"), "openai")
  assert.equal(customNameAliasId("Cloudflare"), "cloudflare")
  assert.equal(customNameAliasId("Claude"), "anthropic")
  assert.equal(customNameAliasId("Grok"), "xai")
  assert.equal(customNameAliasId("Z.AI"), "zai")
  assert.equal(customNameAliasId("Vercel AI Gateway"), "vercelGateway")
  assert.equal(customNameAliasId("My own model"), null)
  assert.equal(customNameAliasId(""), null)
})

test("§117 el personalizado «Chatgpt» con llave alimenta a openai", () => {
  const cfg = cfgWith([{ id: "agt_1", name: "Chatgpt", apiKey: "sk-test-1234567890" }])
  const found = customAliasAgent(cfg, "openai")
  assert.ok(found, "alias agent found for openai")
  assert.equal(found.apiKey, "sk-test-1234567890")
  assert.equal(customAliasAgent(cfg, "cloudflare"), null)
  assert.equal(customAliasAgent(cfg, "deepseek"), null)
})

test("§117 el personalizado «Cloudflare» con llave alimenta el token de cloudflare", () => {
  const cfg = cfgWith([{ id: "agt_2", name: "Cloudflare", apiKey: "cf-test-1234567890" }])
  const found = customAliasAgent(cfg, "cloudflare")
  assert.ok(found, "alias agent found for cloudflare")
  assert.equal(found.apiKey, "cf-test-1234567890")
})

test("§117 un personalizado sin llave o con otro nombre no alimenta a nadie", () => {
  assert.equal(customAliasAgent(cfgWith([{ id: "a", name: "Chatgpt", apiKey: "" }]), "openai"), null)
  assert.equal(customAliasAgent(cfgWith([{ id: "a", name: "Weather Bot", apiKey: "k1234567890" }]), "openai"), null)
  assert.equal(customAliasAgent(cfgWith([]), "openai"), null)
})

test("§117 la resolución usa el alias en llave, estado y credenciales de Cloudflare", () => {
  // getBuiltInAgentKey: campo propio → alias → env.
  assert.match(agentKeys, /getBuiltInAgentKey[\s\S]{0,300}customAliasAgent\(cfg, id\)\?\.apiKey/)
  // getAgentsStatus: el alias cuenta como configurado desde Settings.
  assert.match(agentKeys, /cfg\.keys\[id\] \|\| customAliasAgent\(cfg, id\)/)
  // getCloudflareCredentials: el token puede venir del alias.
  assert.match(agentKeys, /apiToken: cfg\.keys\.cloudflare \|\| customAliasAgent\(cfg, "cloudflare"\)\?\.apiKey/)
  // El estado de Cloudflare usa el mismo token con alias.
  assert.match(agentKeys, /const cfToken = cfg\.keys\.cloudflare \|\| customAliasAgent\(cfg, "cloudflare"\)\?\.apiKey/)
})

test("§117 la ruta de guardado transporta el Account ID de Cloudflare de ida y vuelta", () => {
  // readConfig lo recoge del agentConfig guardado.
  assert.match(settingsRoute, /raw\.cloudflareAccountId/)
  // writeConfig lo escribe siempre que exista (ningún guardado lo borra).
  assert.match(settingsRoute, /cfg\.cloudflareAccountId \? \{ cloudflareAccountId: cfg\.cloudflareAccountId \}/)
  // El POST lee el accountId del cuerpo y lo exige para cloudflare
  // (bloque dedicado §83 en main, reforzado por §117 al desplegar:
  // sin accountId válido no guarda — error invalid_key).
  assert.match(settingsRoute, /accountId\?: unknown/)
  assert.match(settingsRoute, /if \(body\.provider === "cloudflare"\)/)
  assert.match(settingsRoute, /!accountId \|\| accountId\.length > 64/)
  assert.match(settingsRoute, /invalid_key/)
  // Guarda LOS DOS valores juntos.
  assert.match(settingsRoute, /cfg\.keys\.cloudflare = token[\s\S]{0,120}cfg\.cloudflareAccountId = accountId/)
})

test("§117 Cloudflare se valida en vivo al guardar y el rechazo no guarda", () => {
  assert.match(settingsRoute, /async function verifyCloudflareCredentials\(accountId: string, token: string\)/)
  assert.match(settingsRoute, /api\.cloudflare\.com\/client\/v4\/accounts\/\$\{encodeURIComponent\(accountId\)\}\/ai\/models\/search/)
  assert.match(settingsRoute, /key_rejected_by_cloudflare/)
})

test("§117 borrar un proveedor borra también su alias personalizado (y los dos valores de Cloudflare)", () => {
  assert.match(settingsRoute, /if \(body\.provider === "cloudflare"\) delete cfg\.cloudflareAccountId/)
  assert.match(settingsRoute, /cfg\.custom = cfg\.custom\.filter\(\(a\) => customNameAliasId\(a\.name\) !== body\.provider\)/)
})

test("§117 cada campo de llave lleva el enlace oficial de su proveedor al lado", () => {
  const links = [
    "https://aistudio.google.com/apikey", // Gemini
    "https://platform.deepseek.com/api_keys", // DeepSeek
    "https://console.anthropic.com/settings/keys", // Anthropic
    "https://platform.openai.com/api-keys", // OpenAI
    "https://console.x.ai", // xAI
    "https://openrouter.ai/settings/keys", // OpenRouter (página oficial de llaves)
    "https://z.ai/manage-apikey/apikey-list", // Z.AI
    "https://console.groq.com/keys", // Groq
    "https://dash.cloudflare.com/profile/api-tokens", // Cloudflare
    "https://cloud.siliconflow.com/account/ak", // SiliconFlow
    "https://console.mistral.ai/api-keys", // Mistral
    "https://dashboard.cohere.com/api-keys", // Cohere
    "https://enter.pollinations.ai", // Pollinations
    "https://console.scaleway.com/iam/api-keys", // Scaleway
    "https://modelstudio.console.alibabacloud.com/ap-southeast-1/settings/api-key", // Alibaba
    "https://app.requesty.ai", // Requesty
    "https://vercel.com/dashboard", // Vercel AI Gateway
    "https://power.netmind.ai", // NetMind
  ]
  for (const url of links) {
    assert.ok(ajustes.includes(url), `provider link present: ${url}`)
  }
  // 17 campos integrados con keyUrl (Cloudflare lleva el suyo en su sección).
  const keyUrlCount = (ajustes.match(/keyUrl="/g) || []).length
  assert.equal(keyUrlCount, 17, "17 built-in key fields carry keyUrl")
  // El enlace es grande y tocable, no la letra chica de antes.
  assert.match(ajustes, /fontSize: 13, marginLeft: 8, display: "inline-block", padding: "8px 4px"/)
  // La URL vieja de OpenRouter ya no está.
  assert.ok(!ajustes.includes("https://openrouter.ai/keys\""), "old OpenRouter URL gone")
})

test("§117 la trampa del formulario personalizado quedó cerrada", () => {
  assert.ok(!ajustes.includes("e.g. ChatGPT"), "the custom form no longer invites naming a custom agent 'ChatGPT'")
  assert.match(ajustes, /The built-in agents in the selector above \(ChatGPT, Cloudflare, Claude…\) have their own key field/)
})
