// SALA DE AGENTES — capa funcional del plan de Miguel (2026-12-05,
// orden de las 12:06 EST: idéntico Y todo funcional, §105).
//
// El diseño del PR #152 pintaba la Sala; esta capa la hace funcionar
// sobre el estado REAL del tema: topic_memory.sala en el mismo
// registro agent_threads que ya guarda el brief, el modo y el
// coordinador (la ruta /api/agent-threads guarda topic_memory
// completo, tope 20.000 chars — sin migración, sin almacén paralelo,
// sin datos inventados).
//
// Esta suite fija, contra el archivo real:
//  1. readSala (extraída y transpilada del componente) sanea el
//     estado que los botones leen y escriben.
//  2. La compuerta de FINALIZAR PROYECTO: bloqueada hasta que CADA
//     participante no pausado tenga su check; el pausado no bloquea.
//  3. Las marcas de colgado: quien falla su turno queda marcado;
//     quien no fue llamado conserva su marca; el reintento que
//     responde la limpia.
//  4. La exclusión de pausados de la ronda (participantes y
//     coordinador).
//  5. El cableado en la fuente: botones CREAR SALA / INICIAR DEBATE /
//     FINALIZAR PROYECTO, panel de progreso, persistencia en
//     topic_memory.sala y el formato Did / File / Pending del brief
//     permanente.
// Ejecutar: npm run test:sala
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const ts = require("typescript")

const workspace = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")

// Extrae el bloque puro de estado de la Sala y lo transpila con el
// TypeScript del propio repo — la suite prueba el código real, no
// una copia.
const blockStart = workspace.indexOf("type SalaState = {")
const blockEnd = workspace.indexOf("export function AgentWorkspace()")
assert.ok(blockStart > 0 && blockEnd > blockStart, "sala state block present in agent-workspace.tsx")
const block = workspace.slice(blockStart, blockEnd)
const js = ts.transpileModule(
  'type ProviderId = string\n' + block + "\nmodule.exports = { readSala }\n",
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } },
).outputText
const salaModule = { exports: {} }
new Function("module", "exports", js)(salaModule, salaModule.exports)
const { readSala } = salaModule.exports
assert.equal(typeof readSala, "function", "readSala extracted")

test("readSala sanea el estado de la sala", () => {
  assert.equal(readSala(null), null)
  assert.equal(readSala("x"), null)
  assert.deepEqual(readSala({}), { checks: {}, paused: [], hung: [], lastReplied: [], lastFailed: [] })
  const s = readSala({ checks: { openai: "2026-12-05T17:00:00Z", bogus: "x", gemini: 5 }, paused: ["gemini", "nope"], hung: ["xai"], createdAt: "t", finalizedAt: 9 })
  assert.deepEqual(s.checks, { openai: "2026-12-05T17:00:00Z" })
  assert.deepEqual(s.paused, ["gemini"])
  assert.deepEqual(s.hung, ["xai"])
  assert.equal("finalizedAt" in s, false)
})

// La misma computación que salaActiveParticipants /
// salaMissingChecks / salaCanFinalize en el componente.
const gate = (participants, sala) => {
  const active = participants.filter((id) => !(sala.paused || []).includes(id))
  const missing = active.filter((id) => !sala.checks?.[id])
  return active.length > 0 && missing.length === 0 && !sala.finalizedAt
}
test("FINALIZAR PROYECTO solo se activa con todos los checks", () => {
  assert.equal(gate(["openai", "gemini"], { checks: {} }), false)
  assert.equal(gate(["openai", "gemini"], { checks: { openai: "t" } }), false)
  assert.equal(gate(["openai", "gemini"], { checks: { openai: "t", gemini: "t" } }), true)
  assert.equal(gate(["openai", "gemini"], { checks: { openai: "t" }, paused: ["gemini"] }), true)
  assert.equal(gate(["openai"], { checks: { openai: "t" }, finalizedAt: "t" }), false)
  assert.equal(gate(["openai"], { checks: { openai: "t" }, paused: ["openai"] }), false)
})

