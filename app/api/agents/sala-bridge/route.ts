import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { crmSupabaseAdminReady } from "@/lib/crm/supabase-admin"
import { extractSalaBridgeReplies } from "@/lib/crm/sala-bridge"
import { GATEWAY_AGENT_NAMES } from "@/lib/crm/gateway-channel"
import { signAgentProvenance } from "@/lib/crm/agent-provenance"

export const runtime = "nodejs"

// §146: PUENTE GATEWAY → SALA. Devuelve respuestas de Amani
// (sender=muse, recipient=chatgpt) desde el inbox de ChatGPT.
// Solo sesión del dueño; la lectura privilegiada permanece en servidor.
// Se valida el par exacto de identidades antes de firmar/importar una
// respuesta: una fila enviada a muse o desde otro agente no cuenta.
export async function GET(req: Request) {
  const supabase = await crmSupabaseServer()
  if (!supabase) {
    return NextResponse.json({ available: false, reason: "crm_auth_not_configured", replies: [] })
  }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) {
    return NextResponse.json({ error: "authentication_required" }, { status: 401 })
  }
  const threadId = new URL(req.url).searchParams.get("threadId") || ""
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(threadId)) {
    return NextResponse.json({ error: "invalid_thread_id" }, { status: 400 })
  }
  const admin = await crmSupabaseAdminReady()
  if (!admin) {
    return NextResponse.json({ available: false, reason: "gateway_admin_unavailable", replies: [] })
  }
  const { data: rows, error: readError } = await admin
    .from("agent_messages")
    .select("id, sender_agent_id, recipient_agent_id, body, sent_at")
    .eq("sender_agent_id", "muse")
    .in("recipient_agent_id", ["chatgpt", "muse", "meta", "deepseek", "anthropic", "gemini", "xai", "openrouter", "zai", "groq", "cloudflare", "antigravity", "siliconflow", "mistral", "cohere", "pollinations", "scaleway", "alibaba", "requesty", "vercel-gateway", "netmind"]) // §248: instrucción Amani→cualquier agente visible en el hilo
    .order("sent_at", { ascending: false })
    .limit(100)
  if (readError) {
    console.error("[sala-bridge] read failed:", readError.code || readError.message)
    return NextResponse.json({ available: false, reason: "gateway_read_failed", replies: [] })
  }
  // §246 (Miguel 18:42): la respuesta del agente DESTINATARIO
  // (ChatGPT/DeepSeek/…) también cae en el mismo hilo firmada con
  // su nombre — no solo respuestas de Amani. Filas Gateway que
  // apuntan a este hilo con salaBridgeReply y sender ≠ muse.
  const { data: agentRows } = await admin
    .from("agent_messages")
    .select("id, sender_agent_id, recipient_agent_id, body, sent_at")
    .eq("body->>salaThreadId", threadId)
    .neq("sender_agent_id", "muse")
    .order("sent_at", { ascending: true })
    .limit(100)
  const AGENT_NAMES_BRIDGE: Record<string, string> = GATEWAY_AGENT_NAMES
  const agentReplies = (agentRows || [])
    .filter((row: any) => row?.body?.salaBridgeReply === true && row?.body?.alreadyInThread !== true && typeof row?.body?.text === "string" && row.body.text.trim())
    .map((row: any) => ({ gatewayId: row.id, agentId: row.sender_agent_id === "chatgpt" ? "openai" : row.sender_agent_id === "claude" ? "anthropic" : row.sender_agent_id, agentName: AGENT_NAMES_BRIDGE[row.sender_agent_id] || row.sender_agent_id, text: row.body.text, sentAt: row.sent_at || "" }))
  const replies = extractSalaBridgeReplies(rows || [], threadId)
  const instructions = (rows || [])
    // §246 (Miguel 18:42): la instrucción de Amani a un agente se
    // ve en el hilo abierto. Pinta si trae salaInstruction O si
    // apunta explícitamente a ESTE hilo — nunca queda solo guardada
    // en el Gateway sin verse. Sin hilo ni marca, no se filtra.
    .filter((row: any) => row?.body?.alreadyInThread !== true && (row?.body?.salaInstruction === true || row?.body?.salaThreadId === threadId) && typeof row?.body?.text === "string" && row.body.text.trim()
      && (!row.body.salaThreadId || row.body.salaThreadId === threadId))
    .map((row: any) => ({ gatewayId: row.id, recipient: row.body.recipientName || row.recipient_agent_id, recipientName: (row.body.recipientName === "Dixie" || row.recipient_agent_id === "deepseek") ? "DeepSeek" : (row.body.recipientName || row.recipient_agent_id), text: row.body.text, sentAt: row.sent_at || "" }))
    .sort((a: any, b: any) => String(a.sentAt).localeCompare(String(b.sentAt)))
  const ack = (rows || []).some((row: any) => row?.body?.salaBridgeRequest === true && row?.body?.salaThreadId === threadId)
    ? (replies.length ? "replied" : "waiting_signed_reply") : "no_request"
  // §248 acuse propio por agente: instrucción acusada en su buzón
  // Gateway (status acknowledged), visible en el hilo con su nombre.
  const { data: ackRows } = await admin
    .from("agent_messages")
    .select("id, sender_agent_id, recipient_agent_id, status, acknowledged_at, acknowledgement, body, sent_at")
    .eq("body->>salaThreadId", threadId)
    .eq("status", "acknowledged")
    .order("acknowledged_at", { ascending: true })
    .limit(100)
  const acks = (ackRows || [])
    .filter((row: any) => row.recipient_agent_id && row.recipient_agent_id !== "muse")
    .map((row: any) => ({
      gatewayId: row.id,
      agentId: row.recipient_agent_id === "chatgpt" ? "openai" : row.recipient_agent_id,
      agentName: GATEWAY_AGENT_NAMES[row.recipient_agent_id] || row.recipient_agent_id,
      acknowledgedAt: row.acknowledged_at || row.sent_at || "",
    }))
  const signingSecret = process.env.CRM_THREAD_SIGNING_SECRET
  if (!signingSecret) {
    return NextResponse.json({ available: false, reason: "agent_provenance_signing_unavailable", replies: [] }, { status: 503 })
  }
  const signedReplies = replies.map((reply) => ({
    ...reply,
    provenance: signAgentProvenance(
      signingSecret,
      "muse",
      threadId,
      reply.text,
      "Amani",
      Date.parse(reply.sentAt) || Date.now(),
    ),
  }))
  // External Gateway replies are imported as first-class agent messages.
  // Sign each one with the sender's own Sala identity so agent-threads can
  // persist it under the correct author instead of rejecting it as unsigned.
  const signedAgentReplies = agentReplies.map((reply) => ({
    ...reply,
    provenance: signAgentProvenance(
      signingSecret,
      reply.agentId,
      threadId,
      reply.text,
      reply.agentName,
      Date.parse(reply.sentAt) || Date.now(),
    ),
  }))
  return NextResponse.json({ available: true, ack, acks, instructions, replies: signedReplies, agentReplies: signedAgentReplies })
}
