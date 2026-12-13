import test from "node:test"
import assert from "node:assert/strict"
import { buildChatGPTImportNotes, buildCopilotoContinuityExport, CHATGPT_IMPORT_MAX_CHARS } from "../lib/crm/chatgpt-continuity.ts"

test("ChatGPT import is labeled as owner-supplied context, not a signed agent reply", () => {
  const result = buildChatGPTImportNotes("Miguel: Continue this project\nChatGPT: Here is the plan")
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.match(result.notes, /OWNER-SUPPLIED REFERENCE/)
  assert.match(result.notes, /not a signed Copiloto assistant message/)
  assert.match(result.notes, /ChatGPT: Here is the plan/)
})

test("ChatGPT import rejects empty and oversized transcripts without truncating", () => {
  assert.deepEqual(buildChatGPTImportNotes("  "), { ok: false, reason: "empty" })
  assert.deepEqual(buildChatGPTImportNotes("x".repeat(CHATGPT_IMPORT_MAX_CHARS + 1)), { ok: false, reason: "too_long" })
})

test("Copiloto export keeps each original speaker label and warns it is not a live link", () => {
  const value = buildCopilotoContinuityExport({
    threadId: "thread-1",
    title: "Bridge",
    topicNotes: "Imported background",
    messages: [
      { role: "user", content: "Please continue" },
      { role: "assistant", agentName: "DeepSeek", content: "I reviewed the code" },
      { role: "event", eventSource: "Sala", content: "Build passed" },
    ],
  })
  assert.match(value, /does not claim this export creates a live connection/)
  assert.match(value, /Miguel\nPlease continue/)
  assert.match(value, /DeepSeek\nI reviewed the code/)
  assert.match(value, /Sala\nBuild passed/)
  assert.match(value, /Imported background/)
})
