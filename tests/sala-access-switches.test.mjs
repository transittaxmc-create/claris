// SALA DE AGENTES — §115 (órdenes de Miguel, 2026-12-05 ~22:54 y
// ~22:56 EST): los switches de la sala son DE MIGUEL, todos.
//
//  Orden 1 — acceso por agente y por servicio: en la Sala, Miguel
//  enciende/apaga para CADA agente el acceso a GitHub, Vercel y
//  Supabase (llaves en Settings §77, nunca expuestas). La ruta
//  /api/agent-tool-permissions guarda el switch; el servidor lo
//  verifica por agente y servicio antes de consultar
//  (buildServiceContext en lib/crm/service-keys.ts) y /api/ai-chat
//  le pasa el agente y el hilo de ESA llamada — antes la llamada
//  llegaba sin agente ni hilo y el contexto jamás se construía.
//
//  Orden 2 — ningún agente se activa solo: la causa raíz eran
//  CUATRO mecanismos en agent-workspace.tsx — (1) el estado inicial
//  nacía con DeepSeek encendido; (2) el efecto de estados, si la
//  lista era ese default, la reemplazaba por TODOS los agentes con
//  llave (DeepSeek, Gemini y OpenRouter: los tres que Miguel vio
//  encenderse solos); (3) un segundo efecto, al terminar la carga,
//  fijaba incondicionalmente a todos los configurados y los
//  persistía; (4) CREAR SALA / INICIAR SALA cargaba a todos los
//  configurados como participantes. Esta suite fija que ninguno
//  sobrevive, y prueba la función pura roundActiveIds extraída de
//  la fuente real: solo trabaja quien Miguel tiene encendido, y el
//  coordinador designado pero apagado NO entra a la ronda.
//
// Ejecutar: npm run test:sala-access
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync, existsSync } from "node:fs"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const ts = require("typescript")

const workspace = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
const aiChat = readFileSync(new URL("../app/api/ai-chat/route.ts", import.meta.url), "utf8")
const permissionsRoutePath = new URL("../app/api/agent-tool-permissions/route.ts", import.meta.url)
const serviceKeys = readFileSync(new URL("../lib/crm/service-keys.ts", import.meta.url), "utf8")

// ── roundActiveIds: la función REAL, extraída y transpilada ──────
const fnStart = workspace.indexOf("function roundActiveIds(")
assert.ok(fnStart > 0, "roundActiveIds present in agent-workspace.tsx")
const fnEnd = workspace.indexOf("\n}\n", fnStart)
assert.ok(fnEnd > fnStart, "roundActiveIds block closed")
const fnBlock = workspace.slice(fnStart, fnEnd + 3)
const fnJs = ts.transpileModule(
  'type ProviderId = string\n' + fnBlock + "\nmodule.exports = { roundActiveIds }\n",
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } },
).outputText
const fnModule = { exports: {} }
new Function("module", "exports", fnJs)(fnModule, fnModule.exports)
const { roundActiveIds } = fnModule.exports
assert.equal(typeof roundActiveIds, "function", "roundActiveIds extracted")

test("§115 ronda sin nadie encendido: nadie trabaja", () => {
  assert.deepEqual(roundActiveIds([], "openai", "coordinated", []), [])
  assert.deepEqual(roundActiveIds([], "none", "free", []), [])
})

test("§115 solo trabaja el agente que Miguel encendió", () => {
  assert.deepEqual(roundActiveIds(["deepseek"], "openai", "coordinated", []), ["deepseek"])
  assert.deepEqual(roundActiveIds(["gemini"], "gemini", "free", []), ["gemini"])
  assert.deepEqual(roundActiveIds(["deepseek", "gemini"], "openai", "coordinated", []), ["deepseek", "gemini"])
})

test("§115 el coordinador designado pero APAGADO no entra a la ronda", () => {
  // ChatGPT coordina pero su switch está apagado: no trabaja.
  assert.deepEqual(roundActiveIds(["deepseek"], "openai", "coordinated", []), ["deepseek"])
  // Encendido, sí entra (y no se duplica).
  assert.deepEqual(roundActiveIds(["deepseek", "openai"], "openai", "coordinated", []), ["deepseek", "openai"])
  // Sin designación en modo coordinado el rol es de ChatGPT — solo
  // si también está encendido.
  assert.deepEqual(roundActiveIds(["openai"], "none", "coordinated", []), ["openai"])
  assert.deepEqual(roundActiveIds(["deepseek"], "none", "coordinated", []), ["deepseek"])
})

