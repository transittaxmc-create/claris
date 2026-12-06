import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { getCrmMfaSession } from "@/lib/crm/square"
import { OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY, OUTBOUND_LOCK_ERROR } from "@/lib/crm/communications-security"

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
    .select("id,user_id,channel,lane,send_via,provider_message_id,provider_reference_id,provider_status,send_state,to_phone,from_phone,approved_reply,body,provider_idempotency_key,provider_send_started_at,send_error")
    .eq("id", messageId).eq("user_id", auth.session.userId).maybeSingle()
  if (readError) return NextResponse.json({ ok: false, error: "message_read_failed" }, { status: 502 })
  if (!row) return NextResponse.json({ ok: false, error: "message_not_found" }, { status: 404 })

  if (row.channel === "SMS") {
    if (row.send_via === "telnyx_sms") {
      const delivered = ["delivered", "delivery_succeeded"].includes(String(row.provider_status || "").toLowerCase())
      return NextResponse.json({
        ok: true, provider: "telnyx", status: row.provider_status || "unknown",
        sendState: row.send_state, deliveryConfirmed: delivered,
        providerMessageId: row.provider_message_id || "", sendError: row.send_error || "",
      })
    }
    return NextResponse.json({ ok: false, error: "sms_status_uses_phone_dispatch_evidence", sendState: row.send_state }, { status: 409 })
  }

  try {
    if (row.channel === "WhatsApp") {
      const apiKey = process.env.ZAPCLAW_API_KEY || ""
      const reference = String(row.provider_reference_id || "")
      const base = (process.env.ZAPCLAW_API_BASE_URL || "https://api.zapclaw.app").replace(/\/$/, "")
      if (!apiKey) return NextResponse.json({ ok: false, error: "zapclaw_status_reference_unavailable" }, { status: 409 })

      if (!/^msg_[0-9a-f-]{36}$/i.test(reference)) {
        // ZapClaw does not echo API-originated messages. If the initial HTTP
        // response was lost, replay the exact request with the same key while
        // ZapClaw's documented 10-minute idempotency window is still open.
        // Never generate a replacement key here: after the window, a replay
        // could create a second WhatsApp message.
        const startedAt = Date.parse(String(row.provider_send_started_at || ""))
        const ageMs = Date.now() - startedAt
        const idempotencyKey = String(row.provider_idempotency_key || "")
        const toDigits = String(row.to_phone || row.from_phone || "").replace(/\D/g, "")
        const fromDigits = String(process.env.ZAPCLAW_FROM_PHONE || "").replace(/\D/g, "")
        const text = String(row.approved_reply || row.body || "").trim()
        if (row.send_state !== "indeterminate" || !idempotencyKey || !startedAt ||
            !Number.isFinite(ageMs) || ageMs < 0 || ageMs >= 10 * 60 * 1000 ||
            toDigits.length < 8 || toDigits.length > 15 || fromDigits.length < 8 || fromDigits.length > 15 || !text) {
          return NextResponse.json({ ok: false, error: "zapclaw_indeterminate_requires_manual_review" }, { status: 409 })
        }
        if (!OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY) {
          return NextResponse.json({ ok: false, error: OUTBOUND_LOCK_ERROR }, { status: 423 })
        }
        const replay = await fetch(base + "/api/v1/send/text", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-API-Key": apiKey,
            "Idempotency-Key": idempotencyKey,
          },
          body: JSON.stringify({ from: fromDigits, to: toDigits, text }),
          cache: "no-store",
          signal: AbortSignal.timeout(15_000),
        })
        const replayPayload = await replay.json().catch(() => ({})) as {
          message?: string | StatusMessage
          code?: string
        }
        const replayMessage = replayPayload.message && typeof replayPayload.message === "object"
          ? replayPayload.message as StatusMessage & { wamid?: string | null; sentAt?: string | null }
          : null
        if (replay.status === 409 && replayPayload.code === "IDEMPOTENCY_IN_PROGRESS") {
          return NextResponse.json({ ok: true, status: "indeterminate", sendState: "indeterminate", deliveryConfirmed: false, retryInProgress: true })
        }
        if (replay.status === 202 || replayMessage?.status === "indeterminate") {
          const saved = await save(admin, auth.session.userId, messageId, {
            provider_reference_id: replayMessage?.id ? "msg_" + replayMessage.id : null,
            provider_message_id: null,
            provider_status: "indeterminate",
            provider_error_code: replayPayload.code || "DELIVERY_INDETERMINATE",
            send_error: "ZapClaw has not confirmed acceptance or refusal. Keep this message indeterminate and do not create another send.",
            provider_status_at: new Date().toISOString(),
          })
          return NextResponse.json({ ok: true, status: saved.provider_status, sendState: saved.send_state, deliveryConfirmed: false, providerReferenceId: saved.provider_reference_id || "" })
        }
        if (!replay.ok || !replayMessage?.id) {
          return NextResponse.json({ ok: false, error: "zapclaw_idempotency_replay_unresolved", providerCode: replayPayload.code || "" }, { status: 502 })
        }
        const replayStatus = String(replayMessage.status || "sent")
        const failed = ["failed", "rejected", "expired", "cancelled", "superseded"].includes(replayStatus)
        const delivered = ["delivered", "read"].includes(replayStatus)
        const saved = await save(admin, auth.session.userId, messageId, {
          send_state: failed ? "failed" : "sent",
          status: failed ? "approved" : "sent",
          send_via: "zapclaw_whatsapp",
          ext_source: "zapclaw",
          ext_id: replayMessage.wamid || "msg_" + replayMessage.id,
          provider_message_id: replayMessage.wamid || null,
          provider_reference_id: "msg_" + replayMessage.id,
          provider_status: replayStatus,
          provider_error_code: replayMessage.error?.code || "",
          send_error: replayMessage.error?.message || "",
          sent_at: replayMessage.sentAt || new Date().toISOString(),
          provider_status_at: new Date().toISOString(),
          ...(delivered ? { delivered_at: replayMessage.updatedAt || new Date().toISOString() } : {}),
        })
        return NextResponse.json({ ok: true, provider: "zapclaw", status: saved.provider_status, sendState: saved.send_state,
          deliveryConfirmed: delivered, providerMessageId: saved.provider_message_id || "",
          providerReferenceId: saved.provider_reference_id || "", providerErrorCode: saved.provider_error_code || "",
          sendError: saved.send_error || "", deliveredAt: saved.delivered_at || "", readAt: saved.read_at || "",
          idempotencyReplay: true })
      }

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

    return NextResponse.json({ ok: false, error: "unsupported_message_channel" }, { status: 400 })
  } catch {
    return NextResponse.json({ ok: false, error: "provider_status_check_failed" }, { status: 502 })
  }
}
