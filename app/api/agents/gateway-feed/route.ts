import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { crmSupabaseAdminReady } from "@/lib/crm/supabase-admin"
import { GATEWAY_AGENT_NAMES } from "@/lib/crm/gateway-channel"
import { extractSalaGatewayText } from "@/lib/crm/sala-bridge"

export const runtime = "nodejs"

// Owner-only, read-only Gateway inbox. Use the server-side admin reader
// after validating the owner's session; the authenticated Data API reader
// can return an empty set under the Gateway table's service-only RLS.
export async function GET() {
  const supabase = await crmSupabaseServer()
  if (!supabase) return NextResponse.json({ available: false, reason: "crm_auth_not_configured", items: [] })
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return NextResponse.json({ error: "authentication_required" }, { status: 401 })

  const admin = await crmSupabaseAdminReady()
  if (!admin) return NextResponse.json({ available: false, reason: "gateway_admin_unavailable", items: [] })

  const { data: rows, error: readError } = await admin
    .from("agent_messages")
    .select("id, sender_agent_id, recipient_agent_id, subject, message_type, body, sent_at")
    .order("sent_at", { ascending: false })
    .limit(100)
  if (readError) {
    console.error("[gateway-feed] read failed:", readError.code || readError.message)
    return NextResponse.json({ available: false, reason: "gateway_read_failed", items: [] })
  }

  const salaId = (id: string) => id === "chatgpt" ? "openai" : id === "claude" ? "anthropic" : id
  const items = (rows || []).map((row: Record<string, unknown>) => {
    const body = row.body && typeof row.body === "object" && !Array.isArray(row.body) ? row.body as Record<string, unknown> : {}
    const content = extractSalaGatewayText(body)
    const rawUrl = typeof body.url === "string" ? body.url.trim() : ""
    const resourceUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl.slice(0, 2048) : undefined
    const sender = String(row.sender_agent_id || "agent")
    const recipient = String(row.recipient_agent_id || "agent")
    const isReport = ["reporte", "report", "deliverable", "agent_reports"].some((key) => body[key] !== undefined)
    return {
      id: String(row.id),
      agentId: salaId(sender),
      from: GATEWAY_AGENT_NAMES[sender] || sender,
      to: GATEWAY_AGENT_NAMES[recipient] || recipient,
      subject: typeof row.subject === "string" && row.subject ? row.subject : "(no subject)",
      type: typeof row.message_type === "string" ? row.message_type : "message",
      preview: content.replace(/\s+/g, " ").slice(0, 240),
      content,
      isReport,
      threadId: typeof body.salaThreadId === "string" ? body.salaThreadId : undefined,
      resourceUrl,
      time: typeof row.sent_at === "string" ? new Date(row.sent_at).toLocaleString() : "",
    }
  })
  return NextResponse.json({ available: true, items })
}