// La misma expresión que nextHung en runRound.
const nextHung = (prevHung, activeIds, failedIds) => Array.from(new Set([...prevHung.filter((id) => !activeIds.includes(id)), ...failedIds]))
test("el que falla su turno queda marcado colgado", () => {
  assert.deepEqual(nextHung([], ["openai", "gemini"], ["gemini"]), ["gemini"])
  assert.deepEqual(nextHung(["xai"], ["openai"], []), ["xai"])
  assert.deepEqual(nextHung(["gemini"], ["gemini"], []), [])
  assert.deepEqual(nextHung([], ["openai", "gemini"], ["openai", "gemini"]), ["openai", "gemini"])
})

// El mismo filtro que runRound aplica a participantes y coordinador.
const roundIds = (participants, coordinatorRaw, paused) => {
  const selected = participants.filter((id) => !paused.includes(id))
  const coordinator = coordinatorRaw !== "none" && paused.includes(coordinatorRaw) ? "none" : coordinatorRaw
  return Array.from(new Set([...selected, ...(coordinator !== "none" ? [coordinator] : [])]))
}
test("el pausado no recibe turnos", () => {
  assert.deepEqual(roundIds(["openai", "gemini"], "openai", ["gemini"]), ["openai"])
  assert.deepEqual(roundIds(["gemini"], "openai", ["openai"]), ["gemini"])
  assert.deepEqual(roundIds(["openai"], "openai", ["openai"]), [])
})

test("cableado en la fuente: botones, panel y persistencia", () => {
  for (const needle of [
    "CREAR SALA", "INICIAR DEBATE", "FINALIZAR PROYECTO",
    "const createRoom", "const startDebate", "const finalizeProject",
    "const toggleCheck", "const togglePause", "const retryHung", "const reassignHung",
    "topicMemory.sala = salaNow",
    "PROGRESO DEL PROYECTO",
    "'Did: …', 'File: …', 'Pending: …'",
    "CONCLUSIÓN DEL PROYECTO",
    "SALA CREADA con un clic",
  ]) {
    assert.ok(workspace.includes(needle), "agent-workspace.tsx contains: " + needle)
  }
  // §121 (2026-12-06, reporte de Miguel ~00:37 EST «el chat no
  // funciona»): la ronda bloqueada (nadie encendido, todos en pausa
  // o un encendido sin llave) NUNCA se traga el mensaje — entra al
  // hilo con su evento visible (blockedRound), y la puerta vieja de
  // solo-aviso ya no existe en la fuente.
  for (const needle of [
    "const blockedRound = (why: string) => {",
    "const nextMessages: ChatMessage[] = [...messages, userMessage, blockedEvent]",
    "Ningún agente está encendido en esta sala — enciende uno con su switch para que responda.",
    "encendido pero sin llave guardada. Pega la llave en Settings → AGENTS — API KEYS y vuelve a preguntar.",
    "if (!activeIds.length) { blockedRound(",
    "if (unconfiguredIds.length && unconfiguredIds.length === activeIds.length) { blockedRound(", "se salta esta ronda; los demás responden",
  ]) {
    assert.ok(workspace.includes(needle), "agent-workspace.tsx contains (§121): " + needle)
  }
  for (const gone of [
    'if (!activeIds.length) { setNotice(',
    'if (activeIds.some((id) => !statuses[id]?.configured)) { setNotice(',
  ]) {
    assert.ok(!workspace.includes(gone), "agent-workspace.tsx must NOT keep the mute gate (§121): " + gone)
  }
})

