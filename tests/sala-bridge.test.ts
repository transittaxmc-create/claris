/**
 * §146 — PUENTE GATEWAY → SALA: una sola Amani.
 * Ejecutar: node --experimental-strip-types --test tests/sala-bridge.test.ts
 */
import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
import {
  buildSalaBridgeRequestRow,
  extractSalaBridgeReplies,
  extractSalaGatewayText,
  planSalaBridgeImport,
} from "../lib/crm/sala-bridge.ts"
import { mergeThreadMessages } from "../lib/crm/sala-message-merge.ts"
import { chooseInitialSalaThread, isSalaConversationMessage, salaUserMessageOrigin } from "../lib/crm/sala-message-visibility.ts"

const THREAD = "11111111-2222-4333-8444-555555555555"

test("request row deposits in the real Amani's Gateway inbox, authorship explicit", () => {
  const row = buildSalaBridgeRequestRow({
    threadId: THREAD,
    threadTitle: "Debate",
    ownerText: "Amani, ¿cómo va Copiloto?",
    requestedAt: "2026-12-10T12:00:00.000Z",
  })
  assert.equal(row.sender_agent_id, "chatgpt")
  assert.equal(row.recipient_agent_id, "muse")
  assert.match(String(row.subject), /Miguel te pide respuesta, Amani/)
  const body = row.body as Record<string, unknown>
  assert.equal(body.salaBridgeRequest, true)
  assert.equal(body.salaThreadId, THREAD)
  assert.match(String(body.text), /salaBridgeReply/)
  assert.match(String(body.text), /¿cómo va Copiloto\?/)
  assert.match(String(body.text), /direct instructions have priority/i)
  assert.match(String(body.text), /SAME Sala thread/i)
  assert.match(String(body.text), /Gateway-only report is NOT delivered/i)
  assert.match(String(body.text), /Keep this exact salaThreadId/i)
  assert.match(String(row.idempotency_key), /^sala-bridge-request-v1:/)
})

test("only marked replies for the exact thread extract; mirror/request rows never import", () => {
  const rows = [
    { id: "r1", sender_agent_id: "muse", recipient_agent_id: "chatgpt", sent_at: "2026-12-10T12:05:00Z", body: { salaBridgeReply: true, salaThreadId: THREAD, text: "Aquí estoy, Miguel." } },
    { id: "r2", sender_agent_id: "muse", recipient_agent_id: "chatgpt", sent_at: "2026-12-10T12:06:00Z", body: { salaBridgeReply: true, salaThreadId: "other-thread", text: "No es de este hilo" } },
    { id: "r3", sender_agent_id: "muse", recipient_agent_id: "chatgpt", sent_at: "2026-12-10T12:07:00Z", body: { salaMirror: true, salaThreadId: THREAD, text: "espejo §123" } },
    { id: "r4", sender_agent_id: "muse", recipient_agent_id: "chatgpt", sent_at: "2026-12-10T12:08:00Z", body: { salaBridgeRequest: true, salaThreadId: THREAD, text: "petición" } },
    { id: "r5", sender_agent_id: "muse", recipient_agent_id: "chatgpt", sent_at: "2026-12-10T12:09:00Z", body: { salaBridgeReply: true, salaThreadId: THREAD, text: "   " } },
    { id: "r0", sender_agent_id: "muse", recipient_agent_id: "chatgpt", sent_at: "2026-12-10T12:01:00Z", body: { salaBridgeReply: true, salaThreadId: THREAD, text: "Primera respuesta" } },
    { id: "wrong-sender", sender_agent_id: "chatgpt", recipient_agent_id: "chatgpt", sent_at: "2026-12-10T12:02:00Z", body: { salaBridgeReply: true, salaThreadId: THREAD, text: "No es Amani" } },
    { id: "wrong-recipient", sender_agent_id: "muse", recipient_agent_id: "muse", sent_at: "2026-12-10T12:03:00Z", body: { salaBridgeReply: true, salaThreadId: THREAD, text: "No fue a ChatGPT" } },
  ]
  const replies = extractSalaBridgeReplies(rows, THREAD)
  assert.deepEqual(replies.map((r) => r.gatewayId), ["r0", "r1"])
  assert.equal(extractSalaBridgeReplies(null, THREAD).length, 0)
  assert.equal(extractSalaBridgeReplies(rows, "").length, 0)
})

test("import is idempotent by stable gateway id and paints Amani with her name", () => {
  const replies = extractSalaBridgeReplies(
    [{ id: "r1", sender_agent_id: "muse", recipient_agent_id: "chatgpt", sent_at: "2026-12-10T12:05:00Z", body: { salaBridgeReply: true, salaThreadId: THREAD, text: "Aquí estoy." } }],
    THREAD,
  )
  const first = planSalaBridgeImport(["u1"], replies, () => "7:05 AM")
  assert.equal(first.length, 1)
  assert.equal(first[0].id, "gateway-r1")
  assert.equal(first[0].agentId, "muse")
  assert.equal(first[0].agentName, "Amani")
  const second = planSalaBridgeImport(["u1", "gateway-r1"], replies, () => "7:05 AM")
  assert.equal(second.length, 0)
})

