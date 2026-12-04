import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"

export const runtime = "nodejs"
const AGENTS = new Set(["deepseek", "openai", "anthropic", "gemini", "xai"])
const TOOLS = new Set(["web.search", "github.read", "github.pr.create", "github.file.write", "vercel.preview.deploy", "supabase.schema.read", "supabase.migration.apply"])

async function authClient() {
  const supabase = await crmSupabaseServer()
  if (!supabase) return { error: "crm_auth_not_configured" as const }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return { error: "authentication_required" as const }
  return { supabase, userId }
}

export async function GET(req: Request) {
  const auth = await authClient()
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.error === "authentication_required" ? 401 : 503 })
  const threadId = new URL(req.url).searchParams.get("threadId")
  if (!threadId) return NextResponse.json({ error: "thread_id_required" }, { status: 400 })
  const { data, error } = await auth.supabase.from("agent_tool_permissions")
    .select("id,thread_id,agent_id,tool_key,access_level,enabled,approval_required,updated_at")
    .eq("thread_id", threadId).order("agent_id")
  if (error) {
    console.error("[agent-tool-permissions] read failed:", error.code || error.message)
    return NextResponse.json({ error: "permissions_unavailable" }, { status: 503 })
  }
  return NextResponse.json({ permissions: data || [] })
}

export async function POST(req: Request) {
  const auth = await authClient()
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.error === "authentication_required" ? 401 : 503 })
  let body: Record<string, unknown>
  try { body = await req.json() } catch { return NextResponse.json({ error: "invalid_json" }, { status: 400 }) }
  const threadId = typeof body.threadId === "string" ? body.threadId : ""
  const agentId = typeof body.agentId === "string" ? body.agentId : ""
  const toolKey = typeof body.toolKey === "string" ? body.toolKey : ""
  const accessLevel = body.accessLevel
  if (!threadId || !AGENTS.has(agentId) || !TOOLS.has(toolKey) || !["read", "write", "execute"].includes(String(accessLevel))) {
    return NextResponse.json({ error: "invalid_permission" }, { status: 400 })
  }
  if (accessLevel !== "read" && body.approvalRequired === false) {
    return NextResponse.json({ error: "owner_approval_cannot_be_disabled_for_write_or_execute" }, { status: 400 })
  }
  const { data: thread, error: threadError } = await auth.supabase.from("agent_threads")
    .select("id,participant_ids").eq("id", threadId).single()
  if (threadError || !thread) return NextResponse.json({ error: "thread_not_found" }, { status: 404 })
  if (!(thread.participant_ids || []).includes(agentId)) return NextResponse.json({ error: "agent_not_a_thread_participant" }, { status: 403 })

  const { data, error } = await auth.supabase.from("agent_tool_permissions").upsert({
    thread_id: threadId, user_id: auth.userId, agent_id: agentId, tool_key: toolKey,
    access_level: accessLevel, enabled: body.enabled === true,
    approval_required: accessLevel === "read" ? body.approvalRequired !== false : true,
    updated_at: new Date().toISOString(),
  }, { onConflict: "thread_id,agent_id,tool_key" })
    .select("id,thread_id,agent_id,tool_key,access_level,enabled,approval_required,updated_at").single()
  if (error || !data) {
    console.error("[agent-tool-permissions] write failed:", error?.code || error?.message)
    return NextResponse.json({ error: "permission_save_failed" }, { status: 503 })
  }
  return NextResponse.json({ permission: data })
}
