import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { crmSupabaseAdminReady } from "@/lib/crm/supabase-admin"
import { GATEWAY_AGENT_NAMES } from "@/lib/crm/gateway-channel"
import { extractSalaGatewayText } from "@/lib/crm/sala-bridge"

export const runtime = "nodejs"

// Owner-only read-only Gateway monitor. Unlike the old RLS-only query,
// this uses the server-side CRM service role only after verifying the
// exact CRM owner identity. It shows every agent pair, not only Amani ↔
// ChatGPT, and returns previews/metadata only (never credentials or
// unrestricted message bodies).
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
  const ownerId = (process.env.CRM_OWNER_USER_ID || "").trim()
  if (!ownerId) {
    return NextResponse.json({ available: false, reason: "crm_owner_not_configured", items: [] }, { status: 503 })
  }
  if (userId !== ownerId) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 })
  }
  const admin = await crmSupabaseAdminReady()
  if (!admin) {
    return NextResponse.json({ available: false, reason: "gateway_admin_unavailable", items: [] }, { status: 503 })
  }
  const { data: rows, error: readError } = await admin
    .from("agent_messages")
    .select("id, sender_agent_id, recipient_agent_id, subject, message_type, status, body, sent_at, acknowledgement")
    .order("sent_at", { ascending: false })
    .limit(100)
  if (readError) {
    console.error("[gateway-feed] read failed:", readError.code || readError.message)
    return NextResponse.json({ available: false, reason: "gateway_read_failed", items: [] }, { status: 502 })
  }
  const items = (rows || []).map((row: Record<string, unknown>) => {
    const body = row.body && typeof row.body === "object" ? (row.body as Record<string, unknown>) : {}
    const acknowledgement = row.acknowledgement && typeof row.acknowledgement === "object" ? row.acknowledgement as Record<string, unknown> : {}
    const text = extractSalaGatewayText(body)
    const rawUrl = typeof body.url === "string" ? body.url.trim() : ""
    const resourceUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl.slice(0, 2048) : undefined
    const isReport = ["reporte", "report", "deliverable", "agent_reports"].some((key) => body[key] !== undefined)
    const senderId = String(row.sender_agent_id || "agent")
    const recipientId = String(row.recipient_agent_id || "agent")
    const attachments = Array.isArray(body.attachments) ? body.attachments : body.attachment ? [body.attachment] : []
    return {
      id: String(row.id),
      fromId: senderId,
      toId: recipientId,
      from: GATEWAY_AGENT_NAMES[senderId] || senderId,
      to: GATEWAY_AGENT_NAMES[recipientId] || recipientId,
      subject: typeof row.subject === "string" && row.subject ? row.subject : "(no subject)",
      type: typeof row.message_type === "string" ? row.message_type : "message",
      status: typeof row.status === "string" ? row.status : "unknown",
      acknowledgedBy: typeof acknowledgement.by === "string" ? acknowledgement.by : null,
      hasAttachments: attachments.length > 0,
      preview: text.replace(/\\s+/g, " ").slice(0, 240),
      content: text,
      isReport,
      threadId: typeof body.salaThreadId === "string" ? body.salaThreadId : undefined,
      resourceUrl,
      time: typeof row.sent_at === "string" ? new Date(row.sent_at).toLocaleString() : "",
    }
  })
  return NextResponse.json({ available: true, items })
}
