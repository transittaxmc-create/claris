import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const health = readFileSync(new URL("../app/api/agents/health/route.ts", import.meta.url), "utf8")
const aiChat = readFileSync(new URL("../app/api/ai-chat/route.ts", import.meta.url), "utf8")
const workspace = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")

test("§282 DeepSeek direct uses deepseek-flash in chat and Test/health, retired alias gone", () => {
  assert.match(aiChat, /model: "deepseek-flash"/)
  assert.match(health, /deepseek: \{ keyId: "deepseek", endpoint: "https:\/\/api\.deepseek\.com", model: "deepseek-flash" \}/)
  assert.doesNotMatch(aiChat, /deepseek-chat/)
  assert.doesNotMatch(health, /deepseek-chat/)
})

test("§282 DeepSeek signs with the real model that answered", () => {
  assert.match(aiChat, /signWithModel: true/)
  assert.match(aiChat, /streamedOai\?\.model/)
  assert.match(aiChat, /DeepSeek-V4\.1-Flash-1214 \(DeepSeek\)/)
  assert.match(aiChat, /model: returnedModel, modelName/)
  // OpenAI/Grok neighbours keep their previous signature behaviour.
  assert.equal((aiChat.match(/signWithModel: false/g) || []).length, 2)
})

test("§282 Test/health reports requested and response model", () => {
  assert.match(health, /requestedModel: route\.model/)
  assert.match(health, /responseModel: typeof d\?\.model === "string" \? d\.model : null/)
})

test("§282 Sala specialty description names the new version and strengths, in English", () => {
  assert.match(workspace, /name: "DeepSeek", description: "DeepSeek V4\.1 Flash 1214 — code and logic, complete projects and screen design with fewer instructions, parallel tools, long agent work"/)
  assert.match(aiChat, /SPECIALTY: DeepSeek V4\.1 Flash 1214 — code and logic, complete projects and screen design with fewer instructions, parallel tools and long agent work/)
})