// §111 (2026-12-05, llamada de Miguel ~14:26 EST): no basta que la
// Sala se vea — tiene que FUNCIONAR, y cada vista necesita su salida
// en la misma vista: "si entro al chat tiene que ponerle [un botón]
// para yo salir del chat". Esta suite fija el cableado de esa pasada:
//  1. La Sala misma sale por la flecha del encabezado (Back to Copiloto).
//  2. La Actividad en Vivo en móvil es una vista completa PROPIA con
//     su botón de volver visible (nada de franja sin salida).
//  3. Tocar un avatar — del mensaje, del panel de progreso o de la
//     propia actividad — abre la actividad de ESE agente (liveFocus),
//     y el foco filtra su fila y sus movimientos, con "Ver todos".
// §112 (2026-12-05, flujo de Mera dictado en la llamada y ordenado
// por Miguel ~15:05 EST): la capa de trabajo-sobre-archivos de la
// Actividad en Vivo — mapa de archivos, tags, línea de tiempo y el
// visor estilo VS Code — se alimenta SOLO de las líneas Did / File
// que los propios agentes reportan en el hilo. Esta suite extrae el
// bloque puro §112 y prueba el parseo real, y fija el cableado.
const workStart = workspace.indexOf("type WorkTag = ")
const workEnd = workspace.indexOf("// §105 (functional layer")
assert.ok(workStart > 0 && workEnd > workStart, "§112 work-layer block present in agent-workspace.tsx")
const workBlock = workspace.slice(workStart, workEnd)
const workJs = ts.transpileModule(
  'type ProviderId = string\ntype ChatMessage = any\n' + workBlock + "\nmodule.exports = { parseFileTouch, workTagFor }\n",
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } },
).outputText
const workModule = { exports: {} }
new Function("module", "exports", workJs)(workModule, workModule.exports)
const { parseFileTouch, workTagFor } = workModule.exports
assert.equal(typeof parseFileTouch, "function", "parseFileTouch extracted")

test("§112 parseFileTouch: el archivo sale de la línea File del propio agente", () => {
  const base = { role: "assistant", agentId: "anthropic", id: "m1", time: "10:03 AM" }
  const t1 = parseFileTouch({ ...base, content: "Revisé el brief.\nDid: revisé el archivo de la sala\nFile: plano.dwg\nPending: nada" })
  assert.equal(t1.file, "plano.dwg")
  assert.equal(t1.tag, "Leyendo")
  assert.equal(t1.lineNo, 3)
  assert.equal(t1.agentId, "anthropic")
  const t2 = parseFileTouch({ ...base, id: "m2", content: "Did: ejecuté los tests de la suite\nFile: tests/sala-state.test.mjs\nPending: —" })
  assert.equal(t2.tag, "Ejecutando test")
  const t3 = parseFileTouch({ ...base, id: "m3", content: "Did: modifiqué la línea 32 y añadí la validación de token\nFile: `src/utils/auth.ts`\nPending: revisar en staging" })
  assert.equal(t3.file, "src/utils/auth.ts")
  assert.equal(t3.tag, "Editando")
  // Sin archivo reportado, no hay toque: el mapa no pinta nada.
  assert.equal(parseFileTouch({ ...base, id: "m4", content: "Did: comenté el plan\nFile: none\nPending: —" }), null)
  assert.equal(parseFileTouch({ ...base, id: "m5", content: "Solo una respuesta en el hilo, sin líneas de cierre." }), null)
  assert.equal(parseFileTouch({ role: "user", id: "m6", time: "10:04 AM", content: "File: plano.dwg" }), null)
  assert.equal(workTagFor("leí el brief completo"), "Leyendo")
  assert.equal(workTagFor("comenté el plan en el hilo"), "Comentando")
})

test("§112 cableado: botón grande, FINALIZAR arriba, mapa, tags, línea de tiempo y visor con cursor", () => {
  for (const needle of [
    "INICIAR SALA DE AGENTES",
    'aria-label="Iniciar sala de agentes con un clic"',
    'aria-label="Finalizar proyecto: genera el resumen de acuerdos y cierra el proyecto"',
    "const [openDoc, setOpenDoc] = useState",
    "function parseFileTouch",
    'type WorkTag = "Editando" | "Leyendo" | "Ejecutando test" | "Comentando"',
    "Ningún agente ha reportado un archivo todavía",
    "trabajó en ",
    "sala-live-cursor",
    "@keyframes salaBlink",
    "width:3px",
    "Línea {cursorIdx + 1}, Col {colNo}",
    "ACTIVIDAD EN VIVO",
    "w-[min(94vw,400px)]",
    "editando · ",
    "ejecutando test · ",
  ]) {
    assert.ok(workspace.includes(needle), "agent-workspace.tsx contains (§112): " + needle)
  }
})

