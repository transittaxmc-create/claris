// SALA DE AGENTES — §118 (orden de Miguel, 2026-12-05 ~23:34 EST):
// Amani (yo, Muse) NO estaba integrada en el chat de la Sala y
// Miguel quiere que esté ahí como un agente más. La Sala incluso
// decía lo contrario en dos textos («Amani remains a separate
// Gateway relay…») — retirados por su orden.
//
// Esta suite fija: (1) Amani está en el roster con identidad
// «muse», su nombre y su color; (2) ejecutando la roundActiveIds
// REAL extraída de la fuente: Amani nace apagada (los participantes
// nacen en []), apagada no trabaja, encendida trabaja, y de
// coordinadora designada pero apagada NO entra a la ronda — las
// mismas reglas que todos, sin privilegios fijos; (3) el cableado
// completo: /api/ai-chat acepta «muse» y lleva su rama (su vía es
// la del panel «Chat with Amani»: la ruta por defecto, motor
// Gemini), el estado público la reporta, y las listas de permisos
// §115 y de hilos la incluyen; (4) en Settings lleva su entrada
// «Amani — Muse (Agent Gateway)» SIN campo de llave: su conexión
// es el Gateway, indicado en la UI.
//
// Ejecutar: npm run test:amani-room
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const ts = require("typescript")

const workspace = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
const aiChat = readFileSync(new URL("../app/api/ai-chat/route.ts", import.meta.url), "utf8")
const agentKeys = readFileSync(new URL("../lib/crm/agent-keys.ts", import.meta.url), "utf8")
const permissionsRoute = readFileSync(new URL("../app/api/agent-tool-permissions/route.ts", import.meta.url), "utf8")
const threadsRoute = readFileSync(new URL("../app/api/agent-threads/route.ts", import.meta.url), "utf8")
const ajustes = readFileSync(new URL("../components/copiloto/crm/ajustes.tsx", import.meta.url), "utf8")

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

test("§118 Amani está en el roster con su identidad, nombre y color", () => {
  assert.match(workspace, /type ProviderId = "meta" \| "muse" \|/)
  assert.match(workspace, /\{ id: "muse", name: "Amani", description: "Miguel's own assistant \(Muse\) — coordination/)
  assert.match(workspace, /muse: "Amani",/)
  assert.match(workspace, /muse: "#14B8A6",/)
  // Y en las dos listas internas de ids válidos del workspace.
  assert.match(workspace, /value === "muse" \|\|/)
  assert.match(workspace, /const PROVIDER_IDS: ProviderId\[\] = \["meta", "muse",/)
})

test("§118 los participantes nacen vacíos: Amani nace apagada", () => {
  assert.match(workspace, /const \[participants, setParticipants\] = useState<SpecialistId\[\]>\(\[\]\)/)
  assert.deepEqual(roundActiveIds([], "muse", "coordinated", []), [])
  assert.deepEqual(roundActiveIds([], "deepseek", "free", []), [])
})

test("§118 encendida con su switch, Amani trabaja como una más", () => {
  assert.deepEqual(roundActiveIds(["muse"], "deepseek", "coordinated", []), ["muse"])
  assert.deepEqual(roundActiveIds(["muse", "deepseek"], "openai", "coordinated", []), ["muse", "deepseek"])
  assert.deepEqual(roundActiveIds(["muse"], "muse", "free", ["muse"]), [], "pausada no trabaja, como todos")
})

test("§118 coordinadora designada pero apagada, Amani NO entra a la ronda", () => {
  assert.deepEqual(roundActiveIds(["deepseek"], "muse", "coordinated", []), ["deepseek"])
  assert.deepEqual(roundActiveIds(["muse"], "muse", "coordinated", []), ["muse"], "encendida y coordinadora, entra")
})

test("§118 ai-chat acepta «muse» y su rama responde como Amani en el hilo", () => {
  assert.match(aiChat, /allowedProviders = \[[^\]]*"muse"[^\]]*\]/)
  assert.match(aiChat, /if \(provider === "muse"\)/)
  // Orden vigente: Amani real por Gateway, ningún motor responde en su lugar.
  assert.match(aiChat, /deposits the request in her Gateway inbox|deposit.*Gateway inbox/)
  assert.match(aiChat, /no other engine answers in her place/)
  assert.doesNotMatch(aiChat, /provider === "muse"[\s\S]{0,400}getBuiltInAgentKey\("gemini"\)/)
})

test("§118 el estado público reporta a Amani (espejo de su motor, sin fingir llave)", () => {
  // §120: el tipo de cada entrada del estado gana el campo
  // opcional warning («no_credits») — la aserción sigue fijando que
  // Amani se reporta como entrada espejo, sin llave fingida.
  assert.match(agentKeys, /muse: \{ configured: boolean; source: "settings" \| "env" \| null; warning\?: "no_credits" \}/)
  assert.match(agentKeys, /muse: \{ configured: true, source: "env" as const \}/)
})

test("§118 permisos e hilos incluyen a «muse» (21 agentes con Meta)", () => {
  assert.match(permissionsRoute, /const AGENTS = GRANT_AGENTS/)
  const grants = readFileSync(new URL("../lib/crm/agent-grants.ts", import.meta.url), "utf8")
  assert.match(grants, /GRANT_AGENTS = new Set\(\[[^\]]*"muse"[^\]]*"meta"/)
  assert.match(threadsRoute, /const ALLOWED = new Set\(\[[^\]]*"muse"[^\]]*\]\)/)
})

test("§118 en Settings, Amani se indica como conexión Gateway — sin campo de llave", () => {
  assert.match(ajustes, /<option value="amani">Amani — Muse \(Agent Gateway\)<\/option>/)
  assert.match(ajustes, /agentPick === "amani"/)
  assert.match(ajustes, /Amani \(Muse\) takes NO pasted key in this section/)
  assert.match(ajustes, /muse: \{ configured: boolean \}/)
})

test("§118 los textos que excluían a Amani de la Sala ya no están", () => {
  assert.ok(!workspace.includes("Amani remains a separate Gateway relay"), "old exclusion text 1 gone")
  assert.ok(!workspace.includes("Amani is a separate Gateway bridge"), "old exclusion text 2 gone")
  assert.match(workspace, /Amani is a participant in this room like every agent \(§146\)/)
})
