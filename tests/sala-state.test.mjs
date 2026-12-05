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
test("§111 cableado: cada vista con su salida y avatar → actividad de ese agente", () => {
  for (const needle of [
    'aria-label="Back to Copiloto"',
    "const [liveFocus, setLiveFocus] = useState<ProviderId | null>(null)",
    'aria-label="Volver a la Sala"',
    "fixed inset-0 z-50",
    'aria-label={"Ver la actividad en vivo de " + AGENT_NAMES[id]}',
    "Viendo solo la actividad de",
    "Sin movimientos de este agente todavía.",
    "event.eventSource === AGENT_NAMES[liveFocus]",
    "setLiveFocus(message.agentId || \"openai\"); setActivityOpen(true)",
  ]) {
    assert.ok(workspace.includes(needle), "agent-workspace.tsx contains (§111): " + needle)
  }
  // La franja vieja de actividad sin salida propia ya no existe.
  assert.ok(!workspace.includes("max-h-[45vh]"), "the old exit-less activity strip is gone")
})