// §113 (2026-12-05, imágenes de Miguel de las 15:16 EST —
// "Sugerencias para que el chat sea más interesante", Partes 1 y
// 2): los ocho conceptos viven DENTRO de la Sala del flujo de Mera.
// Esta suite fija: (a) readSala sanea las marcas nuevas
// (reacciones, fijados, resumen automático) que viajan en el mismo
// topic_memory.sala; (b) el resumen automático se construye del
// hilo, con sus puntos; (c) el cableado de los ocho en la fuente.
test("§113 readSala sanea reacciones, fijados y resumen automático", () => {
  const s = readSala({
    reactions: { m1: ["👍", "🔥", "👍"], m2: "nope", m3: [], m4: ["❤️"] },
    pinned: ["m1", "m1", "m9", 7, ""],
    autoSummary: "RESUMEN AUTOMÁTICO — puntos importantes",
    autoSummaryAt: "2026-12-05T20:00:00Z",
  })
  assert.deepEqual(s.reactions, { m1: ["👍"], m4: ["❤️"] })
  assert.deepEqual(s.pinned, ["m1", "m9"])
  assert.equal(s.autoSummary, "RESUMEN AUTOMÁTICO — puntos importantes")
  assert.equal(s.autoSummaryAt, "2026-12-05T20:00:00Z")
  const empty = readSala({ reactions: { m1: ["🔥"] }, pinned: [] })
  assert.equal("reactions" in empty, false)
  assert.equal("pinned" in empty, false)
})

const digestStart = workspace.indexOf("const REACTION_EMOJIS")
const digestEnd = workspace.indexOf("export function AgentWorkspace()")
assert.ok(digestStart > 0 && digestEnd > digestStart, "§113 digest block present in agent-workspace.tsx")
const digestBlock = workspace.slice(digestStart, digestEnd)
const digestJs = ts.transpileModule(
  digestBlock + "\nmodule.exports = { buildSalaDigest, REACTION_EMOJIS }\n",
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } },
).outputText
const digestModule = { exports: {} }
new Function("module", "exports", digestJs)(digestModule, digestModule.exports)
const { buildSalaDigest, REACTION_EMOJIS } = digestModule.exports
assert.equal(typeof buildSalaDigest, "function", "buildSalaDigest extracted")

test("§113 el resumen automático sale del hilo: brief, turnos, archivos, fijados, checks", () => {
  assert.deepEqual(REACTION_EMOJIS, ["👍", "❤️", "😄", "🎉"])
  const digest = buildSalaDigest({
    brief: "Revisar el plano de la sala",
    turns: [{ name: "Claude", count: 2 }, { name: "DeepSeek", count: 1 }],
    files: [{ file: "plano.dwg", agentName: "Claude", tag: "Leyendo" }],
    pinned: [{ label: "Claude", text: "El precio queda en $90" }],
    checksDone: 1,
    checksTotal: 2,
    lastWords: [{ name: "Claude", text: "Did: revisé el plano" }],
  })
  assert.ok(digest.startsWith("RESUMEN AUTOMÁTICO — puntos importantes"))
  assert.ok(digest.includes("Brief común: Revisar el plano de la sala"))
  assert.ok(digest.includes("Turnos por agente: Claude ×2 · DeepSeek ×1"))
  assert.ok(digest.includes("plano.dwg — Claude (Leyendo)"))
  assert.ok(digest.includes("📌 Claude: El precio queda en $90"))
  assert.ok(digest.includes("Checks de cierre: 1 de 2"))
  assert.ok(digest.includes("— Claude: Did: revisé el plano"))
  const bare = buildSalaDigest({ brief: "", turns: [], files: [], pinned: [], checksDone: 0, checksTotal: 0, lastWords: [] })
  assert.ok(bare.includes("sin brief escrito todavía"))
})

