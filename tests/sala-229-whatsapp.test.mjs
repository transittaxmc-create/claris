import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
const w = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
const manual = readFileSync("components/copiloto/how-it-works-screen.tsx", "utf8")
test("two switches per agent in person dropdown", () => {
  assert.match(w, /ACTIVATE.*participate and give its opinion/)
  assert.match(w, /PERMISSIONS FULL for/)
  assert.match(w, /opinion only/)
  assert.match(w, /setFullAccess\(agent\.id, !full\)/)
})
test("live cuadrito per working agent, honest", () => {
  assert.match(w, /lastMovement/)
  assert.match(w, /waiting for its first real step/)
  assert.match(w, /Waiting for your message/)
})
test("whatsapp chat takes the screen", () => {
  assert.match(w, /#D9FDD3/); assert.match(w, /#EFEAE2/)
  assert.doesNotMatch(w, /AGENTES — ESTADO REAL/)
})
test("226-228 intact + manual 229", () => {
  assert.match(w, /live movement/)
  assert.match(w, /This is not the specialty of /)
  assert.match(manual, /§229 SALA WHATSAPP/)
})
