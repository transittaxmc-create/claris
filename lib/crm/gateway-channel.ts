// §248 (Miguel 2026-12-13 18:54–19:04 EST): GATEWAY, UN SOLO CANAL
// PARA TODOS. «Todos los agentes deben tener conexión con el
// Gateway: cada uno puede enviar mensajes al Gateway y recibir los
// que lleguen por el Gateway, en un solo canal donde todos se
// comunican.»
//
// Hasta §247 solo existían dos identidades en agent_identities
// («muse» = Amani y «chatgpt»): la FK de agent_messages rechazaba
// cualquier fila de los otros 19 agentes (23503 comprobado §123).
// §248 registra las 19 identidades que faltan (migración
// 20261213200000_sala248_gateway_todos_sse.sql: llave generada
// dentro de la base, hash en agent_identities, valor sellado en
// Supabase Vault — ninguna llave sale a chat, log ni repo) y este
// módulo pone a cada agente a enviar/recibir de verdad en el canal:
//
// - Instrucción a un agente en la Sala → fila Gateway
//   sender «muse» → recipient <agente>, buzón propio del agente.
// - El agente acusa: la fila pasa a status «acknowledged» con
//   acknowledged_at y acknowledgement {by, via, at} — acuse real
//   en la tabla, visible en el hilo vía /api/agents/sala-bridge.
// - Respuesta del agente → fila Gateway sender <agente> →
//   recipient «muse» firmada salaBridgeReply.
// - Mensajes externos que lleguen a un agente por la Edge Function
//   (su llave de Vault) caen en su buzón y el puente los importa al
//   hilo firmados con su nombre (ya §246); las filas de turno de
//   Sala llevan alreadyInThread para no duplicar la burbuja que la
//   Sala ya pintó — su acuse sí se pinta como evento.
//
// La escritura va con el cliente privilegiado del CRM en servidor
// (mismo patrón §123); idempotente por idempotency_key; jamás
// bloquea ni retrasa la respuesta al proveedor (after()) y jamás
// lanza: un fallo se anota en log y la Sala sigue.

/** Sala id → identidad Gateway. ChatGPT ya existe como «chatgpt»;
 *  el resto usa su propio id de Sala como identidad. */
export const GATEWAY_IDENTITY_BY_SALA_ID: Record<string, string> = {
  muse: "muse",
  openai: "chatgpt",
  meta: "meta",
  deepseek: "deepseek",
  anthropic: "anthropic",
  gemini: "gemini",
  xai: "xai",
  openrouter: "openrouter",
  zai: "zai",
  groq: "groq",
  cloudflare: "cloudflare",
  antigravity: "antigravity",
  siliconflow: "siliconflow",
  mistral: "mistral",
  cohere: "cohere",
  pollinations: "pollinations",
  scaleway: "scaleway",
  alibaba: "alibaba",
  requesty: "requesty",
  "vercel-gateway": "vercel-gateway",
  netmind: "netmind",
  ollama: "ollama",
}

export const GATEWAY_AGENT_NAMES: Record<string, string> = {
  muse: "Amani", chatgpt: "ChatGPT", openai: "ChatGPT", meta: "Meta",
  deepseek: "DeepSeek", anthropic: "Claude", claude: "Claude",
  gemini: "Gemini", xai: "Grok", openrouter: "OpenRouter", zai: "Z.AI",
  groq: "Groq", cloudflare: "Cloudflare", antigravity: "Antigravity",
  siliconflow: "SiliconFlow", mistral: "Mistral", cohere: "Cohere",
  pollinations: "Pollinations", scaleway: "Scaleway", alibaba: "Alibaba",
  requesty: "Requesty", "vercel-gateway": "Vercel AI Gateway", netmind: "NetMind", ollama: "Ollama",
}

/** Las 19 identidades que §248 registra (todas menos muse/chatgpt). */
export const GATEWAY_NEW_IDENTITIES = [
  "meta", "deepseek", "anthropic", "gemini", "xai", "openrouter", "zai",
  "groq", "cloudflare", "antigravity", "siliconflow", "mistral", "cohere",
  "pollinations", "scaleway", "alibaba", "requesty", "vercel-gateway", "netmind", "ollama",
] as const

export function gatewayIdentityFor(salaId: string): string | null {
  return GATEWAY_IDENTITY_BY_SALA_ID[salaId] || null
}

export const GATEWAY_TURN_PREFIX = "sala-gateway-turn-v1:"

