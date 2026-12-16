// §248 Gateway para todos + SSE primer texto (Miguel 2026-12-13).
// Ejecutar: node --experimental-strip-types --test tests/sala-248-gateway-sse.test.ts
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
  GATEWAY_NEW_IDENTITIES,
  ackGatewayInstruction,
  buildGatewayAckPatch,
  buildGatewayInstructionRow,
  buildGatewayReplyRow,
  gatewayIdentityFor,
  recordGatewayTurn,
} from "../lib/crm/gateway-channel.ts"
import {
  anthropicDeltaFromChunk,
  cohereDeltaFromChunk,
  encodeSalaStreamEvent,
  geminiDeltaFromChunk,
  NO_STREAM_PROVIDERS,
  openAiDeltaFromChunk,
  readProviderStream,
} from "../lib/crm/sala-stream.ts"

const SALA_IDS = ["meta","muse","deepseek","openai","anthropic","gemini","xai","openrouter","zai","groq","cloudflare","antigravity","siliconflow","mistral","cohere","pollinations","scaleway","alibaba","requesty","vercel-gateway","netmind"]

test("§248 los 21 agentes tienen identidad Gateway; 19 nuevas", () => {
  for (const id of SALA_IDS) assert.ok(gatewayIdentityFor(id), id)
  assert.equal(gatewayIdentityFor("openai"), "chatgpt")
  assert.equal(GATEWAY_NEW_IDENTITIES.length, 20) // §278 Ollama
  assert.ok(!GATEWAY_NEW_IDENTITIES.includes("muse" as never))
})

test("§248 instrucción/buzón/acuse/respuesta por agente", async () => {
  const rows: any[] = []
  const admin = {
    from: () => ({
      select: () => ({ eq: () => ({ limit: async () => ({ data: [] }) }) }),
      insert: async (row: any) => { rows.push(row); return { error: null } },
      update: (patch: any) => ({ eq: () => ({ eq: async () => { rows.push({ patch }); return { error: null } } }) }),
    }),
  }
  for (const id of SALA_IDS.filter((x) => x !== "muse")) {
    const ins = buildGatewayInstructionRow({ threadId: "t1", salaAgentId: id, ownerText: "hazlo", turnKey: "k-" + id, requestedAt: "2026-12-13T19:00:00Z" })
    assert.equal(ins?.sender_agent_id, "muse")
    assert.equal(ins?.recipient_agent_id, gatewayIdentityFor(id))
    const rep = buildGatewayReplyRow({ threadId: "t1", salaAgentId: id, replyText: "hecho", turnKey: "k-" + id, repliedAt: "2026-12-13T19:00:05Z" })
    assert.equal(rep?.sender_agent_id, gatewayIdentityFor(id))
    assert.equal(rep?.recipient_agent_id, "muse")
    assert.equal((rep?.body as any).salaBridgeReply, true)
    const ack = buildGatewayAckPatch({ salaAgentId: id, acknowledgedAt: "2026-12-13T19:00:01Z" })
    assert.equal(ack?.status, "acknowledged")
    assert.equal((ack?.acknowledgement as any).by, gatewayIdentityFor(id))
  }
  const out = await recordGatewayTurn(admin as any, {
    threadId: "t1", salaAgentId: "deepseek", ownerText: "revisa", replyText: "revisado",
    turnKey: "abc", requestedAt: "2026-12-13T19:00:00Z", acknowledgedAt: "2026-12-13T19:00:01Z", repliedAt: "2026-12-13T19:00:05Z",
  })
  assert.deepEqual(out, { instruction: "inserted", acked: true, reply: "inserted" })
  assert.equal(await ackGatewayInstruction(admin as any, "abc", "meta", "2026-12-13T19:00:02Z"), true)
})

test("§248 migración registra 19 identidades con llave en Vault, sin valores", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261213200000_sala248_gateway_todos_sse.sql", import.meta.url), "utf8")
  const sql278 = readFileSync(new URL("../supabase/migrations/20261216073000_sala278_ollama.sql", import.meta.url), "utf8")
  for (const id of GATEWAY_NEW_IDENTITIES) assert.ok(sql.includes("'" + id + "'") || sql278.includes("'" + id + "'"), id)
  assert.ok(sql.includes("vault.create_secret"))
  assert.ok(sql.includes("gen_random_bytes"))
  assert.ok(!/copiloto_v7_\w+_agent_key'\s*,\s*'[0-9a-f]{32,}'/.test(sql))
})

test("§248 parsers SSE por proveedor", () => {
  assert.equal(openAiDeltaFromChunk({ model: "m", choices: [{ delta: { content: "ho" } }] }).text, "ho")
  assert.equal(anthropicDeltaFromChunk({ type: "content_block_delta", delta: { type: "text_delta", text: "la" } }).text, "la")
  assert.equal(cohereDeltaFromChunk({ delta: { message: { content: { text: "co" } } } }).text, "co")
  assert.equal(geminiDeltaFromChunk({ candidates: [{ content: { parts: [{ text: "ge" }] } }] }).text, "ge")
  assert.ok(NO_STREAM_PROVIDERS.antigravity && NO_STREAM_PROVIDERS.muse)
  assert.ok(encodeSalaStreamEvent({ type: "working", provider: "deepseek", at: 1 }).startsWith("data: "))
})

test("§248 lector SSE acumula y emite tokens; JSON cae a null", async () => {
  const body = 'data: {"model":"m1","choices":[{"delta":{"content":"Ho"}}]}\n\ndata: {"choices":[{"delta":{"content":"la"}}]}\n\ndata: [DONE]\n\n'
  const res = new Response(body, { headers: { "content-type": "text/event-stream" } })
  const tokens: string[] = []
  const out = await readProviderStream(res, openAiDeltaFromChunk, (t) => tokens.push(t))
  assert.equal(out?.text, "Hola")
  assert.equal(out?.model, "m1")
  assert.deepEqual(tokens, ["Ho", "la"])
  const json = new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json" } })
  assert.equal(await readProviderStream(json, openAiDeltaFromChunk, () => {}), null)
})

test("§248 cableado: ai-chat SSE+Gateway, puente acuses, cliente parcial", () => {
  const route = readFileSync(new URL("../app/api/ai-chat/route.ts", import.meta.url), "utf8")
  assert.ok(route.includes("text/event-stream"))
  assert.ok(route.includes("recordGatewayTurn"))
  assert.ok(route.includes("stream: true"))
  const bridge = readFileSync(new URL("../app/api/agents/sala-bridge/route.ts", import.meta.url), "utf8")
  assert.ok(bridge.includes("acks"))
  assert.ok(bridge.includes("alreadyInThread"))
  const client = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")
  assert.ok(client.includes("partialText"))
  assert.ok(client.includes("gateway-ack-"))
  assert.ok(client.includes("stream: true"))
})
