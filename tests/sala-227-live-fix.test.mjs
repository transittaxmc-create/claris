// §227 (Miguel, 2026-12-13): «se ve igual como estaba antes» y
// Amani encendida debe responder DENTRO del hilo de la Sala.
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8")
const workspace = read("../components/copiloto/agent-workspace.tsx")
const visibility = read("../lib/crm/sala-message-visibility.ts")
const aiChat = read("../app/api/ai-chat/route.ts")
const bridge = read("../app/api/agents/sala-bridge/route.ts")

test("el movimiento en vivo se ve dentro del hilo, no solo en el panel", () => {
  assert.match(visibility, /source === "sala en vivo"/)
  assert.match(visibility, /eventStatus === "started"/)
  assert.match(visibility, /eventStatus === "failed"/)
})

test("estado en vivo visible en el teléfono: header y barra fija", () => {
  assert.doesNotMatch(workspace, /hidden items-center gap-1\.5 text-\[10px\]/)
  assert.match(workspace, /fixed inset-0 flex h-\[100dvh\]/)
  assert.match(workspace, /Waiting for your message/)
})

test("toda respuesta de agente se firma en el servidor antes de guardar", () => {
  assert.match(aiChat, /signAgentProvenance\(\s*signingSecret,\s*provider,\s*threadId,\s*finalReply,/)
  assert.match(aiChat, /claude-sonnet-5-5/)
})

test("la respuesta de Amani cae firmada dentro del hilo y persiste", () => {
  assert.match(bridge, /signAgentProvenance\(\s*signingSecret,\s*"muse",\s*threadId,\s*reply\.text,\s*"Amani",/)
  assert.doesNotMatch(workspace, /if \(!threadId \|\| !participants\.includes\("muse"\)\) return/)
  assert.match(workspace, /\[\.\.\.participantsRef\.current, "muse" as ProviderId\]/)
})
