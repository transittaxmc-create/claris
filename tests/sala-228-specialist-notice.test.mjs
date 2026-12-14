import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
const routing = readFileSync("lib/crm/sala-expertise-routing.ts", "utf8")
const manual = readFileSync("components/copiloto/how-it-works-screen.tsx", "utf8")

test("specialties defined per agent incl. design/code/tax", () => {
  assert.match(routing, /anthropic: "product design/)
  assert.match(routing, /deepseek: "programming, code/)
  assert.match(routing, /gemini: "research, documents, PDFs, images, accounting, tax/)
  assert.match(routing, /export function scoreSpecialists/)
})

test("smart notice names the specialist and offers ACTIVATE only (FULL is Miguel tap)", () => {
  assert.match(workspace, /Esto no es especialidad de /)
  assert.match(workspace, /El especialista para esto es /)
  assert.match(workspace, /Activar a \{AGENT_NAMES\[specialistOffer\.specialistId\]\} y pasarle esto \(ACTIVATE\)/)
  assert.match(workspace, /Seguir con \{specialistOffer\.activeNames\}/)
  assert.match(workspace, /score >= 4/)
  assert.match(workspace, /activeBest === 0/)
})

test("nothing auto-activates: offer only runs on Miguel tap", () => {
  assert.match(workspace, /setSpecialistOffer\(\{ content, specialistId: outside\.id, activeNames \}\)/)
  assert.match(workspace, /skipOffer: true, alreadyPosted: true/)
})

test("manual documents 228", () => {
  assert.match(manual, /§228 AVISO INTELIGENTE DE ESPECIALIDAD/)
})
