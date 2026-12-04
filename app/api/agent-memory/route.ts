import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"

export const runtime = "nodejs"

const ALLOWED_PARTICIPANTS = new Set(["openai", "deepseek", "anthropic", "gemini", "xai"])
const MAX_MESSAGES = 80
const MAX_MESSAGE_LENGTH = 12000

async function authenticatedClient() {
  const supabase = await crmSupabaseServer()
  if (!supabase) return { error: "crm_auth_not_configured" as const }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return { error: "authentication_required" as const }
  return { supabase, userId }
}

export async function GET(req: Request) {
  const auth = await authenticatedClient()
  if ("error" in auth) {
    const status = auth.error === "authentication_required" ? 401 : 503
    return NextResponse.json({ error: auth.error }, { status })
  }

  // Threads are stored once under the fixed OpenAI coordinator identity.
  const agentId = new URL(req.url).searchParams.get("agentId") || "openai"
  if (agentId !== "openai") {
    return NextResponse.json({ error: "invalid_thread_scope" }, { status: 400 })
  }

  const { data, error } = await auth.supabase
    .from("agent_conversations")
    .select("id, agent_id, participants, title, messages, updated_at")
    .eq("agent_id", agentId)
    .order("updated_at", { ascending: false })
    .limit(20)

  if (error) {
    console.error("[agent-memory] read failed:", error.code || error.message)
    return NextResponse.json({ error: "agent_memory_unavailable" }, { status: 503 })
  }

  return NextResponse.json({ conversations: data || [] })
}

export async function POST(req: Request) {
  const auth = await authenticatedClient()
  if ("error" in auth) {
    const status = auth.error === "authentication_required" ? 401 : 503
    return NextResponse.json({ error: auth.error }, { status })
  }

  let parsed: unknown
  try {
    parsed = await req.json()
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 })
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return NextResponse.json({ error: "invalid_request_body" }, { status: 400 })
  }
  const body = parsed as Record<string, unknown>

  const agentId = typeof body.agentId === "string" ? body.agentId : "openai"
  const id = typeof body.id === "string" ? body.id : ""
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 120) : "Conversation"
  if (agentId !== "openai") {
    return NextResponse.json({ error: "invalid_thread_scope" }, { status: 400 })
  }
  const rawParticipants = Array.isArray(body.participants) ? body.participants : ["openai"]
  const participants = [...new Set(rawParticipants.filter((value): value is string => typeof value === "string"))]
  if (!participants.includes("openai") || participants.some((value) => !ALLOWED_PARTICIPANTS.has(value))) {
    return NextResponse.json({ error: "invalid_participants" }, { status: 400 })
  }
  if (id && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: "invalid_conversation_id" }, { status: 400 })
  }
  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > MAX_MESSAGES) {
    return NextResponse.json({ error: "invalid_message_count" }, { status: 400 })
  }

  const messages: Array<{ id: string; role: "user" | "assistant"; content: string; time?: string }> = []
  let totalCharacters = 0
  for (const raw of body.messages) {
    if (!raw || typeof raw !== "object") {
      return NextResponse.json({ error: "invalid_message" }, { status: 400 })
    }
    const item = raw as Record<string, unknown>
    if ((item.role !== "user" && item.role !== "assistant") || typeof item.content !== "string" || item.content.length > MAX_MESSAGE_LENGTH) {
      return NextResponse.json({ error: "invalid_message" }, { status: 400 })
    }
    totalCharacters += item.content.length
    if (totalCharacters > 120000) {
      return NextResponse.json({ error: "conversation_too_large" }, { status: 413 })
    }
    messages.push({
      id: typeof item.id === "string" ? item.id.slice(0, 80) : crypto.randomUUID(),
      role: item.role,
      content: item.content,
      ...(typeof item.time === "string" ? { time: item.time.slice(0, 40) } : {}),
      ...(typeof item.agentId === "string" && ALLOWED_PARTICIPANTS.has(item.agentId) ? { agentId: item.agentId } : {}),
    })
  }

  const row = {
    ...(id ? { id } : {}),
    user_id: auth.userId,
    agent_id: agentId,
    participants,
    title: title || "Conversation",
    messages,
    updated_at: new Date().toISOString(),
  }

  const result = id
    ? await auth.supabase.from("agent_conversations").upsert(row, { onConflict: "id" }).select("id, agent_id, participants, title, messages, updated_at").single()
    : await auth.supabase.from("agent_conversations").insert(row).select("id, agent_id, participants, title, messages, updated_at").single()
  const { data, error } = result

  if (error || !data) {
    console.error("[agent-memory] write failed:", error?.code || error?.message || "no row returned")
    return NextResponse.json({ error: "agent_memory_save_failed" }, { status: 503 })
  }

  return NextResponse.json({ conversation: data })
}