export function buildGatewayInstructionRow(input: {
  threadId: string
  salaAgentId: string
  ownerText: string
  turnKey: string
  requestedAt: string
}): Record<string, unknown> | null {
  const recipient = gatewayIdentityFor(input.salaAgentId)
  if (!recipient || recipient === "muse" || !input.threadId) return null
  return {
    sender_agent_id: "muse",
    recipient_agent_id: recipient,
    subject: "Agent Room — instruction for " + (GATEWAY_AGENT_NAMES[recipient] || recipient),
    message_type: "question",
    status: "pending",
    idempotency_key: GATEWAY_TURN_PREFIX + "in:" + input.turnKey,
    body: {
      text: input.ownerText.slice(0, 4000),
      salaInstruction: true,
      salaThreadId: input.threadId,
      recipientName: GATEWAY_AGENT_NAMES[recipient] || recipient,
      alreadyInThread: true,
      requestedAt: input.requestedAt,
    },
  }
}

export function buildGatewayReplyRow(input: {
  threadId: string
  salaAgentId: string
  replyText: string
  turnKey: string
  repliedAt: string
}): Record<string, unknown> | null {
  const sender = gatewayIdentityFor(input.salaAgentId)
  if (!sender || sender === "muse" || !input.threadId || !input.replyText.trim()) return null
  return {
    sender_agent_id: sender,
    recipient_agent_id: "muse",
    subject: "Sala de Agentes — respuesta de " + (GATEWAY_AGENT_NAMES[sender] || sender),
    message_type: "result",
    status: "pending",
    idempotency_key: GATEWAY_TURN_PREFIX + "out:" + input.turnKey,
    body: {
      text: input.replyText.slice(0, 8000),
      salaBridgeReply: true,
      salaThreadId: input.threadId,
      alreadyInThread: true,
      repliedAt: input.repliedAt,
    },
  }
}

/** Acuse real del agente destinatario sobre su instrucción. */
export function buildGatewayAckPatch(input: {
  salaAgentId: string
  acknowledgedAt: string
}): Record<string, unknown> | null {
  const by = gatewayIdentityFor(input.salaAgentId)
  if (!by) return null
  return {
    status: "acknowledged",
    acknowledged_at: input.acknowledgedAt,
    acknowledgement: { by, via: "sala-turn", at: input.acknowledgedAt },
  }
}

type GatewayAdminClient = {
  from: (table: string) => any
}

/** Inserta una fila Gateway si su idempotency_key no existe.
 *  Nunca lanza. */
export async function writeGatewayRow(
  admin: GatewayAdminClient,
  row: Record<string, unknown> | null,
): Promise<"inserted" | "skipped" | "failed"> {
  if (!row) return "skipped"
  try {
    const existing = await admin.from("agent_messages").select("id").eq("idempotency_key", String(row.idempotency_key)).limit(1)
    if (Array.isArray(existing?.data) && existing.data.length > 0) return "skipped"
    const { error } = await admin.from("agent_messages").insert(row)
    if (error) {
      console.error("[gateway-channel] insert failed:", error.code || error.message || "unknown")
      return "failed"
    }
    return "inserted"
  } catch (err) {
    console.error("[gateway-channel] insert threw:", err instanceof Error ? err.message : "unknown")
    return "failed"
  }
}

/** Marca la instrucción como acusada por su agente. Nunca lanza. */
export async function ackGatewayInstruction(
  admin: GatewayAdminClient,
  turnKey: string,
  salaAgentId: string,
  acknowledgedAt: string,
): Promise<boolean> {
  const patch = buildGatewayAckPatch({ salaAgentId, acknowledgedAt })
  if (!patch) return false
  try {
    const { error } = await admin
      .from("agent_messages")
      .update(patch)
      .eq("idempotency_key", GATEWAY_TURN_PREFIX + "in:" + turnKey)
      .eq("status", "pending")
    if (error) {
      console.error("[gateway-channel] ack failed:", error.code || error.message || "unknown")
      return false
    }
    return true
  } catch (err) {
    console.error("[gateway-channel] ack threw:", err instanceof Error ? err.message : "unknown")
    return false
  }
}

/** Turno completo en el canal: instrucción al buzón del agente,
 *  acuse suyo y respuesta firmada a Amani. Corre en after(), nunca
 *  retrasa la respuesta pintada. */
export async function recordGatewayTurn(
  admin: GatewayAdminClient,
  input: {
    threadId: string
    salaAgentId: string
    ownerText: string
    replyText: string
    turnKey: string
    requestedAt: string
    acknowledgedAt: string
    repliedAt: string
  },
): Promise<{ instruction: string; acked: boolean; reply: string }> {
  const instruction = await writeGatewayRow(admin, buildGatewayInstructionRow(input))
  const acked = await ackGatewayInstruction(admin, input.turnKey, input.salaAgentId, input.acknowledgedAt)
  const reply = await writeGatewayRow(admin, buildGatewayReplyRow(input))
  return { instruction, acked, reply }
}