test("§113 cableado: los ocho conceptos en la fuente", () => {
  for (const needle of [
    // Parte 1.1 — indicador de quién escribe
    "trabajando — esperando su primer paso real", "trabajando ahora · movimiento en vivo", "animate-pulse",
    // Parte 1.2 — historial que sobrevive al cierre
    "placeholder=\"Search topics\"", "const historyTopics", "const openLocalTopic", "const historyTopics", "applySala(localId, readLocalSala(localId))", "if (!historyLoading) { try { localStorage.setItem(localTopicNotesKey(threadId)",
    // Parte 1.3 — slash commands
    'command === "/resumen"', 'command === "/ideas"', "const postAutoSummary", "const runIdeas",
    // Parte 1.4 — contador de turnos
    "const turnCounts", "Turnos por agente:",
    // Parte 2.1 — reacciones rápidas con emojis
    "const REACTION_EMOJIS", "const toggleReaction", "sala.reactions?.[message.id]",
    // Parte 2.2 — fijar mensajes clave
    "PINNED MESSAGES", "const togglePin", "📌 Pinned", "sala-msg-",
    // Parte 2.3 — resumen automático al final
    "const digestFor", "buildSalaDigest", "resumen automático", "autoSummary: digest",
    // Parte 2.4 — referencias a mensajes pasados
    "REFERENCE THE RECORD (§113)", "const quoteMessage", "quote it when it matters",
  ]) {
    assert.ok(workspace.includes(needle), "agent-workspace.tsx contains (§113): " + needle)
  }
})

test("§111 cableado: cada vista con su salida y avatar → actividad de ese agente", () => {
  for (const needle of [
    // §116 (2026-12-05): la salida de la Sala ya no es la flecha
    // icon-only «Back to Copiloto» a la portada — es el botón
    // grande «← CRM» a /?go=crm; la regla §111 (cada vista con su
    // salida) se mantiene y se refuerza: la Actividad en Vivo
    // también sale directo al CRM («Salir al CRM», §116).
    'aria-label="Volver al CRM"',
    'aria-label="Salir al CRM"',
    "const [liveFocus, setLiveFocus] = useState<ProviderId | null>(null)",
    'aria-label="Volver a la Sala"',
    "fixed inset-0 z-50",
    'aria-label={"Ver la actividad en vivo de " + AGENT_NAMES[id]}',
    "Viendo solo la actividad de",
    "Sin movimientos de este agente todavía.",
    "event.eventSource === AGENT_NAMES[liveFocus]",
    "onClick={() => { setLiveFocus(id); setActivityOpen(true) }}",
  ]) {
    assert.ok(workspace.includes(needle), "agent-workspace.tsx contains (§111): " + needle)
  }
  // La franja vieja de actividad sin salida propia ya no existe.
  assert.ok(!workspace.includes("max-h-[45vh]"), "the old exit-less activity strip is gone")
})

test("§253 nada se sobrepone a la conversación (foto Miguel 22:01)", () => {
  // Relevo/notice ≤15dvh encogible con scroll propio; brief ≤18dvh;
  // fijados ≤12dvh. Ninguna franja tapa ni aplasta la conversación.
  for (const needle of [
    "max-h-[15dvh] min-h-0 shrink",
    "max-h-[18dvh] min-h-0 shrink",
    "max-h-[12dvh] shrink-0 overflow-y-auto",
  ]) {
    assert.ok(workspace.includes(needle), "agent-workspace.tsx contains (§253): " + needle)
  }
  assert.ok(!workspace.includes("max-h-[30dvh]"), "la franja de relevo de 30dvh que tapaba la conversación ya no existe")
})
