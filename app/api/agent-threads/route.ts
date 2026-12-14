import { NextResponse, after } from "next/server"
import { verifyAgentProvenance } from "@/lib/crm/agent-provenance"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { crmSupabaseAdminReady } from "@/lib/crm/supabase-admin"
import { mirrorSalaEntries, planSalaMirror, type SalaMirrorMessage } from "@/lib/crm/sala-mirror"

export const runtime = "nodejs"

const ALLOWED = new Set(["muse", "deepseek", "openai", "anthropic", "gemini", "xai", "openrouter", "zai", "groq", "cloudflare", "antigravity", "siliconflow", "mistral", "cohere", "pollinations", "scaleway", "alibaba", "requesty", "vercel-gateway", "netmind", "meta"])
// §115: ceiling raised from 80 messages / 120k chars so the thread is not
// truncated; keep MAX_MESSAGES equal to LOCAL_MESSAGE_CAP in agent-workspace.tsx.
const MAX_MESSAGES = 600
const MAX_CHARS = 400000
const AGENT_LABELS: Record<string, string> = { muse: "Amani", deepseek: "DeepSeek", openai: "ChatGPT", anthropic: "Claude", gemini: "Gemini", xai: "Grok", openrouter: "OpenRouter", zai: "Z.AI", groq: "Groq", cloudflare: "Cloudflare", antigravity: "Antigravity", siliconflow: "SiliconFlow", mistral: "Mistral", cohere: "Cohere", pollinations: "Pollinations", scaleway: "Scaleway", alibaba: "Alibaba", requesty: "Requesty", "vercel-gateway": "Vercel AI Gateway", netmind: "NetMind", meta: "Meta" }

async function authClient() {
  const supabase = await crmSupabaseServer()
  if (!supabase) return { error: "crm_auth_not_configured" as const }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return { error: "authentication_required" as const }
  return { supabase, userId }
}

export async function GET() {
  const auth = await authClient()
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.error === "authentication_required" ? 401 : 503 })
  const { data, error } = await auth.supabase.from("agent_threads")
    .select("id, title, topic_key, participant_ids, topic_memory, messages, updated_at")
    .order("updated_at", { ascending: false }).limit(30)
  if (error) {
    console.error("[agent-threads] read failed:", error.code || error.message)
    return NextResponse.json({ error: "thread_memory_unavailable" }, { status: 503 })
  }
  const threads = (data || []).map((thread: Record<string, unknown>) => ({
    ...thread,
    messages: Array.isArray(thread.messages) ? thread.messages.map((entry) => {
      if (!entry || typeof entry !== "object" || (entry as Record<string, unknown>).role !== "assistant") return entry
      const message = entry as Record<string, unknown>
      const agentId = typeof message.agentId === "string" && ALLOWED.has(message.agentId) ? message.agentId : ""
      if (!agentId) return { ...message, agentName: "Unknown agent", provenanceVerified: false }
      return message.provenanceVerified === true
        ? message
        : { ...message, agentName: AGENT_LABELS[agentId], provenanceVerified: false }
    }) : [],
  }))
  return NextResponse.json({ threads })
}

