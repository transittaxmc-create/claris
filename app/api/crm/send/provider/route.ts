import { NextResponse } from "next/server"
import { randomUUID } from "node:crypto"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { getCrmMfaSession } from "@/lib/crm/square"
import { isMessageRecipientAllowedInMode, isMessageSendEnabled, isProtectedCrmRecipient, normalizeProviderPhone } from "@/lib/crm/message-providers"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type OutboxMessage = {
  id: string
  user_id: string
  client_id: string | null
  channel: string
  lane: string | null
  direction: string | null
  status: string
  send_state: string
  approved_reply: string | null
  body: string | null
  to_phone: string | null
  from_phone: string | null
  provider_message_id: string | null
  provider_reference_id: string | null
  provider_idempotency_key: string | null
  media: unknown
}

function jsonError(error: string, status: number, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ ok: false, error, ...extra }, { status })
}

function safeError(value: unknown, fallback: string): string {
  const raw = typeof value === "string" ? value : fallback
  return raw.replace(/[\r\n\t]/g, " ").slice(0, 500) || fallback
}

async function saveState(admin: NonNullable<ReturnType<typeof crmSupabaseAdmin>>, userId: string, messageId: string, patch: Record<string, unknown>) {
  const { data, error } = await admin.from("crm_messages").update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", messageId).eq("user_id", userId).select("id,send_state,provider_status,provider_message_id,provider_reference_id,provider_error_code,send_error").maybeSingle()
  if (error || !data) throw new Error("provider_send_state_persist_failed")
  return data
}