test("wiring: muse turn deposits to Gateway (no Gemini), workspace imports replies", () => {
  const aiChat = readFileSync(new URL("../app/api/ai-chat/route.ts", import.meta.url), "utf8")
  assert.match(aiChat, /OWNER AUTHORITY IS ABSOLUTE/)
  assert.match(aiChat, /REPORT DELIVERY IS TO MIGUEL/)
  assert.match(aiChat, /geminiServiceContext \+ FAST_RESPONSE_FORM/)
  assert.match(aiChat, /complete result as an assistant reply in this exact same thread/)
  assert.match(aiChat, /Gateway delivery is never completion/)
  const museBlock = aiChat.slice(aiChat.indexOf('if (provider === "muse")'), aiChat.indexOf('const apiKey = await getBuiltInAgentKey("gemini")'))
  assert.match(museBlock, /buildSalaBridgeRequestRow/)
  assert.match(museBlock, /bridgeNotice: true/)
  assert.doesNotMatch(museBlock, /generativelanguage/)
  const workspace = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
  assert.match(workspace, /\/api\/agents\/sala-bridge\?threadId=/)
  assert.match(workspace, /bridgeNotice/)
  const bridgeRoute = readFileSync(new URL("../app/api/agents/sala-bridge/route.ts", import.meta.url), "utf8")
  assert.match(bridgeRoute, /agentReplies: signedAgentReplies/)
  assert.match(workspace, /agentReplies/)
  assert.match(bridgeRoute, /\.eq\("sender_agent_id", "muse"\)/)
  assert.match(bridgeRoute, /\.in\("recipient_agent_id", \["chatgpt", "muse", "meta", "deepseek"/)
  const bridgeCore = readFileSync(new URL("../lib/crm/sala-bridge.ts", import.meta.url), "utf8")
  assert.match(bridgeCore, /r\.recipient_agent_id !== "chatgpt"/)
  const keys = readFileSync(new URL("../lib/crm/agent-keys.ts", import.meta.url), "utf8")
  assert.doesNotMatch(keys, /muse: geminiStatus/)
})


test("a stale cloud poll never removes messages already visible in the Sala", () => {
  const local = [
    { id: "user-1", role: "user", content: "Hola" },
    { id: "reply-1", role: "assistant", content: "Respuesta recién recibida" },
  ]
  const staleCloud = [
    { id: "user-1", role: "user", content: "Hola" },
  ]
  const merged = mergeThreadMessages(local, staleCloud)
  assert.deepEqual(merged.map((message) => message.id), ["user-1", "reply-1"])
  assert.equal(merged[1].content, "Respuesta recién recibida")
})

test("cloud poll adds unseen messages once and refreshes metadata without duplication", () => {
  const local = [{ id: "m1", content: "Hola", verified: false }]
  const remote = [
    { id: "m1", content: "Hola", verified: true },
    { id: "m2", content: "Respuesta", verified: true },
  ]
  const merged = mergeThreadMessages(local, remote)
  assert.deepEqual(merged, remote)
  assert.equal(mergeThreadMessages(merged, remote).length, 2)
})

test("Sala transcript hides operational clutter but preserves real conversation and closing records", () => {
  assert.equal(isSalaConversationMessage({ role: "user" }), true)
  assert.equal(isSalaConversationMessage({ role: "assistant" }), true)
  assert.equal(isSalaConversationMessage({ role: "event", eventSource: "workspace" }), false)
  // §227: live started/failed/completed agent movement is visible in the transcript.
  assert.equal(isSalaConversationMessage({ role: "event", eventSource: "Amani", eventStatus: "started" }), true)
  assert.equal(isSalaConversationMessage({ role: "event", eventSource: "Amani", eventStatus: "info" }), false)
  assert.equal(isSalaConversationMessage({ role: "event", eventSource: "workspace", eventStatus: "failed" }), true)
  assert.equal(isSalaConversationMessage({ role: "event", eventSource: "Amani", eventStatus: "completed" }), true)
  assert.equal(isSalaConversationMessage({ role: "event", eventSource: "closing summary" }), true)
  assert.equal(isSalaConversationMessage({ role: "event", eventSource: "finalizar proyecto" }), true)
  assert.equal(isSalaConversationMessage({ role: "event", eventSource: "resumen automático" }), true)
})

test("Gemini never borrows the OpenAI key or silently changes provider identity", () => {
  const keys = readFileSync(new URL("../lib/crm/agent-keys.ts", import.meta.url), "utf8")
  assert.match(keys, /gemini:\s*\(\)\s*=>\s*\(process\.env\.GEMINI_API_KEY\s*\|\|\s*""\)\.trim\(\)/)
  assert.match(keys, /return cfg\.keys\[id\] \|\| customAliasAgent\(cfg, id\)\?\.apiKey \|\| ENV_FALLBACK\[id\]\(\)/)
  assert.doesNotMatch(keys, /gemini:\s*\(\)\s*=>[^\n]*OPENAI_API_KEY/)
})


test("initial Sala load restores the selected empty thread instead of jumping into old conversations", () => {
  const threads = [
    { id: "old-full", messages: [{ id: "m1" }] },
    { id: "new-empty", messages: [] },
    { id: "older-empty", messages: [] },
  ]
  assert.equal(chooseInitialSalaThread(threads, "new-empty")?.id, "new-empty")
  assert.equal(chooseInitialSalaThread(threads, "missing-id")?.id, "new-empty")
  assert.equal(chooseInitialSalaThread(threads, null)?.id, "new-empty")
  const oldTest = [
    { id: "legacy-test", messages: [
      { role: "user", content: "PRUEBA DE MIGUEL — pasada por Amani a Gemini" },
      { role: "assistant", content: "Gemini test reply" },
    ] },
    { id: "clean-room", messages: [] },
  ]
  assert.equal(chooseInitialSalaThread(oldTest, "legacy-test")?.id, "clean-room")
  const realConversation = [
    { id: "real-chat", messages: [{ role: "user", content: "Hola Gemini, revisa esto." }] },
    { id: "clean-room", messages: [] },
  ]
  assert.equal(chooseInitialSalaThread(realConversation, "real-chat")?.id, "real-chat")
  assert.equal(chooseInitialSalaThread([{ id: "only-old", messages: [{ id: "m1" }] }], null), null)
})


test("legacy Sala test prompts are not attributed to Miguel", () => {
  assert.equal(salaUserMessageOrigin("PRUEBA DE MIGUEL — pasada por Amani a Gemini en la Sala del CRM"), "amani")
  assert.equal(salaUserMessageOrigin("ORDEN DE MIGUEL — pasada por Amani a Gemini"), "amani")
  assert.equal(salaUserMessageOrigin("[INICIAR DEBATE — el brief común va a todos los agentes]"), "system")
  assert.equal(salaUserMessageOrigin("[SLASH /ideas — propuestas al instante]"), "system")
  assert.equal(salaUserMessageOrigin("Hola Gemini, revisa este archivo."), "owner")
})


test("legacy Gateway report fields are extracted, bounded, and obvious secrets are redacted", () => {
  const text = extractSalaGatewayText({
    reporte: "Informe de prueba",
    texto: "Hallazgos principales",
    deliverable: "Resumen final",
    text: "api_key=FAKESECRET123456",
  })
  assert.match(text, /Informe de prueba/)
  assert.match(text, /Hallazgos principales/)
  assert.match(text, /Resumen final/)
  assert.doesNotMatch(text, /sk-[A-Za-z0-9_-]{12,}/)
  assert.doesNotMatch(text, /FAKESECRET123456/)
  assert.equal(extractSalaGatewayText({ unrelated: { secret: "do not stringify" } }), "")
})

test("thread-linked report payloads from Amani are imported even when legacy fields are not body.text", () => {
  const rows = [{
    id: "legacy-report-1",
    sender_agent_id: "muse",
    recipient_agent_id: "chatgpt",
    sent_at: "2026-12-14T12:00:00Z",
    body: { salaThreadId: THREAD, reporte: "Reporte de Amani", texto: "Hallazgos del trabajo" },
  }]
  const replies = extractSalaBridgeReplies(rows, THREAD)
  assert.equal(replies.length, 1)
  assert.match(replies[0].text, /Reporte de Amani/)
  assert.match(replies[0].text, /Hallazgos del trabajo/)
  assert.equal(extractSalaBridgeReplies(rows, "22222222-3333-4444-8555-666666666666").length, 0)
})

test("Gateway UI feed uses the normalized report text extractor and keeps unthreaded reports separate", () => {
  const feedRoute = readFileSync(new URL("../app/api/agents/gateway-feed/route.ts", import.meta.url), "utf8")
  const bridgeRoute = readFileSync(new URL("../app/api/agents/sala-bridge/route.ts", import.meta.url), "utf8")
  const workspace = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
  assert.match(feedRoute, /extractSalaGatewayText\(body\)/)
  assert.match(feedRoute, /CRM_OWNER_USER_ID/)
  assert.match(bridgeRoute, /extractSalaGatewayText\(row\.body\)/)
  assert.match(workspace, /no Sala thread ID was supplied/)
  assert.match(workspace, /item\.content/)
})
