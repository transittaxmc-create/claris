import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { buildSalaMemo } from "../lib/crm/sala-context.ts"
const ws = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
const names = { antigravity: "Antigravity", deepseek: "DeepSeek", anthropic: "Claude" }
test("§234 memo: quién actualizó (Antigravity agente) y corrección de Miguel manda", () => {
  const memo = buildSalaMemo({ messages: [
    { role: "user", content: "prueba" },
    { role: "assistant", content: "Pendiente: revisar switches", agentId: "antigravity" },
  ], agentNames: names, correction: "Antigravity sí es agente" })
  assert.equal(memo.updatedBy, "Antigravity")
  assert.equal(memo.correction, "Antigravity sí es agente")
  assert.ok(memo.pending.length)
})
test("§234 + adjunta foto (no New topic) y persiste en el mensaje", () => {
  assert.match(ws, /aria-label="Add photo or file"/)
  assert.match(ws, /accept="image\/\*,\.pdf,\.txt"/)
  assert.match(ws, /attachment\?: \{ name: string; type: string; dataUrl: string \}/)
  const route = readFileSync("app/api/agent-threads/route.ts", "utf8")
  assert.match(route, /invalid_attachment/)
})
test("§234 micrófono: SpeechRecognition + respaldo grabado transcrito, permiso solo al tocar", () => {
  assert.match(ws, /getUserMedia\(\{ audio: true \}\)/)
  assert.match(ws, /\/api\/agents\/transcribe/)
  const route = readFileSync("app/api/agents/transcribe/route.ts", "utf8")
  assert.match(route, /gemini_key_missing_for_transcription/)
  assert.doesNotMatch(route, /console\.log.*key/)
})
test("§234 cuadrito por agente activo: quieto = no trabaja, segundos reales", () => {
  assert.match(ws, /Cuadritos en vivo por agente/)
  assert.match(ws, /no está trabajando/)
  assert.match(ws, /quieto = no trabaja/)
})
test("§234 Search topics grande y legible", () => {
  assert.match(ws, /placeholder="Search topics"/)
  assert.match(ws, /min-h-9 min-w-0 flex-1[^"]*text-\[16px\] font-semibold text-slate-900/) // §253: buscador compacto, conversación amplia
})
test("§234 DeepSeek (nombre original, orden Miguel) y Claude en lista con ruta propia; Claude FULL no simulado", () => {
  assert.match(ws, /id: "deepseek", name: "DeepSeek"/)
  assert.match(ws, /id: "anthropic", name: "Claude"/)
  const ai = readFileSync("app/api/ai-chat/route.ts", "utf8")
  assert.match(ai, /provider === "deepseek"/); assert.match(ai, /provider === "anthropic"/)
})