export async function POST(req: Request) {
  const auth = await getCrmMfaSession()
  if (!auth.session) return jsonError(auth.error || "unauthorized", auth.error === "mfa_required" ? 403 : 401)
  const admin = crmSupabaseAdmin()
  if (!admin) return jsonError("crm_message_server_storage_not_configured", 503)

  let body: { messageId?: unknown }
  try { body = await req.json() } catch { return jsonError("invalid_body", 400) }
  const messageId = typeof body.messageId === "string" ? body.messageId : ""
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(messageId)) {
    return jsonError("invalid_message_id", 400)
  }

  const { data: message, error: readError } = await auth.session.supabase.from("crm_messages")
    .select("id,user_id,client_id,channel,lane,direction,status,send_state,approved_reply,body,to_phone,from_phone,provider_message_id,provider_reference_id,provider_idempotency_key,media")
    .eq("id", messageId).eq("user_id", auth.session.userId).maybeSingle()
  if (readError) return jsonError("message_read_failed", 502)
  if (!message) return jsonError("message_not_found", 404)
  const row = message as OutboxMessage
  if (row.status !== "approved") return jsonError("explicit_message_approval_required", 409)
  if (row.send_state === "sent" && row.provider_message_id) {
    return NextResponse.json({ ok: true, alreadyAccepted: true, providerMessageId: row.provider_message_id })
  }
  if (row.send_state === "indeterminate") {
    return jsonError("delivery_indeterminate_check_provider_before_retry", 409, {
      providerMessageId: row.provider_message_id,
      providerReferenceId: row.provider_reference_id,
    })
  }
  if (row.send_state !== "queued") return jsonError("message_not_in_outbox", 409, { sendState: row.send_state })

  const channel = row.channel === "SMS" ? "sms" : row.channel === "WhatsApp" ? "whatsapp" : ""
  if (!channel) return jsonError("unsupported_message_channel", 400)
  // §161: el carril taxes (8109) también envía desde Copiloto, con
  // su propia cuenta ZapClaw; el record con el adjunto queda en el
  // hilo para seguimiento. Mismas puertas: aprobación, consentimiento.
  if ((channel === "sms" && row.lane !== "sms_transport") ||
      (channel === "whatsapp" && row.lane !== "wa_business_transport" && row.lane !== "wa_personal")) {
    return jsonError("message_lane_not_authorized_for_provider", 403)
  }
  const toDigits = normalizeProviderPhone(row.to_phone || row.from_phone)
  if (!toDigits) return jsonError("invalid_message_recipient", 400)
  const text = String(row.approved_reply || row.body || "").trim()
  const mediaItem = Array.isArray(row.media) && row.media[0] && typeof row.media[0] === "object"
    ? row.media[0] as Record<string, unknown> : null
  const hasStoredMedia = !!mediaItem && mediaItem.storage_status === "stored" &&
    typeof mediaItem.storage_path === "string" && mediaItem.storage_path.startsWith(auth.session.userId + "/messages/")
  if ((!text && !hasStoredMedia) || text.length > 4096) return jsonError("message_text_invalid", 400)
  if (!isMessageSendEnabled()) return jsonError("live_message_send_disabled", 503)
  if (!isMessageRecipientAllowedInMode(toDigits)) return jsonError("test_recipient_not_allowlisted", 403)
  let protectedRecipient = false
  try {
    protectedRecipient = await isProtectedCrmRecipient(admin, auth.session.userId, row.client_id, toDigits)
  } catch {
    return jsonError("recipient_policy_lookup_failed", 503)
  }
  if (protectedRecipient) return jsonError("protected_recipient_requires_specific_approval", 403)

  const preferences = await admin.from("crm_message_contact_preferences")
    .select("sms_consent_status,whatsapp_consent_status").eq("user_id", auth.session.userId).eq("phone", toDigits).maybeSingle()
  if (preferences.error) return jsonError("message_consent_read_failed", 503)
  const consentStatus = channel === "sms"
    ? preferences.data?.sms_consent_status || "unknown"
    : preferences.data?.whatsapp_consent_status || "unknown"
  if (consentStatus === "opted_out") return jsonError("recipient_opted_out", 403)
  // A customer-initiated inbound message permits a contextual response.
  // New outbound notices require explicit channel-specific opt-in evidence.
  if (row.direction !== "inbound" && consentStatus !== "opted_in") {
    return jsonError("recipient_consent_required", 403)
  }

  // SMS is dispatched only by the paired Samsung/Muse phone bridge.
  if (channel === "sms") return jsonError("sms_phone_dispatch_required", 409)
  const provider = "zapclaw_whatsapp"
  if (process.env.CRM_PROVIDER_SEND_ENABLED !== "true") return jsonError("provider_sending_disabled", 503)
  const personal = row.lane === "wa_personal"
  const zapApiKey = personal ? (process.env.ZAPCLAW_8109_API_KEY || "") : (process.env.ZAPCLAW_API_KEY || "")
  const zapFrom = personal ? "19342008109" : (process.env.ZAPCLAW_FROM_PHONE || "")
  const zapSecret = personal ? process.env.ZAPCLAW_8109_WEBHOOK_SIGNING_SECRET : process.env.ZAPCLAW_WEBHOOK_SIGNING_SECRET
  if (channel === "whatsapp" && (
      process.env.CRM_WHATSAPP_PROVIDER_SEND_ENABLED !== "true" ||
      !zapApiKey || !zapFrom || !zapSecret
    )) return jsonError("zapclaw_whatsapp_sending_not_approved_or_configured", 503)

  const now = new Date().toISOString()
  const idempotencyKey = row.provider_idempotency_key || "copiloto-zapclaw-" + randomUUID()
  const { data: claimed, error: claimError } = await admin.from("crm_messages").update({
    send_state: "sending",
    send_error: "",
    send_via: provider,
    provider_idempotency_key: channel === "whatsapp" ? idempotencyKey : null,
    provider_send_started_at: now,
    provider_status: "sending",
    provider_status_at: now,
    updated_at: now,
  }).eq("id", messageId).eq("user_id", auth.session.userId).eq("status", "approved").eq("send_state", "queued")
    .select("id").maybeSingle()
  if (claimError) return jsonError("message_send_claim_failed", 503)
  if (!claimed) return jsonError("message_send_already_claimed", 409)

  const base = (process.env.ZAPCLAW_API_BASE_URL || "https://api.zapclaw.app").replace(/\/$/, "")
  const fromDigits = normalizeProviderPhone(zapFrom)
  if (!fromDigits) {
    await saveState(admin, auth.session.userId, messageId, { send_state: "failed", provider_status: "failed", send_error: "ZapClaw sender number is invalid." })
    return jsonError("zapclaw_sender_number_invalid", 503)
  }
  try {
    // §161: con adjunto guardado (carta/PDF en el bucket privado de
    // Copiloto) el envío es documento por ZapClaw: subir bytes →
    // mediaId → send/media. Sin adjunto, texto como siempre.
    let sendPath = "/api/v1/send/text"
    let sendBody: Record<string, unknown> = { from: "+" + fromDigits, to: "+" + toDigits, text }
    if (hasStoredMedia && mediaItem) {
      const { data: file, error: dlError } = await admin.storage
        .from("crm-client-photos").download(String(mediaItem.storage_path))
      if (dlError || !file) throw new Error("stored_media_unavailable")
      const form = new FormData()
      form.append("file", file, String(mediaItem.filename || "document.pdf"))
      form.append("from", "+" + fromDigits)
      const upload = await fetch(base + "/api/v1/media", {
        method: "POST",
        headers: { "X-API-Key": zapApiKey },
        body: form, cache: "no-store", signal: AbortSignal.timeout(30_000),
      })
      const up = await upload.json().catch(() => ({})) as { media_id?: string; mediaId?: string }
      const mediaId = up.media_id || up.mediaId || ""
      if (!upload.ok || !mediaId) throw new Error("zapclaw_media_upload_failed")
      const mime = String(mediaItem.mime_type || "")
      const type = mime.startsWith("image/") ? "image" : mime.startsWith("video/") ? "video"
        : mime.startsWith("audio/") ? "audio" : "document"
      sendPath = "/api/v1/send/media"
      sendBody = {
        from: "+" + fromDigits, to: "+" + toDigits, type, mediaId,
        ...(text ? { caption: text } : {}),
        ...(type === "document" ? { filename: String(mediaItem.filename || "document.pdf") } : {}),
      }
    }
    const response = await fetch(base + sendPath, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": zapApiKey,
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(sendBody),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    })
    const payload = await response.json().catch(() => ({})) as {
      message?: string | { id?: string; wamid?: string | null; status?: string; errorMessage?: string | null; metaErrorCode?: number | null; errorCode?: string | null }
      code?: string
    }
    const msg = payload.message && typeof payload.message === "object" ? payload.message as {
      id?: string; wamid?: string | null; status?: string; errorMessage?: string | null; metaErrorCode?: number | null; errorCode?: string | null
    } : null
    if (response.status === 202 || msg?.status === "indeterminate") {
      await saveState(admin, auth.session.userId, messageId, {
        send_state: "indeterminate", provider_status: "indeterminate",
        provider_reference_id: msg?.id ? "msg_" + msg.id : null,
        provider_message_id: null,
        provider_error_code: String(msg?.metaErrorCode || msg?.errorCode || "DELIVERY_INDETERMINATE"),
        send_error: safeError(msg?.errorMessage, "Meta did not confirm acceptance or refusal; do not create a new send."),
        provider_status_at: new Date().toISOString(),
      })
      return jsonError("whatsapp_delivery_indeterminate", 202, { providerReferenceId: msg?.id ? "msg_" + msg.id : null })
    }
    if (!response.ok || !msg?.id || msg.status === "failed") {
      await saveState(admin, auth.session.userId, messageId, {
        send_state: "failed", provider_status: "failed",
        provider_reference_id: msg?.id ? "msg_" + msg.id : null,
        provider_error_code: String(msg?.metaErrorCode || msg?.errorCode || payload.code || response.status),
        send_error: safeError(msg?.errorMessage, typeof payload.message === "string" ? payload.message : "ZapClaw rejected the WhatsApp send"),
        provider_status_at: new Date().toISOString(),
      })
      return jsonError("zapclaw_send_rejected", 502)
    }
    const providerStatus = String(msg.status || "sent")
    const saved = await saveState(admin, auth.session.userId, messageId, {
      send_state: "sent",
      status: "sent",
      send_via: provider,
      ext_source: "zapclaw",
      ext_id: msg.wamid || "msg_" + msg.id,
      provider_message_id: msg.wamid || null,
      provider_reference_id: "msg_" + msg.id,
      provider_status: providerStatus,
      provider_error_code: "",
      send_error: "",
      sent_at: new Date().toISOString(),
      provider_status_at: new Date().toISOString(),
    })
    return NextResponse.json({
      ok: true, provider: "zapclaw", providerAccepted: true,
      deliveryConfirmed: ["delivered", "read"].includes(providerStatus),
      status: saved.provider_status, sendState: saved.send_state, providerMessageId: msg.wamid || null,
      providerReferenceId: "msg_" + msg.id, providerErrorCode: saved.provider_error_code || "", sendError: saved.send_error || "",
    })
  } catch {
    // Keep the same idempotency key so a controlled retry can never create a
    // second Meta send during ZapClaw's idempotency window.
    await saveState(admin, auth.session.userId, messageId, {
      send_state: "indeterminate", provider_status: "indeterminate",
      send_error: "ZapClaw send response was lost; reconcile using the same idempotency key.",
      provider_status_at: new Date().toISOString(),
    })
    return jsonError("whatsapp_delivery_indeterminate", 202)
  }
}
