import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { extractFullToolCalls, forcedRepoSearchQuery, isFullAccessRefusal, isPublishInstruction, isWorkInstruction } from "../lib/crm/agent-full-tools.ts"
import { FULL_ACCESS_TOOLS, LEGACY_FULL_ACCESS_TOOLS, fullAccessOn } from "../lib/crm/agent-grants.ts"

const rows = (tools: readonly string[], agent = "anthropic", enabled = true) =>
  tools.map((tool_key) => ({
    agent_id: agent,
    tool_key,
    enabled,
    approval_required: false,
    access_level: ["github.write", "github.merge", "vercel.deploy", "supabase.write"].includes(tool_key) ? "write" : "read",
  }))

test("§245 FULL nuevo y FULL viejo abierto cuentan; revocado no", () => {
  assert.equal(fullAccessOn(rows(FULL_ACCESS_TOOLS), "anthropic"), true)
  assert.equal(fullAccessOn(rows(LEGACY_FULL_ACCESS_TOOLS), "anthropic"), true)
  assert.equal(fullAccessOn(rows(FULL_ACCESS_TOOLS, "anthropic", false), "anthropic"), false)
  assert.equal(fullAccessOn(rows(FULL_ACCESS_TOOLS, "deepseek"), "anthropic"), false)
  assert.equal(fullAccessOn(rows(["github.write"]), "anthropic"), false)
})

test("§245 instrucción normal autoriza trabajo; publicar exige su palabra", () => {
  assert.equal(isWorkInstruction("Claude, arregla el error del chat"), true)
  assert.equal(isWorkInstruction("¿qué opinas del diseño?"), false)
  assert.equal(isPublishInstruction("arregla eso y publícalo"), true)
  assert.equal(isPublishInstruction("arregla eso, no publiques todavía"), false)
  assert.equal(isPublishInstruction("arregla eso y trae preview"), false)
})

test("§245 bloques copiloto-tool válidos e inválidos con causa", () => {
  const ok = extractFullToolCalls('Voy.\n```copiloto-tool\n{"tool":"repo_search","args":{"query":"FULL"}}\n```')
  assert.equal(ok.calls.length, 1)
  assert.equal(ok.text, "Voy.")
  const bad = extractFullToolCalls('```copiloto-tool\n{"tool":"shell","args":{}}\n```')
  assert.equal(bad.calls.length, 0)
  assert.match(bad.rejectedReasons[0], /desconocida/)
})

