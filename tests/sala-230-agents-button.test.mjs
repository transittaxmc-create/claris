import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
const amani = readFileSync("components/copiloto/crm/amani.tsx", "utf8")
const styles = readFileSync("components/copiloto/crm/crm-styles.ts", "utf8")
const ai = readFileSync("components/copiloto/ai-screen.tsx", "utf8")
const w = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
const manual = readFileSync("components/copiloto/how-it-works-screen.tsx", "utf8")
test("header door says AGENTS in letters, gold pill, opens /agents", () => {
  assert.match(amani, /am-agents-label/)
  assert.match(amani, /tx\("AGENTS"\)/)
  assert.match(amani, /window\.location\.assign\("\/agents"\)/)
  assert.match(styles, /top-actions \.amanibtn\{width:58px;height:44px;border-radius:999px;background:var\(--yellow\)/)
})
test("ai screen door also labeled AGENTS gold", () => {
  assert.match(ai, /href="\/agents"/)
  assert.match(ai, /> AGENTS/)
  assert.match(ai, /#F5C518/)
})
test("manual 230, 229 intact", () => {
  assert.match(manual, /§230 BOTÓN AGENTS VISIBLE/)
  assert.match(manual, /§229 SALA WHATSAPP/)
})

test("conversation pills moved into Team conversation dropdown", () => {
  assert.match(w, /convMenuOpen/)
  assert.match(w, /aria-label="Choose a conversation"/)
  assert.doesNotMatch(w, /overflow-x-auto border-b border-slate-200 bg-\[#F7F9FC\]/)
})
test("message text readable on white bubble (no white on white)", () => {
  assert.match(w, /rounded-tl-md text-\[#172B45\]/)
  assert.doesNotMatch(w, /rounded-tl-md text-slate-50/)
  assert.doesNotMatch(w, /<strong key=\{key\} className="font-semibold text-white"/)
  assert.doesNotMatch(w, /blocks\.length\} className="font-semibold text-white"/)
})

test("composer fixed, taller downward, no tap-avatar row", () => {
  assert.match(w, /z-30 mt-auto shrink-0 border-t/) // §231: composer pegado abajo sin blanco muerto
  assert.match(w, /rows=\{2\}/)
  assert.match(w, /min-h-\[56px\]/) // §246 composer compacto, conversación ≥65%
  assert.doesNotMatch(w, /Tap an avatar to see that agent live/)
})
test("brief card compact, movement label only with events", () => {
  assert.doesNotMatch(w, /mt-10 max-w-\[1080px\]/)
  assert.match(w, /workingIds\.length > 0 && <div[^>]*>MOVIMIENTO EN VIVO/)
})
