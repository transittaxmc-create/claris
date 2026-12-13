import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { buildSalaContextBlock, salaHistoryLines } from "../lib/crm/sala-context.ts"

const w = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
const manual = readFileSync("components/copiloto/how-it-works-screen.tsx", "utf8")
const NAMES = { openai: "ChatGPT", muse: "Amani" }
const DATO = "la recogida de Shah es el viernes a las 2:15 pm"

test("§231 layout: column fills screen, only conversation scrolls, composer at bottom", () => {
  assert.match(w, /fixed inset-0 flex h-\[100dvh\]/)
  assert.match(w, /roomScrollRef\} className="flex min-h-0 flex-1 flex-col overflow-hidden xl:contents"/)
  assert.doesNotMatch(w, /max-xl:flex-none/)
  assert.match(w, /z-30 mt-auto shrink-0 border-t/)
  assert.match(w, /safe-area-inset-bottom/)
})

test("§231 two-step memory: dato said, then asked — context carries the dato", () => {
  // Paso 1: Miguel dice el dato en el tema; el agente responde.
  const team = [
    { role: "user", content: "Anota esto: " + DATO },
    { role: "assistant", agentId: "openai", content: "Anotado." },
  ]
  // Paso 2 en el MISMO tema: el payload lleva historial reciente.
  const sameThread = buildSalaContextBlock({ brief: "brief", rolling: "", history: salaHistoryLines(team, NAMES) })
  assert.ok(sameThread.includes(DATO), "same-thread context must carry the dato")
  // Paso 2 cambiando a ChatGPT en el dropdown (hilo privado vacío):
  // hereda historial + resumen del tema padre.
  const direct = buildSalaContextBlock({
    brief: "brief", rolling: "", teamRolling: "Miguel asked: " + DATO,
    teamHistory: salaHistoryLines(team, NAMES), history: salaHistoryLines([], NAMES),
  })
  assert.ok(direct.includes(DATO), "private chat must inherit parent topic context")
  assert.match(direct, /HISTORIAL RECIENTE DEL TEMA/)
  assert.match(direct, /Miguel: Anota esto/)
  assert.match(direct, /ChatGPT: Anotado/)
})

test("§231 wiring: direct inherits parent, rolling persisted/restored, awaiting honest", () => {
  assert.match(w, /teamHistory: team \? salaHistoryLines\(team\.messages/)
  assert.match(w, /history: salaHistoryLines\(messages, AGENT_NAMES\)/)
  assert.match(w, /topicMemory\.rollingSummary = rollingDirect/)
  assert.doesNotMatch(w, /applyRolling\(active\.id, activeChannel \? ""/)
  assert.doesNotMatch(w, /applyRolling\(item\.id, channelAgent \? ""/)
  assert.match(w, /esperando su respuesta firmada/)
  assert.match(w, /pullBridgeReplies\(\), 8000/)
  assert.match(manual, /§231 SALA SIN BLANCO MUERTO/)
})
