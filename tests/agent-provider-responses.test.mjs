import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const source = readFileSync("app/api/ai-chat/route.ts", "utf8")

function section(name, nextName) {
  const start = source.indexOf(`async function ${name}(`)
  assert.notEqual(start, -1, `${name} exists`)
  const end = source.indexOf(`async function ${nextName}(`, start + 1)
  return source.slice(start, end === -1 ? source.length : end)
}

test("Anthropic keeps its abort timer alive until response body parsing finishes", () => {
  const body = section("answerWithAnthropic", "answerWithOpenAICompatible")
  assert.ok(body.indexOf("await response.json()") < body.indexOf("clearTimeout(timer)\n  const reply"))
  assert.match(body, /await response\.text\(\)\s*clearTimeout\(timer\)/)
  assert.doesNotMatch(body, /finally\s*\{\s*clearTimeout\(timer\)/)
})

test("OpenAI-compatible agents keep their abort timer alive through body parsing", () => {
  const body = section("answerWithOpenAICompatible", "answerWithOpenRouter")
  assert.ok(body.indexOf("await response.json()") < body.indexOf("clearTimeout(timer)\n  const reply"))
  assert.match(body, /await response\.text\(\)\s*clearTimeout\(timer\)/)
  assert.doesNotMatch(body, /finally\s*\{\s*clearTimeout\(timer\)/)
})

for (const [name, next] of [
  ["answerWithOpenRouter", "answerWithFreePackage"],
  ["answerWithFreePackage", "answerWithCohere"],
  ["answerWithCohere", "answerWithAntigravity"],
]) {
  test(`${name} keeps per-model timeout active while reading provider body`, () => {
    const body = section(name, next)
    const parse = body.indexOf("await response.json()")
    const clear = body.indexOf("clearTimeout(timer)", parse)
    const okBranch = body.indexOf("if (!response.ok)")
    assert.ok(okBranch >= 0 && parse > okBranch)
    assert.ok(clear > parse)
    assert.ok(body.indexOf("clearTimeout(timer)", body.indexOf("catch")) >= 0)
  })
}

test("direct providers never turn empty text into a successful placeholder answer", () => {
  const anthropic = section("answerWithAnthropic", "answerWithOpenAICompatible")
  const openai = section("answerWithOpenAICompatible", "answerWithOpenRouter")
  assert.match(anthropic, /if \(!reply\.trim\(\)\)[\s\S]*?status: 502/)
  assert.match(openai, /typeof reply !== "string" \|\| !reply\.trim\(\)[\s\S]*?status: 502/)
  assert.doesNotMatch(anthropic + openai, /Could not generate a response/)
})


test("Sala WhatsApp reply is quoted, persisted, and routed only to the quoted agent", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  const route = readFileSync("app/api/agent-threads/route.ts", "utf8")
  assert.match(workspace, /replyTo\?: \{ messageId: string; senderName: string; preview: string; agentId\?: ProviderId \}/)
  assert.match(workspace, /const replyOnlyIds = opts\?\.replyTo\?\.agentId \? \[opts\.replyTo\.agentId\] : null/)
  assert.match(workspace, /const activeIds = replyOnlyIds \|\|/)
  assert.match(workspace, /WHATSAPP REPLY — respond directly to this exact message/)
  assert.match(workspace, /Replying to \{replyTarget\.senderName\}/)
  assert.match(workspace, /message\.replyTo && <div/)
  assert.match(route, /invalid_reply_reference/)
  assert.match(route, /reply_agent_mismatch/)
  assert.match(route, /\.\.\.\(replyTo \? \{ replyTo \} : \{\}\)/)
})

test("live activity motion is driven by real provider SSE token timestamps and freezes without new output", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  assert.match(workspace, /setLastTokenAt\(\(current\) => \(\{ \.\.\.current, \[id\]: Date\.now\(\) \}\)\)/)
  assert.match(workspace, /nowTick - \(lastTokenAt\[id\] as number\) < 7000/)
  assert.match(workspace, /sin señal nueva del proveedor · indicador detenido/)
  assert.match(workspace, /sala-live-sweep/)
  assert.match(workspace, /type: "token"/)
})


test("Gateway inbox surfaces report payload fields beyond body.text without misassigning unthreaded reports", () => {
  const bridge = readFileSync("lib/crm/sala-bridge.ts", "utf8")
  const route = readFileSync("app/api/agents/gateway-feed/route.ts", "utf8")
  const salaBridgeRoute = readFileSync("app/api/agents/sala-bridge/route.ts", "utf8")
  assert.match(bridge, /\["text", "texto", "reporte", "report", "deliverable", "result", "summary", "content", "message"\]/)
  assert.match(bridge, /body\.salaThreadId !== threadId/)
  assert.match(route, /crmSupabaseAdminReady/)
  assert.match(route, /\.limit\(100\)/)
  assert.match(route, /content,/)
  assert.match(route, /threadId: typeof body\.salaThreadId/)
  assert.match(salaBridgeRoute, /extractSalaGatewayText\(row\.body\)/)
})

test("Gateway report inbox redacts obvious API secrets before display", () => {
  const bridge = readFileSync("lib/crm/sala-bridge.ts", "utf8")
  assert.match(bridge, /REDACTED SECRET/)
  assert.match(bridge, /client\[_ \\-\]\?secret|access/)
})