test("§245 ejecutor reverifica FULL/master y deniega sin autorización", () => {
  const exec = readFileSync(new URL("../lib/crm/full-tool-executor.ts", import.meta.url), "utf8")
  assert.match(exec, /verifyFullGate/)
  assert.match(exec, /fullAccessOn/)
  assert.match(exec, /master service-access switch is OFF/)
  assert.match(exec, /did not authorize publishing/)
  assert.match(exec, /recordAgentAudit/)
  const route = readFileSync(new URL("../app/api/ai-chat/route.ts", import.meta.url), "utf8")
  assert.match(route, /executeFullTool/)
  assert.match(route, /TOOL RESULTS \(server-executed/)
  assert.doesNotMatch(route, /AUTORIZO AGENTE \$\{agentId\}/)
})

test("§245 FULL de Amani se queda entre temas: manda la fila más reciente", async () => {
  const { latestGrantRows } = await import("../lib/crm/agent-grants.ts")
  const on = rows(FULL_ACCESS_TOOLS, "muse").map((r) => ({ ...r, updated_at: "2026-12-13T20:21:00Z" }))
  const staleOff = rows(FULL_ACCESS_TOOLS, "muse", false).map((r) => ({ ...r, updated_at: "2026-12-13T15:00:00Z" }))
  // Tema viejo apagado + tema nuevo encendido = FULL encendido al reabrir.
  assert.equal(fullAccessOn([...staleOff, ...on], "muse"), true)
  assert.equal(latestGrantRows([...staleOff, ...on]).every((r) => r.enabled === true), true)
  // Apagar después manda en todos los temas.
  const offLater = rows(FULL_ACCESS_TOOLS, "muse", false).map((r) => ({ ...r, updated_at: "2026-12-13T21:00:00Z" }))
  assert.equal(fullAccessOn([...on, ...offLater], "muse"), false)
  // Cada agente configurado: su FULL no se mezcla con el de otro.
  for (const agent of ["deepseek", "anthropic", "gemini", "meta", "openai"]) {
    const mine = rows(FULL_ACCESS_TOOLS, agent).map((r) => ({ ...r, updated_at: "2026-12-13T20:21:00Z" }))
    assert.equal(fullAccessOn([...staleOff, ...mine], agent), true)
  }
})

// Respuesta exacta que Miguel pegó 2026-12-13 18:02 EST: agente con
// FULL CODE ACCESS ON pidiendo la ruta del Chat de CRM / consola.
const MIGUEL_PASTED_REFUSAL = `Sí, Miguel: en esta sala tengo **FULL CODE ACCESS ON** (tu switch de escritura está activo). Puedo leer los archivos y subir el fix como PR.

Lo que NO tengo es lectura automática del repo en este turno: no me llegó ningún archivo en el contexto. Así que para ir directo al grano, dime una sola cosa:

**¿Cuál es la ruta del Chat de CRM?** (ej. \`app/crm/chat/page.tsx\` o \`components/CrmChat.tsx\`)

Con la ruta hago esto en un solo pase:
1. Leo el componente y sus handlers (envío, carga, estado).
2. Listo los errores reales uno por uno.
3. Te entrego el PR con los fixes mínimos.

Si no sabes la ruta exacta, pégame el error de consola (F12 → Console) y con eso la ubico.`

test("§245 guard: la respuesta pegada por Miguel es rechazo prohibido, no final", () => {
  assert.equal(isFullAccessRefusal(MIGUEL_PASTED_REFUSAL), true)
  assert.equal(isFullAccessRefusal("I don't have access to the repo. What is the file path?"), true)
  assert.equal(isFullAccessRefusal("Paste the console error and I will locate it."), true)
  // Causa exacta de herramienta y respuesta normal SÍ salen.
  assert.equal(isFullAccessRefusal("DENIED repo_search: GitHub master key missing in Settings → SERVICE KEYS."), false)
  assert.equal(isFullAccessRefusal("FAILED repo_read: GitHub HTTP 404"), false)
  assert.equal(isFullAccessRefusal("Leí el Chat de CRM: el handler de envío no guarda el estado. PR #12, checks verdes."), false)
  assert.equal(isFullAccessRefusal("Mi opinión de diseño: burbujas de punta a punta, letra grande."), false)
})

test("§245 guard: la ronda forzada busca sola, Miguel nunca da la ruta", () => {
  assert.equal(forcedRepoSearchQuery("arregla el Chat de CRM", MIGUEL_PASTED_REFUSAL), "crm chat")
  assert.match(forcedRepoSearchQuery("revisa el composer de la Sala"), /composer|sala/i)
  const route = readFileSync(new URL("../app/api/ai-chat/route.ts", import.meta.url), "utf8")
  // El servidor detecta, verifica la puerta FULL real y fuerza
  // repo_search/repo_tree en la misma petición; la respuesta
  // prohibida se retiene y nunca se entrega como final.
  assert.match(route, /isFullAccessRefusal\(cleanText\)/)
  assert.match(route, /verifyFullGate\(provider, threadId\)/)
  assert.match(route, /forcedRepoSearchQuery\(lastUserText, cleanText\)/)
  assert.match(route, /tool: "repo_search" as const/)
  assert.match(route, /tool: "repo_tree" as const/)
  assert.match(route, /That reply was NOT delivered to Miguel/)
  assert.match(route, /DENIED FULL: \$\{gate\.reason\}/)
  assert.match(route, /evidenceFallback\(\)/)
  // §295: la negativa nunca es final, sin exigir instrucción de
  // trabajo en el último mensaje («Tú tienes access» 15:13 EST).
  assert.match(route, /const refusal = !calls\.length && isFullAccessRefusal\(cleanText\)/)
  // muse/Gateway fuera de este loop, como antes.
  assert.match(route, /provider !== "muse"/)
})

test("§245 relevo: sacar A y activar B en el mismo hilo, B entra actualizado", async () => {
  const { buildHandoffPacket, handoffCardLines } = await import("../lib/crm/sala-context.ts")
  const names = { deepseek: "DeepSeek", anthropic: "Claude" }
  const thread = [
    { role: "user", content: "Arregla el Chat de CRM y no publiques todavía" },
    { role: "assistant", agentId: "deepseek", agentName: "DeepSeek", content: "Decisión: un solo deployment §244+§245\nPendiente: probar en el teléfono de Miguel\n— FULL evidence: OK repo_search \"crm chat\" (7 hits) · OK repo_write PR #12" },
    { role: "user", content: "Sigue con eso" },
  ]
  const packet = buildHandoffPacket({
    agentName: "Claude", messages: thread, notes: "Chat de CRM",
    rolling: "Miguel pidió arreglar el Chat de CRM sin publicar.",
    roster: [{ name: "Claude", full: true }], agentNames: names,
  })
  assert.match(packet, /RELAY IN THE SAME CHAT — Claude/)
  assert.match(packet, /Arregla el Chat de CRM/)
  assert.match(packet, /un solo deployment/)
  assert.match(packet, /probar en el teléfono/)
  assert.match(packet, /OK repo_search/)
  assert.match(packet, /Claude: ACTIVATE ON · FULL ON/)
  assert.match(packet, /do not ask Miguel for a path, file, console or context/i)
  const card = handoffCardLines({
    agentName: "Claude", messages: thread, notes: "Chat de CRM",
    roster: [{ name: "Claude", full: true }], agentNames: names,
  }).join("\n")
  assert.match(card, /entered this same chat and updated itself/)
  assert.match(card, /thread history \(3 messages\)/)
  assert.match(card, /FULL ON/)
  assert.doesNotMatch(card, /^\d+s$/m)
})

test("§245 relevo UI: mismo hilo persistido, cuadrito visible, reabrir restaura", () => {
  const ws = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
  // Activar/sacar escribe evento en el MISMO hilo y guarda nube+local
  // con mensajes y roster: cerrar/reabrir restaura conversación.
  assert.match(ws, /handoffCardLines\(handoffInput\)/)
  assert.match(ws, /setHandoffCard\(\{ agentId: id, lines: cardLines/)
  assert.match(ws, /saveCloud\(threadId, next, nextMessages\)/)
  assert.match(ws, /saveLocal\(threadId, nextMessages\)/)
  assert.match(ws, /activeRosterFromTopicMemory\(active\.topic_memory/)
  assert.match(ws, /setMessages\(mergedOnOpen\)/)
  // Cuadrito visible en el chat con líneas reales, no solo segundos.
  assert.match(ws, /liveLines/)
  assert.match(ws, /handoffCard\.lines\.map/)
  // El paquete viaja en turno de equipo y en chat directo.
  assert.equal((ws.match(/buildHandoffPacket\(/g) || []).length >= 2, true)
})

test("§245 analítico: localOnly no apaga el loop FULL ni el guard", () => {
  const ws = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
  // Nada de localOnly fijo: la cáscara se espera con tope corto.
  // §246 proveedor primero: no se espera la cáscara; el servidor
  // verifica hilo/FULL y entra con contexto si el hilo ya existe.
  assert.match(ws, /proveedor primero: la nube guarda en fondo/)
  const route = readFileSync(new URL("../app/api/ai-chat/route.ts", import.meta.url), "utf8")
  // El loop FULL corre aunque el cliente marque local; la puerta
  // verifica por herramienta y la continuación lee el hilo en nube.
  assert.match(route, /provider !== "muse" && requestBody\?\.scopedThread === true\) \{/)
  assert.match(route, /localOnly: false,/)
})

test("§246 guardado honesto, relevo en ronda, líneas vivas, manual", () => {
  const ws = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
  assert.match(ws, /"loading" \| "saving" \| "saved" \| "local"/)
  assert.match(ws, /Saving…/)
  assert.match(ws, /lastSavedAt/)
  assert.match(ws, /removedDuringRoundRef/)
  assert.match(ws, /its pending reply was discarded/)
  assert.match(ws, /handoffQueueRef/)
  assert.match(ws, /History read: /)
  assert.doesNotMatch(ws, /disabled=\{sending\} onClick=\{\(\) => void (toggleParticipant|setFullAccess)/)
  const manual = readFileSync(new URL("../components/copiloto/how-it-works-screen.tsx", import.meta.url), "utf8")
  assert.match(manual, /§246 SALA UX \+ INVENTARIO ANALÍTICO/)
})

test("§246 instrucción Amani→agente pinta en el hilo abierto", () => {
  const bridge = readFileSync(new URL("../app/api/agents/sala-bridge/route.ts", import.meta.url), "utf8")
  assert.match(bridge, /salaInstruction === true \|\| row\?\.body\?\.salaThreadId === threadId/)
  const ws = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
  assert.match(ws, /instruction sent through the Gateway/)
  assert.match(ws, /pullBridgeReplies\(\), 4000/)
})

test("§247 FULL ACCESS duro: leer/modificar/compilar/subir a main/deploy por agente", async () => {
  const { FULL_TOOL_NAMES } = await import("../lib/crm/agent-full-tools.ts")
  for (const t of ["registry","repo_search","repo_tree","repo_read","repo_write","repo_write_main","compile_status","ci_status","pr_merge","vercel_deployments","vercel_logs","vercel_deploy","supabase_tables","supabase_query","supabase_write"])
    assert.ok((FULL_TOOL_NAMES as readonly string[]).includes(t), t)
  // Palabra de Miguel: subir a main / deploy autoriza publicar; trabajo solo no.
  assert.equal(isPublishInstruction("arregla eso y súbelo a main"), true)
  assert.equal(isPublishInstruction("sube eso a main"), true)
  assert.equal(isPublishInstruction("haz deploy de eso"), true)
  assert.equal(isPublishInstruction("arregla eso y revísalo"), false)
  assert.equal(isPublishInstruction("súbelo a main, no publiques todavía"), false)
  const exec = readFileSync(new URL("../lib/crm/full-tool-executor.ts", import.meta.url), "utf8")
  assert.match(exec, /repo_write_main/)
  assert.match(exec, /DIRECTLY to main/)
  assert.match(exec, /needPublish = \["pr_merge", "vercel_deploy", "repo_write_main"\]/)
  assert.match(exec, /direct main is repo_write_main/)
  // Los 21 agentes: FULL propio enciende, el de otro no presta, revocado apaga.
  const { GRANT_AGENTS } = await import("../lib/crm/agent-grants.ts")
  assert.equal(GRANT_AGENTS.size, 22) // §278 Ollama
  for (const agent of GRANT_AGENTS) {
    assert.equal(fullAccessOn(rows(FULL_ACCESS_TOOLS, agent), agent), true, agent)
    assert.equal(fullAccessOn(rows(FULL_ACCESS_TOOLS, agent, false), agent), false, agent)
    const other = agent === "meta" ? "deepseek" : "meta"
    assert.equal(fullAccessOn(rows(FULL_ACCESS_TOOLS, other), agent), false, agent)
  }
})