test("§115 el pausado no trabaja, ni como participante ni como coordinador", () => {
  assert.deepEqual(roundActiveIds(["gemini"], "gemini", "free", ["gemini"]), [])
  assert.deepEqual(roundActiveIds(["deepseek", "openai"], "openai", "coordinated", ["openai"]), ["deepseek"])
  assert.deepEqual(roundActiveIds(["deepseek"], "deepseek", "coordinated", ["deepseek"]), [])
})

test("§115 causa raíz eliminada: ningún mecanismo enciende agentes solo", () => {
  for (const needle of [
    'useState<SpecialistId[]>(["deepseek"])',
    'current.length === 1 && current[0] === "deepseek"',
    "participantsInitializedRef",
    "setParticipants(ready)",
    "setParticipants(ids)",
    "setParticipants(parts)",
    "readLocalParticipants(localId)",
    "const ids = ready.length ? ready : participants",
    "setParticipants((active.participant_ids || [])",
    "setParticipants((item.participant_ids || [])",
  ]) {
    assert.ok(!workspace.includes(needle), "agent-workspace.tsx must NOT contain: " + needle)
  }
  for (const needle of [
    "useState<SpecialistId[]>([])",
    "function roundActiveIds(",
    "roundActiveIds(participants, coordinatorId, mode, pausedNow)",
    "Ningún agente está encendido en esta sala",
    "setParticipants([])",
  ]) {
    assert.ok(workspace.includes(needle), "agent-workspace.tsx contains: " + needle)
  }
  // El ÚNICO setParticipants que enciende agentes es el del switch
  // que toca Miguel (toggleParticipant).
  const onSwitches = workspace.match(/setParticipants\(next\)/g) || []
  assert.equal(onSwitches.length, 1, "only Miguel taps turn agents on (toggleParticipant; especialista también pasa por ahí §246)")
  assert.ok(workspace.includes("y pasarle esto (ACTIVATE)"), "specialist offer is ACTIVATE only")
})

test("§115 la sala nace apagada también al crearla y al reabrirla", () => {
  assert.ok(workspace.includes("persistLocalThread(nextId, [])"), "createRoom/newConversation persist an empty roster")
  assert.ok(workspace.includes("ningún agente está activo todavía: enciende el switch de cada agente"), "creation event tells Miguel to switch agents on")
})

test("§115 ruta de switches de acceso: existe, es del dueño y cubre a TODOS los agentes de la sala", () => {
  assert.ok(existsSync(permissionsRoutePath), "app/api/agent-tool-permissions/route.ts exists")
  const route = readFileSync(permissionsRoutePath, "utf8")
  const grants = readFileSync(new URL("../lib/crm/agent-grants.ts", import.meta.url), "utf8")
  for (const id of ["meta", "muse", "deepseek", "openai", "anthropic", "gemini", "xai", "openrouter", "zai", "groq", "cloudflare", "antigravity", "siliconflow", "mistral", "cohere", "pollinations", "scaleway", "alibaba", "requesty", "vercel-gateway", "netmind"]) {
    assert.ok(grants.includes('"' + id + '"'), "GRANT_AGENTS allows agent: " + id)
  }
  for (const needle of [
    "GRANT_AGENTS", "GRANT_READ_TOOLS", "GRANT_WRITE_TOOLS", "FULL_ACCESS_TOOLS",
    'access_level: WRITE_TOOLS.has(key) ? "write" : "read"',
    "approval_required: false",
    "authentication_required",
    '.eq("user_id", auth.userId)',
    '.from("agent_tool_permissions")',
    '.from("agent_threads")',
  ]) {
    assert.ok(route.includes(needle), "permissions route contains: " + needle)
  }
})

test("§115 el servidor verifica el switch de ESE agente antes de consultar", () => {
  for (const needle of [
    "agent_tool_permissions",
    "allowedToolsFor(grants",
    "fullAccessOn(grants",
    "cfg.accessEnabled",
    "github.read",
    "vercel.deployments.read",
    "supabase.schema.read",
  ]) {
    assert.ok(serviceKeys.includes(needle), "service-keys.ts gate contains: " + needle)
  }
})

test("§115 /api/ai-chat pasa agente e hilo a la consulta (antes: llamada muerta de un argumento)", () => {
  assert.ok(!aiChat.includes('buildServiceContext(String(lastUser?.content || ""))'), "the dead one-argument call is gone")
  assert.ok(aiChat.includes('buildServiceContext(String(lastUser?.content || ""), String(provider || ""), threadId)'), "ai-chat passes provider + threadId")
  assert.ok(aiChat.includes('scopedThread === true && localOnly !== true'), "ai-chat consults FULL context on scoped Sala turns")
  assert.ok(aiChat.includes('"gemini", threadId'), "ai-chat passes the gemini agent id + threadId")
})
