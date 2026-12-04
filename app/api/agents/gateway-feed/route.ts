import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"

export const runtime = "nodejs"

// Read-only view of the Agent Gateway traffic (Amani <-> ChatGPT) for the
// workspace's live activity panel. Owner session only, exactly like
// /api/agents/status. The Gateway tables (agent_messages) live in this same
// CRM project and RLS decides what the owner's session may read: with no
// owner read policy PostgREST returns an empty set, and this route then
// reports available:false instead of inventing data. It returns metadata
// plus a short preview only — never full bodies, never any credential —
// and it never writes anything.
export async function GET() {
  const supabase = await crmSupabaseServer()
  if (!supabase) {
    return NextResponse.json({ available: false, reason: "crm_auth_not_configured", items: [] })
  }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) {
    return NextResponse.json({ error: "authentication_required" }, { status: 401 })
  }
  const { data: rows, error: readError } = await supabase
    .from("agent_messages")
    .select("id, sender_agent_id, recipient_agent_id, subject, message_type, body, created_at")
    .order("created_at", { ascending: false })
    .limit(20)
  if (readError) {
    return NextResponse.json({ available: false, reason: "gateway_read_failed", items: [] })
  }
  if (!rows || rows.length === 0) {
    return NextResponse.json({ available: false, reason: "gateway_owner_read_empty", items: [] })
  }
  const names: Record<string, string> = { muse: "Amani", chatgpt: "ChatGPT" }
  const items = rows.map((row: Record<string, unknown>) => {
    const body = row.body && typeof row.body === "object" ? (row.body as Record<string, unknown>) : {}
    const text = typeof body.text === "string" ? body.text : ""
    return {
      id: String(row.id),
      from: names[String(row.sender_agent_id)] || String(row.sender_agent_id || "agent"),
      to: names[String(row.recipient_agent_id)] || String(row.recipient_agent_id || "agent"),
      subject: typeof row.subject === "string" && row.subject ? row.subject : "(no subject)",
      type: typeof row.message_type === "string" ? row.message_type : "message",
      preview: text.replace(/\s+/g, " ").slice(0, 240),
      time: typeof row.created_at === "string" ? new Date(row.created_at).toLocaleString() : "",
    }
  })
  return NextResponse.json({ available: true, items })
}
