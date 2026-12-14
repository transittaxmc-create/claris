import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const ui = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
const route = readFileSync("app/api/ai-chat/route.ts", "utf8")

test("§151 WhatsApp bubbles: Miguel right, agents left, time inside", () => {
  assert.match(ui, /max-w-\[96%\] rounded-2xl rounded-tr-md/)
  assert.match(ui, /w-full max-w-full rounded-2xl rounded-tl-md/)
  assert.match(ui, /text-\[21px\] leading-9/)
  assert.doesNotMatch(ui, /max-w-\[94%\] flex-1/)
})

test("§151 clutter gone: no filter bar, no last-answer bar, no toolbar", () => {
  assert.doesNotMatch(ui, /Filter the thread by agent/)
  assert.doesNotMatch(ui, /Last answer:/)
  assert.doesNotMatch(ui, /CLOSE CONVERSATION/)
  assert.doesNotMatch(ui, /Reaccionar con/)
})

test("§151 usable answer: copy button on every bubble", () => {
  assert.match(ui, /navigator\.clipboard\?\.writeText\(message\.content\)/)
  assert.match(ui, /aria-label="Copy this message"/)
})

test("§151 short and precise, outside the app welcome — brief and server", () => {
  assert.match(ui, /SHORT and PRECISE/)
  assert.match(ui, /OUTSIDE THE APP TOO/)
  assert.match(ui, /ready to copy/)
  assert.match(route, /SHORT and PRECISE/)
  assert.match(route, /OUTSIDE it/)
  assert.match(route, /ready to copy/)
  assert.match(ui, /NO closing ceremony on a normal reply/)
})

test("§151 §150 intact: FULL access switch and executor", () => {
  assert.match(ui, /FULL access — one switch per agent/)
  assert.match(route, /executeAgentActions\(finalReply, provider, threadId/)
})
