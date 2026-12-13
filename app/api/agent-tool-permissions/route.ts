import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { FULL_ACCESS_TOOLS, GRANT_AGENTS, GRANT_READ_TOOLS, GRANT_WRITE_TOOLS, SALA_SQL_PENDING_MESSAGE, isSalaSqlPendingError } from "@/lib/crm/agent-grants"

export const runtime = "nodejs"

// §115 (orden de Miguel, 2026-12-05 22:55 EST): el acceso por
// agente y servicio lo asigna MIGUEL con un switch por agente en la
// Sala — cualquier agente de la sala puede recibirlo, no solo los
// cinco originales. La lista es la misma de participantes de la
// sala (agent-workspace) y de /api/agent-threads.
// §148: la lista vive en lib/crm/agent-grants (lógica pura con
// pruebas); esta ruta solo la aplica.
const AGENTS = GRANT_AGENTS
const READ_TOOLS = GRANT_READ_TOOLS
const WRITE_TOOLS = GRANT_WRITE_TOOLS

// §148: si la base rechaza al agente nuevo con el check viejo, la
// respuesta lo nombra — falta el SQL de Miguel — en vez de un 503
// genérico que la pantalla no puede explicar.
function sqlPending(error: { code?: string; message?: string; details?: string } | null | undefined) {
  if (!isSalaSqlPendingError(error)) return null
  return NextResponse.json(
    { error: "sala_sql_pending", message: SALA_SQL_PENDING_MESSAGE },
    { status: 409 },
  )
}

async function authClient() {
  const supabase = await crmSupabaseServer()
  if (!supabase) return { error: "crm_auth_not_configured" as const }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return { error: "authentication_required" as const }
  return { supabase, userId }
}

const validId = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)

export async function GET(req: Request) {
  const auth = await authClient()
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.error === "authentication_required" ? 401 : 503 })
  const threadId = new URL(req.url).searchParams.get("threadId") || ""
  if (!validId(threadId)) return NextResponse.json({ error: "invalid_thread_id" }, { status: 400 })
  const { data: thread } = await auth.supabase.from("agent_threads")
    .select("id,topic_memory").eq("id", threadId).eq("user_id", auth.userId).maybeSingle()
  if (!thread) return NextResponse.json({ permissions: [] })
  const parentId = (thread.topic_memory as Record<string, unknown> | null)?.parentThreadId
  const grantThreadId = typeof parentId === "string" && validId(parentId) ? parentId : threadId
  const { data, error } = await auth.supabase.from("agent_tool_permissions")
    .select("agent_id,tool_key,access_level,enabled,approval_required")
    .eq("thread_id", grantThreadId).eq("user_id", auth.userId)
  if (error) {
    console.error("[agent-tool-permissions] read failed:", error.code || error.message)
    return sqlPending(error) || NextResponse.json({ error: "permissions_unavailable" }, { status: 503 })
  }
  return NextResponse.json({ permissions: data || [] })
}

export async function POST(req: Request) {
  const auth = await authClient()
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.error === "authentication_required" ? 401 : 503 })
  let raw: unknown
  try { raw = await req.json() } catch { return NextResponse.json({ error: "invalid_json" }, { status: 400 }) }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return NextResponse.json({ error: "invalid_body" }, { status: 400 })
  const body = raw as Record<string, unknown>
  const threadId = typeof body.threadId === "string" ? body.threadId : ""
  const agentId = typeof body.agentId === "string" ? body.agentId : ""
  const toolKey = typeof body.toolKey === "string" ? body.toolKey : ""
  // §162: "full.access" es el UNICO switch de la Sala — enciende o
  // apaga las cuatro herramientas de ese agente en una sola accion.
  const toolKeys = toolKey === "full.access" ? [...FULL_ACCESS_TOOLS] : [toolKey]
  if (!validId(threadId) || !AGENTS.has(agentId) || !toolKeys.every((k) => READ_TOOLS.has(k) || WRITE_TOOLS.has(k)) || typeof body.enabled !== "boolean") {
    return NextResponse.json({ error: "invalid_read_permission" }, { status: 400 })
  }

  let { data: thread } = await auth.supabase.from("agent_threads")
    .select("id,participant_ids,topic_memory").eq("id", threadId).eq("user_id", auth.userId).maybeSingle()
  const parentId = (thread?.topic_memory as Record<string, unknown> | null)?.parentThreadId
  const grantThreadId = typeof parentId === "string" && validId(parentId) ? parentId : threadId
  if (grantThreadId !== threadId) {
    const { data: parent } = await auth.supabase.from("agent_threads").select("id,participant_ids,topic_memory").eq("id", grantThreadId).eq("user_id", auth.userId).maybeSingle()
    if (parent) thread = parent
  }
  if (!thread) {
    const { data: created, error: createError } = await auth.supabase.from("agent_threads").insert({
      id: threadId,
      user_id: auth.userId,
      title: "New topic",
      topic_key: threadId,
      participant_ids: Array.from(new Set(["openai", agentId])),
      topic_memory: {},
      messages: [],
    }).select("id,participant_ids,topic_memory").single()
    if (createError || !created) {
      console.error("[agent-tool-permissions] topic bootstrap failed:", createError?.code || createError?.message)
      return sqlPending(createError) || NextResponse.json({ error: "topic_not_available" }, { status: 503 })
    }
    thread = created
  }
  if (!(thread.participant_ids || []).includes(agentId)) {
    const updatedParticipants = [...new Set([...(thread.participant_ids || []), agentId, "openai"])]
    const { data: updatedThread, error: updateThreadError } = await auth.supabase.from("agent_threads")
      .update({ participant_ids: updatedParticipants, updated_at: new Date().toISOString() })
      .eq("id", grantThreadId).eq("user_id", auth.userId)
      .select("id,participant_ids,topic_memory").single()
    if (updateThreadError || !updatedThread) {
      return sqlPending(updateThreadError) || NextResponse.json({ error: "agent_not_a_thread_participant" }, { status: 403 })
    }
    thread = updatedThread
  }

  const { data, error } = await auth.supabase.from("agent_tool_permissions").upsert(
    toolKeys.map((key) => ({
      thread_id: grantThreadId,
      user_id: auth.userId,
      agent_id: agentId,
      tool_key: key,
      access_level: WRITE_TOOLS.has(key) ? "write" : "read",
      enabled: body.enabled,
      // This endpoint is the owner's explicit switch action.
      approval_required: false,
      updated_at: new Date().toISOString(),
    })),
    { onConflict: "thread_id,agent_id,tool_key" },
  ).select("agent_id,tool_key,access_level,enabled,approval_required")
  if (error || !data || data.length !== toolKeys.length) {
    console.error("[agent-tool-permissions] write failed:", error?.code || error?.message || "no row returned")
    return sqlPending(error) || NextResponse.json({ error: "permission_save_failed" }, { status: 503 })
  }
  return NextResponse.json({ permission: data[0], permissions: data })
}
