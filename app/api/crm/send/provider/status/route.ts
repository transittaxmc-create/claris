import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { getCrmMfaSession } from "@/lib/crm/square"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type StatusMessage = {
  id?: string
  kind?: string
  status?: string
  messageId?: string | null
  error?: { code?: string; message?: string } | null
  updatedAt?: string
}

async function save(admin: NonNullable<ReturnType<typeof crmSupabaseAdmin>>, userId: string, messageId: string, patch: Record<string, unknown>) {
  const { data, error } = await admin.from("crm_messages").update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", messageId).eq("user_id", userId).select("id,send_state,provider_status,provider_error_code,provider_message_id,provider_reference_id,delivered_at,read_at,send_error").maybeSingle()
  if (error || !data) throw new Error("provider_status_persist_failed")
  return data
}

export async function POST(req: Request) {
  const auth = await getCrmMfaSession()
  if (!auth.session) return NextResponse.json({ ok: false, error: auth.error }, { status: auth.error === "mfa_required" ? 403 : 401 })
  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: "crm_message_server_storage_not_configured" }, { status: 503 })
  let body: { messageId?: unknown }
  try { body = await req.json() } catch { return NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400 }) }
  const messageId = typeof body.messageId === "string" ? body.messageId : ""
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(messageId)) {
    return NextResponse.json({ ok: false, error: "invalid_message_id" }, { status: 400 })
  }
  const { data: row, error: readError } = await auth.session.supabase.from("crm_messages")
    .select("id,user_id,channel,provider_message_id,provider_reference_id,provider_status,send_state")
    .eq("id", messageId).eq("user_id", auth.session.userId).maybeSingle()
  if (readError) return NextResponse.json({ ok: false, error: "message_read_failed" }, { status: 502 })
  if (!row) return NextResponse.json({ ok: false, error: "message_not_found" }, { status: 404 })

  try {
    if (row.channel === "WhatsApp") {
      const apiKey = process.env.ZAPCLAW_API_KEY || ""
      const reference = String(row.provider_reference_id || "")
      if (!apiKey || !/^msg_[0-9a-f-]{36}$/i.test(reference)) {
        return NextResponse.json({ ok: false, error: "zapclaw_status_reference_unavailable" }, { status: 409 })
      }
      const base = (process.env.ZAPCLAW_API_BASE_URL || "https://api.zapclaw.app").replace(/\/$/, "")
      const response = await fetch(base + "/api/v1/send/status/" + encodeURIComponent(reference), {
        headers: { "X-API-Key": apiKey, Accept: "application/json" },
        cache: "no-store", signal: AbortSignal.timeout(15_000),
      })
      const status = await response.json().catch(() => ({})) as StatusMessage
      if (!response.ok || !status.status) return NextResponse.json({ ok: false, error: "zapclaw_status_lookup_failed" }, { status: 502 })
      const terminalFailure = ["failed", "rejected", "expired", "cancelled", "superseded"].includes(status.status)
      const delivered = ["delivered", "read"].includes(status.status)
      const patch: Record<string, unknown> = {
        provider_status: status.status,
        provider_status_at: status.updatedAt || new Date().toISOString(),
        provider_error_code: status.error?.code || "",
        send_error: status.error?.message || "",
        send_state: terminalFailure ? "failed" : status.status === "indeterminate" ? "indeterminate" : delivered || status.status === "sent" ? "sent" : row.send_state,
      }
      if (delivered) patch.delivered_at = status.updatedAt || new Date().toISOString()
      if (status.status === "read") patch.read_at = status.updatedAt || new Date().toISOString()
      const saved = await save(admin, auth.session.userId, messageId, patch)
      return NextResponse.json({ ok: true, provider: "zapclaw", status: saved.provider_status, sendState: saved.send_state, deliveryConfirmed: delivered, providerMessageId: saved.provider_message_id || "", providerReferenceId: saved.provider_reference_id || "", providerErrorCode: saved.provider_error_code || "", sendError: saved.send_error || "", deliveredAt: saved.delivered_at || "", readAt: saved.read_at || "" })
    }

    if (row.channel === "SMS") {
      const sid = String(row.provider_message_id || "")
      const accountSid = process.env.TWILIO_ACCOUNT_SID || ""
      const authToken = process.env.TWILIO_AUTH_TOKEN || ""
      if (!sid || !/^SM[a-fA-F0-9]{32}$/.test(sid) || !accountSid || !authToken) {
        return NextResponse.json({ ok: false, error: "twilio_status_reference_unavailable" }, { status: 409 })
      }
      const basic = Buffer.from(accountSid + ":" + authToken, "utf8").toString("base64")
      const response = await fetch("https://api.twilio.com/2010-04-01/Accounts/" + encodeURIComponent(accountSid) + "/Messages/" + encodeURIComponent(sid) + ".json", {
        headers: { Authorization: "Basic " + basic, Accept: "application/json" },
        cache: "no-store", signal: AbortSignal.timeout(15_000),
      })
      const result = await response.json().catch(() => ({})) as { status?: string; error_code?: number | null; error_message?: string | null; date_sent?: string | null }
      if (!response.ok || !result.status) return NextResponse.json({ ok: false, error: "twilio_status_lookup_failed" }, { status: 502 })
      const terminalFailure = ["failed", "undelivered"].includes(result.status)
      const delivered = ["delivered", "read"].includes(result.status)
      const at = result.date_sent || new Date().toISOString()
      const patch: Record<string, unknown> = {
        provider_status: result.status,
        provider_status_at: new Date().toISOString(),
        provider_error_code: String(result.error_code || ""),
        send_error: result.error_message || "",
        send_state: terminalFailure ? "failed" : ["sent", "delivered", "read"].includes(result.status) ? "sent" : row.send_state,
      }
      if (delivered) patch.delivered_at = at
      if (result.status === "read") patch.read_at = at
      const saved = await save(admin, auth.session.userId, messageId, patch)
      return NextResponse.json({ ok: true, provider: "twilio", status: saved.provider_status, sendState: saved.send_state, deliveryConfirmed: delivered, providerMessageId: saved.provider_message_id || "", providerReferenceId: saved.provider_reference_id || "", providerErrorCode: saved.provider_error_code || "", sendError: saved.send_error || "", deliveredAt: saved.delivered_at || "", readAt: saved.read_at || "" })
    }
    return NextResponse.json({ ok: false, error: "unsupported_message_channel" }, { status: 400 })
  } catch {
    return NextResponse.json({ ok: false, error: "provider_status_check_failed" }, { status: 502 })
  }
}