export async function POST(req: Request) {
  const auth = await authClient()
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.error === "authentication_required" ? 401 : 503 })
  let raw: unknown
  try { raw = await req.json() } catch { return NextResponse.json({ error: "invalid_json" }, { status: 400 }) }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return NextResponse.json({ error: "invalid_body" }, { status: 400 })
  const body = raw as Record<string, unknown>
  const id = typeof body.id === "string" ? body.id : ""
  if (id && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "invalid_thread_id" }, { status: 400 })
  if (typeof body.title !== "string" || (body.topicKey !== undefined && (typeof body.topicKey !== "string" || !body.topicKey.trim() || body.topicKey.length > 80)) || !Array.isArray(body.participantIds) || body.participantIds.length > 21) return NextResponse.json({ error: "invalid_thread_metadata" }, { status: 400 })
  const participants = [...new Set(body.participantIds)] as string[]
  if (participants.some((x) => typeof x !== "string" || !ALLOWED.has(x))) return NextResponse.json({ error: "invalid_participant" }, { status: 400 })
  if (!Array.isArray(body.messages) || body.messages.length > MAX_MESSAGES) return NextResponse.json({ error: "invalid_messages" }, { status: 400 })
  const existingById = new Map<string, Record<string, unknown>>()
  let prevMessages: SalaMirrorMessage[] = []
  let prevParticipants: string[] = []
  if (id) {
    const previous = await auth.supabase.from("agent_threads").select("messages, participant_ids").eq("id", id).eq("user_id", auth.userId).maybeSingle()
    if (previous.error) return NextResponse.json({ error: "thread_history_unavailable" }, { status: 503 })
    if (Array.isArray(previous.data?.participant_ids)) prevParticipants = previous.data.participant_ids.filter((x): x is string => typeof x === "string")
    if (Array.isArray(previous.data?.messages)) {
      prevMessages = previous.data.messages.filter((x): x is SalaMirrorMessage => Boolean(x && typeof x === "object"))
      for (const item of previous.data.messages) {
        if (item && typeof item === "object" && typeof (item as Record<string, unknown>).id === "string") {
          existingById.set((item as Record<string, unknown>).id as string, item as Record<string, unknown>)
        }
      }
    }
  }
  const signingSecret = process.env.CRM_THREAD_SIGNING_SECRET
  let total = 0
  const messages: Array<SalaMirrorMessage & Record<string, unknown>> = []
  for (const entry of body.messages) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return NextResponse.json({ error: "invalid_message" }, { status: 400 })
    const m = entry as Record<string, unknown>
    if (!["user", "assistant", "event"].includes(String(m.role)) || typeof m.content !== "string" || m.content.length > 12000) return NextResponse.json({ error: "invalid_message" }, { status: 400 })
    total += m.content.length
    if (total > MAX_CHARS) return NextResponse.json({ error: "thread_too_large" }, { status: 413 })
    const agentId = typeof m.agentId === "string" && ALLOWED.has(m.agentId) ? m.agentId : null
    const channelAgentId = typeof m.channelAgentId === "string" && ALLOWED.has(m.channelAgentId) ? m.channelAgentId : null
    if (m.channelAgentId !== undefined && !channelAgentId) return NextResponse.json({ error: "invalid_message_channel" }, { status: 400 })
    if (m.role === "assistant" && (!agentId || !participants.includes(agentId))) return NextResponse.json({ error: "message_agent_not_in_thread" }, { status: 400 })
    if (m.role === "assistant" && channelAgentId && channelAgentId !== agentId) return NextResponse.json({ error: "assistant_channel_mismatch" }, { status: 400 })
    if (m.role === "user" && m.agentId !== undefined) return NextResponse.json({ error: "user_message_cannot_name_agent" }, { status: 400 })
    if (m.role === "event" && (typeof m.eventStatus !== "string" || !["started", "completed", "failed", "info"].includes(m.eventStatus) || typeof m.eventSource !== "string" || m.eventSource.length > 80)) return NextResponse.json({ error: "invalid_activity_event" }, { status: 400 })
    const messageId = typeof m.id === "string" ? m.id.slice(0, 80) : crypto.randomUUID()
    let trustedAgentName: string | undefined
    let trustedTime = typeof m.time === "string" ? m.time.slice(0, 40) : undefined
    let provenanceVerified = false
    if (m.role === "assistant" && agentId) {
      const proof = m.provenance
      const verified = Boolean(signingSecret && id && messageId && verifyAgentProvenance(signingSecret, id, m.content, proof) && (proof as { provider: string }).provider === agentId)
      if (verified) {
        const signed = proof as { modelName: string; issuedAt: number }
        trustedAgentName = signed.modelName || AGENT_LABELS[agentId]
        trustedTime = new Date(signed.issuedAt).toISOString()
        provenanceVerified = true
      } else {
        const previous = existingById.get(messageId)
        if (!previous || previous.role !== "assistant" || previous.agentId !== agentId || previous.content !== m.content) {
          return NextResponse.json({ error: "unsigned_or_invalid_agent_provenance" }, { status: 403 })
        }
        trustedAgentName = AGENT_LABELS[agentId]
        trustedTime = typeof previous.time === "string" ? previous.time : trustedTime
        provenanceVerified = previous.provenanceVerified === true
      }
    }
    const att = m.attachment && typeof m.attachment === "object" && !Array.isArray(m.attachment) ? m.attachment as Record<string, unknown> : null
    const attachment = att && typeof att.name === "string" && typeof att.type === "string" && typeof att.dataUrl === "string"
      && att.dataUrl.length <= 950000 && /^data:(image\/(png|jpeg|jpg|webp|gif)|application\/pdf|text\/plain);base64,/.test(att.dataUrl)
      ? { name: att.name.slice(0, 160), type: att.type.slice(0, 80), dataUrl: att.dataUrl } : undefined
    if (m.attachment !== undefined && !attachment) return NextResponse.json({ error: "invalid_attachment" }, { status: 400 })
    const targetAgentId = typeof m.targetAgentId === "string" && ALLOWED.has(m.targetAgentId) ? m.targetAgentId : null
    if (m.targetAgentId !== undefined && (!targetAgentId || m.role !== "user")) return NextResponse.json({ error: "invalid_target_agent" }, { status: 400 })
    const replyRaw = m.replyTo && typeof m.replyTo === "object" && !Array.isArray(m.replyTo) ? m.replyTo as Record<string, unknown> : null
    const replyAgentId = typeof replyRaw?.agentId === "string" && ALLOWED.has(replyRaw.agentId) ? replyRaw.agentId : null
    const replyTo = replyRaw && typeof replyRaw.id === "string" && replyRaw.id.length <= 80
      && typeof replyRaw.author === "string" && replyRaw.author.length <= 100
      && typeof replyRaw.preview === "string" && replyRaw.preview.length <= 300
      && (replyRaw.agentId === undefined || replyAgentId)
      ? { id: replyRaw.id, author: replyRaw.author, preview: replyRaw.preview, ...(replyAgentId ? { agentId: replyAgentId } : {}) }
      : undefined
    if (m.replyTo !== undefined && (!replyTo || m.role !== "user")) return NextResponse.json({ error: "invalid_reply_reference" }, { status: 400 })
    if (replyTo) {
      const quoted = messages.find((item) => item.id === replyTo.id) || existingById.get(replyTo.id)
      if (!quoted) return NextResponse.json({ error: "reply_target_not_found" }, { status: 400 })
      const quotedAgentId = quoted.role === "assistant" ? quoted.agentId : quoted.role === "event" ? quoted.eventAgentId : undefined
      if (replyTo.agentId && quotedAgentId !== replyTo.agentId) return NextResponse.json({ error: "reply_agent_mismatch" }, { status: 400 })
    }
    const eventAgentId = typeof m.eventAgentId === "string" && ALLOWED.has(m.eventAgentId) ? m.eventAgentId : null
    messages.push({
      ...(attachment ? { attachment } : {}),
      ...(replyTo ? { replyTo } : {}),
      ...(targetAgentId ? { targetAgentId } : {}),
      id: messageId,
      role: String(m.role), content: m.content,
      ...(agentId ? { agentId } : {}),
      ...(channelAgentId ? { channelAgentId } : {}),
      ...(m.role === "assistant" ? { agentName: trustedAgentName, provenanceVerified } : {}),
      ...(m.role === "assistant" && provenanceVerified ? { provenance: m.provenance } : {}),
      ...(m.role === "event" ? { eventStatus: m.eventStatus, eventSource: m.eventSource, eventVerified: false, ...(eventAgentId ? { eventAgentId } : {}) } : {}),
      ...(trustedTime ? { time: trustedTime } : {}),
    })
  }
  const topicKey = typeof body.topicKey === "string" ? body.topicKey.trim() : (id || crypto.randomUUID())
  const topicMemory = body.topicMemory === undefined ? {} : body.topicMemory
  if (!topicMemory || typeof topicMemory !== "object" || Array.isArray(topicMemory) || JSON.stringify(topicMemory).length > 20000) return NextResponse.json({ error: "invalid_topic_memory" }, { status: 400 })
  const channelAgentId = typeof (topicMemory as Record<string, unknown>).channelAgentId === "string" && ALLOWED.has((topicMemory as Record<string, string>).channelAgentId) ? (topicMemory as Record<string, string>).channelAgentId : null
  if ((topicMemory as Record<string, unknown>).channelAgentId !== undefined && !channelAgentId) return NextResponse.json({ error: "invalid_thread_channel" }, { status: 400 })
  if (channelAgentId) {
    if (participants.length !== 1 || participants[0] !== channelAgentId) return NextResponse.json({ error: "private_thread_participant_mismatch" }, { status: 400 })
    for (const message of messages as Array<Record<string, unknown>>) {
      if (message.role === "assistant" && message.agentId !== channelAgentId) return NextResponse.json({ error: "private_thread_agent_mismatch" }, { status: 400 })
      if (message.role === "user" && message.channelAgentId !== undefined && message.channelAgentId !== channelAgentId) return NextResponse.json({ error: "private_thread_message_channel_mismatch" }, { status: 400 })
    }
  }
  const row = { ...(id ? { id } : {}), user_id: auth.userId, title: body.title.trim().slice(0, 120) || "New topic", topic_key: topicKey, participant_ids: participants, topic_memory: topicMemory, messages, updated_at: new Date().toISOString() }
  const saveRow = (r: typeof row) => id
    ? auth.supabase.from("agent_threads").upsert(r, { onConflict: "id" }).select("id, title, topic_key, participant_ids, topic_memory, messages, updated_at").single()
    : auth.supabase.from("agent_threads").insert(r).select("id, title, topic_key, participant_ids, topic_memory, messages, updated_at").single()
  let result = await saveRow(row)
  if (result.error && /participants_allowed|23514/.test(String(result.error.message || result.error.code || ""))) {
    // §259: check viejo de participantes en producción — el roster
    // completo de Miguel vive en topic_memory.activeAgentIds (la
    // pantalla y el ejecutor lo leen de ahí); la columna guarda los
    // que la base vieja admite y el ACTIVATE de todos persiste igual.
    const LEGACY_PARTICIPANTS = ["muse","deepseek","openai","anthropic","gemini","xai","openrouter","zai","groq","cloudflare","antigravity","siliconflow","mistral","cohere","meta"]
    const tm = { ...(topicMemory as Record<string, unknown>), activeAgentIds: participants }
    result = await saveRow({ ...row, participant_ids: participants.filter((x) => LEGACY_PARTICIPANTS.includes(x)), topic_memory: tm })
  }
  if (result.error || !result.data) {
    console.error("[agent-threads] save failed:", result.error?.code || result.error?.message)
    return NextResponse.json({ error: "thread_memory_save_failed" }, { status: 503 })
  }
  // §123 espejo Sala→Gateway: turnos nuevos del carril Amani se
  // espejan a la identidad «muse» tras responder; nunca bloquea ni
  // tumba el guardado del hilo.
  const mirrorEntries = planSalaMirror(prevMessages, messages, prevParticipants, participants)
  if (mirrorEntries.length && result.data.id) {
    const threadId = result.data.id as string
    const threadTitle = (result.data.title as string) || ""
    after(async () => {
      const admin = await crmSupabaseAdminReady()
      if (admin) await mirrorSalaEntries(admin as never, threadId, threadTitle, mirrorEntries, new Date().toISOString())
    })
  }
  return NextResponse.json({ thread: result.data })
}
