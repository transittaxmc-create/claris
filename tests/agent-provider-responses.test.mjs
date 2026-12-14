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
  const parse = body.indexOf("await response.json().catch(() => null)")
  const clear = body.indexOf("clearTimeout(timer)", parse)
  assert.ok(parse >= 0 && clear > parse)
  assert.match(body, /readProviderStream\(response, anthropicDeltaFromChunk, emitAnthropic\)\.catch\(\(\) => null\)/)
  assert.doesNotMatch(body, /finally\s*\{\s*clearTimeout\(timer\)/)
})

test("OpenAI-compatible agents keep their abort timer alive through body parsing", () => {
  const body = section("answerWithOpenAICompatible", "answerWithOpenRouter")
  const parse = body.indexOf("await response.json().catch(() => null)")
  const clear = body.indexOf("clearTimeout(timer)", parse)
  assert.ok(parse >= 0 && clear > parse)
  assert.match(body, /readProviderStream\(response, openAiDeltaFromChunk, emitOai\)\.catch\(\(\) => null\)/)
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


test("WhatsApp reply references are stored with the exact original message", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  const route = readFileSync("app/api/agent-threads/route.ts", "utf8")
  assert.match(workspace, /replyTo\?: \{ id: string; author: string; preview: string; agentId\?: ProviderId \}/)
  assert.match(workspace, /setReplyTarget\(\{ id: message\.id, author/)
  assert.match(workspace, /message\.replyTo\.preview/)
  assert.match(route, /invalid_reply_reference/)
  assert.match(route, /\.\.\.\(replyTo \? \{ replyTo \} : \{\}\)/)
})

test("replying to an agent message routes the continuation only to that agent", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  assert.match(workspace, /const targetedReplyAgent = opts\?\.replyTo\?\.agentId/)
  assert.match(workspace, /const activeIds = targetedReplyPaused\s*\?\s*\[\]\s*:\s*targetedReplyAgent\s*\?\s*\[targetedReplyAgent\]/)
  assert.match(workspace, /const coordinator: ProviderId \| "none" = targetedReplyAgent \? "none"/)
})

test("live activity line moves only while real SSE signals are fresh", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  assert.match(workspace, /setLastMovementAt\(\(current\) => \(\{ \.\.\.current, \[id\]: signalAt \}\)\)/)
  assert.match(workspace, /nowTick - signalAt <= 5000/)
  assert.match(workspace, /signalFresh && <div className="h-full w-1\/3/)
  assert.match(workspace, /no new signal · waiting for response/)
  assert.match(workspace, /setLastMovementAt\(\(current\) => \{ const next = \{ \.\.\.current \}; delete next\[id\]; return next \}\)/)
})

test("direct agent chats also feed the live activity indicator from actual streamed events", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  const start = workspace.indexOf("const runDirectChat = async")
  const end = workspace.indexOf("const openDirectChat =", start)
  const direct = workspace.slice(start, end)
  assert.match(direct, /setLastMovementAt\(\(current\) => \(\{ \.\.\.current, \[agent\]: signalAt \}\)\)/)
  assert.match(direct, /setPartialText\(\(current\) => \(\{ \.\.\.current, \[agent\]/)
})


test("group conversations can be displayed as independent side-by-side agent columns", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  assert.match(workspace, /Side-by-side conversations/)
  assert.match(workspace, /participants\.map\(\(id\) => \{/)
  assert.match(workspace, /h-\[min\(68vh,760px\)\].*overflow-hidden/)
  assert.match(workspace, /columnMessages = messages\.filter/)
  assert.match(workspace, /Send only to /)
})

test("messages sent from an agent column are persisted as addressed only to that agent", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  const route = readFileSync("app/api/agent-threads/route.ts", "utf8")
  assert.match(workspace, /targetAgentId: recipient/)
  assert.match(workspace, /message\.targetAgentId === id/)
  assert.match(route, /invalid_target_agent/)
  assert.match(route, /\.\.\.\(targetAgentId \? \{ targetAgentId \} : \{\}\)/)
})


test("external Gateway agent replies carry signed provenance before CRM thread persistence", () => {
  const bridge = readFileSync("app/api/agents/sala-bridge/route.ts", "utf8")
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  assert.match(bridge, /const signedAgentReplies = agentReplies\.map/)
  assert.match(bridge, /signAgentProvenance\(\s*signingSecret,\s*reply\.agentId,\s*threadId,\s*reply\.text/)
  assert.match(bridge, /agentReplies: signedAgentReplies/)
  assert.match(workspace, /agentName: reply\.agentName, \.\.\.\(reply\.provenance/)
})

test("Gateway imported agent replies are not treated as Amani or ChatGPT", () => {
  const bridge = readFileSync("app/api/agents/sala-bridge/route.ts", "utf8")
  assert.match(bridge, /row\.sender_agent_id === "chatgpt" \? "openai" : row\.sender_agent_id === "claude" \? "anthropic" : row\.sender_agent_id/)
  assert.match(bridge, /AGENT_NAMES_BRIDGE\[row\.sender_agent_id\]/)
})


test("a reply to an owner message from a specific panel stays with that panel agent", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  assert.match(workspace, /quoteMessage = \(message: ChatMessage, panelAgentId\?: ProviderId\)/)
  assert.match(workspace, /reply\?\.agentId \|\| reply\?\.panelAgentId \|\| panelAgent/)
  assert.match(workspace, /reply\.agentId \|\| reply\.panelAgentId/)
})


test("Gateway monitor is owner-only and lists traffic for every agent identity", () => {
  const feed = readFileSync("app/api/agents/gateway-feed/route.ts", "utf8")
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  assert.match(feed, /CRM_OWNER_USER_ID/)
  assert.match(feed, /userId !== ownerId/)
  assert.match(feed, /crmSupabaseAdminReady/)
  assert.match(feed, /GATEWAY_AGENT_NAMES/)
  assert.match(feed, /\.limit\(100\)/)
  assert.match(feed, /hasAttachments: attachments\.length > 0/)
  assert.doesNotMatch(feed, /dataUrl/)
  assert.match(workspace, /AGENT GATEWAY · ALL AGENTS/)
  assert.match(workspace, /item\.acknowledgedBy/)
  assert.match(workspace, /item\.hasAttachments/)
})


test("each side-by-side agent header has its own timer and real-signal motion line", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  assert.match(workspace, /const panelWorking = workingIds\.includes\(id\)/)
  assert.match(workspace, /const panelElapsed = panelWorking/)
  assert.match(workspace, /const panelSignalFresh = Boolean\(panelWorking && panelSignalAt && nowTick - panelSignalAt <= 5000\)/)
  assert.match(workspace, /Live signal/)
  assert.match(workspace, /No new signal · waiting/)
  assert.match(workspace, /animate-\[sala-token-travel_1\.1s_linear_infinite\]/)
})


test("one-agent messages are visibly labeled with their destination in the shared transcript", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  assert.match(workspace, /message\.targetAgentId \? "You → " \+ AGENT_NAMES\[message\.targetAgentId\]/)
})


test("a quoted reply cannot accidentally be sent from a different agent column", () => {
  const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  assert.match(workspace, /replyLockedToOtherPanel/)
  assert.match(workspace, /Reply is addressed to /)
  assert.match(workspace, /reply\?\.agentId && reply\.agentId !== panelAgent/)
})
