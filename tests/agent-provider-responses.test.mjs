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

test("Sala round always releases the composer lock after unexpected errors", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  const start = workspace.indexOf("const runRound = async")
  const end = workspace.indexOf("\n  const runDirectChat", start)
  assert.ok(start >= 0 && end > start)
  const round = workspace.slice(start, end)
  const sendingOn = round.indexOf("setSending(true)")
  const outerTry = round.indexOf("try {", sendingOn)
  const outerFinally = round.lastIndexOf("finally {")
  assert.ok(sendingOn >= 0 && outerTry > sendingOn, "round work is guarded after the sending lock is enabled")
  assert.ok(outerFinally > outerTry, "round has an outer finally block")
  const cleanup = round.slice(outerFinally)
  assert.match(cleanup, /setSending\(false\)/)
  assert.match(cleanup, /setWorkingIds\(\[\]\)/)
  assert.match(cleanup, /liveAbortRef\.current = null/)
})

test("each agent's initial activity write is inside its guarded request lifecycle", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  const start = workspace.indexOf("const runOne = async")
  const end = workspace.indexOf("// §92: ONE round", start)
  const runOne = workspace.slice(start, end)
  assert.ok(runOne.indexOf("try {") < runOne.indexOf("const resultPromise = callAgent"))
  assert.ok(runOne.indexOf("const resultPromise = callAgent") < runOne.indexOf("await addEvent(AGENT_NAMES[id] + \" empezó a trabajar\""))
  assert.match(runOne, /finally \{[\s\S]*?setWorkingIds\(\(current\) => current\.filter/)
})


test("Sala client deadline is longer than provider package budgets and always bounded", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  const route = readFileSync("app/api/ai-chat/route.ts", "utf8")
  assert.match(workspace, /AbortSignal\.timeout\(45000\)/)
  assert.match(route, /export const maxDuration = 50/)
  assert.match(route, /const ANTIGRAVITY_BUDGET_MS = 35000/)
  assert.doesNotMatch(route, /ANTIGRAVITY_BUDGET_MS = 270000/)
})

test("Sala reports timeout, cancellation and invalid provider responses instead of hanging", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  const start = workspace.indexOf("const requestAgent = async")
  const end = workspace.indexOf("// §92: the FULL transcript builder", start)
  const request = workspace.slice(start, end)
  assert.match(request, /Provider timed out after 45 seconds/)
  assert.match(request, /Request paused or cancelled/)
  assert.match(request, /invalid or empty response/)
  assert.match(request, /!data\.reply\.trim\(\)/)
})

test("Cloud transcript persistence cannot hold the agent before provider execution for 15 seconds", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  const saveStart = workspace.indexOf("const saveCloud = useCallback")
  const saveEnd = workspace.indexOf("\n  const signInToWorkspace", saveStart)
  const save = workspace.slice(saveStart, saveEnd)
  assert.match(save, /signal: AbortSignal\.timeout\(8000\)/)
  assert.doesNotMatch(save, /signal: AbortSignal\.timeout\(15000\)/)
})


test("Sala prioritizes provider response over cloud transcript persistence", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  const start = workspace.indexOf("const runDirectChat = async")
  const end = workspace.indexOf("const runIdeas = async", start)
  const direct = workspace.slice(start, end)
  assert.match(direct, /const topicReady = cloudState === "saved"/)
  assert.ok(direct.indexOf("await requestAgent(agent, payload") < direct.indexOf("await saveCloud(threadId, [agent]"))
  assert.doesNotMatch(direct.slice(0, direct.indexOf("await requestAgent(agent, payload")), /saveCloud\(/)
  assert.match(direct, /void saveCloud\(threadId, \[agent\], nextMessages/)
})

test("Sala speed budgets are bounded below one minute", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  const route = readFileSync("app/api/ai-chat/route.ts", "utf8")
  assert.match(workspace, /AbortSignal\.timeout\(45000\)/)
  assert.match(route, /export const maxDuration = 50/)
  assert.match(route, /const ANTIGRAVITY_BUDGET_MS = 35000/)
  assert.match(route, /opts\.start \+ 25000/)
})


test("WhatsApp-style reply preserves the quoted message and routes an agent reply only to that agent", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  assert.match(workspace, /replyTo\?: \{ messageId: string; senderName: string; preview: string; agentId\?: ProviderId \}/)
  assert.match(workspace, /const replyOnlyIds = opts\?\.replyTo\?\.agentId \? \[opts\.replyTo\.agentId\] : null/)
  assert.match(workspace, /const activeIds = replyOnlyIds \|\|/)
  assert.match(workspace, /WHATSAPP-STYLE REPLY — respond to this exact message/)
  assert.match(workspace, /Replying to \{replyTarget\.senderName\}/)
  assert.match(workspace, /setReplyTarget\(\{ messageId: message\.id/)
})

test("reply metadata is retained in the message history and shown as a quoted bubble", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  assert.match(workspace, /opts\?\.replyTo \? \{ replyTo: opts\.replyTo \} : \{\}/)
  assert.match(workspace, /message\.replyTo && <div/)
  assert.match(workspace, /message\.replyTo\.preview/)
})

test("live indicator represents an in-flight provider request, not a fabricated completion percentage", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  assert.match(workspace, /solicitud activa al proveedor — esperando respuesta/)
  assert.match(workspace, /sala-request-sweep/)
  assert.match(workspace, /AbortSignal\.timeout\(45000\)/)
})
