import { NextResponse } from "next/server"
import { createHash, randomUUID } from "node:crypto"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { getCrmMfaSession } from "@/lib/crm/square"
import { isMessageRecipientAllowedInMode, isMessageSendEnabled, isProtectedCrmRecipient, normalizeProviderPhone } from "@/lib/crm/message-providers"
import { normalizeTelnyxPhone, telnyxE164 } from "@/lib/crm/telnyx-sms"
import { OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY, OUTBOUND_LOCK_ERROR } from "@/lib/crm/communications-security"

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
  if (!OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY) return jsonError(OUTBOUND_LOCK_ERROR, 423)
  const admin = crmSupabaseAdmin()
  if (!admin) return jsonError("crm_message_server_storage_not_configured", 503)

  let body: { messageId?: unknown }
  try { body = await req.json() } catch { return jsonError("invalid_body", 400) }
  const messageId = typeof body.messageId === "string" ? body.messageId : ""
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(messageId)) {
    return jsonError("invalid_message_id", 400)
  }

  const { data: message, error: readError } = await auth.session.supabase.from("crm_messages")
    .select("id,user_id,client_id,channel,lane,direction,status,send_state,approved_reply,body,to_phone,from_phone,provider_message_id,provider_reference_id,provider_idempotency_key")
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
  if ((channel === "sms" && row.lane !== "sms_transport") ||
      (channel === "whatsapp" && row.lane !== "wa_business_transport")) {
    return jsonError("message_lane_not_authorized_for_provider", 403)
  }
  // Replies to inbound messages must go back to the original sender.
  // The inbound row to_phone is the business number that received it.
  const recipientPhone = row.direction === "inbound" ? row.from_phone : row.to_phone || row.from_phone
  const toDigits = channel === "sms"
    ? normalizeTelnyxPhone(recipientPhone)
    : normalizeProviderPhone(recipientPhone)
  if (!toDigits) return jsonError("invalid_message_recipient", 400)
  const text = String(row.approved_reply || row.body || "").trim()
  if (!text || text.length > 4096) return jsonError("message_text_invalid", 400)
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

  const provider = channel === "sms" ? "telnyx_sms" : "zapclaw_whatsapp"
  if (process.env.CRM_PROVIDER_SEND_ENABLED !== "true") return jsonError("provider_sending_disabled", 503)
  if (channel === "whatsapp" && (
      process.env.CRM_WHATSAPP_PROVIDER_SEND_ENABLED !== "true" ||
      !process.env.ZAPCLAW_API_KEY || !process.env.ZAPCLAW_FROM_PHONE ||
      !process.env.ZAPCLAW_WEBHOOK_SIGNING_SECRET
    )) return jsonError("zapclaw_whatsapp_sending_not_approved_or_configured", 503)
  if (channel === "sms" && (
      process.env.CRM_SMS_PROVIDER_SEND_ENABLED !== "true" ||
      !process.env.TELNYX_API_KEY || !process.env.TELNYX_MESSAGING_PROFILE_ID
    )) return jsonError("telnyx_sms_sending_not_configured_or_enabled", 503)
  const telnyxFrom = normalizeTelnyxPhone(process.env.TELNYX_SMS_FROM_NUMBER)
  const telnyxFromE164 = telnyxE164(process.env.TELNYX_SMS_FROM_NUMBER)
  const telnyxToE164 = telnyxE164(recipientPhone)
  const telnyxNumbers = String(process.env.CRM_SMS_EXISTING_NUMBERS || "")
    .split(/[;,\\n]+/).map(normalizeTelnyxPhone).filter(Boolean)
  if (channel === "sms" && (!telnyxFrom || !telnyxFromE164 || !telnyxToE164 || !telnyxNumbers.includes(telnyxFrom))) {
    return jsonError("telnyx_sender_must_be_an_allowlisted_existing_number", 503)
  }

  const now = new Date().toISOString()
  const idempotencyKey = row.provider_idempotency_key || "copiloto-zapclaw-" + randomUUID()
  const { data: claimed, error: claimError } = await admin.from("crm_messages").update({
    send_state: "sending",
    send_error: "",
    send_via: "",
    provider_idempotency_key: channel === "whatsapp" ? idempotencyKey : null,
    provider_send_started_at: now,
    provider_status: "sending",
    provider_status_at: now,
    updated_at: now,
  }).eq("id", messageId).eq("user_id", auth.session.userId).eq("status", "approved").eq("send_state", "queued")
    .select("id").maybeSingle()
  if (claimError) return jsonError("message_send_claim_failed", 503)
  if (!claimed) return jsonError("message_send_already_claimed", 409)

  // Issue a short-lived AAL2 owner authorization for this exact payload,
  // then bind the provider identity before the atomic one-time consume.
  const senderPhone = channel === "sms"
    ? telnyxFromE164
    : "+" + normalizeProviderPhone(process.env.ZAPCLAW_FROM_PHONE)
  const contentSha256 = createHash("sha256").update(text, "utf8").digest("hex")
  if (!auth.session.sessionId || !/^\\+[1-9][0-9]{7,14}$/.test(senderPhone)) {
    await saveState(admin, auth.session.userId, messageId, {
      send_state: "queued", send_via: "", provider_status: "",
      send_error: "Owner session or provider sender binding is unavailable; no provider request was made.",
    }).catch(() => null)
    return jsonError("owner_message_authorization_binding_unavailable", 423)
  }
  const { data: issued, error: issueError } = await auth.session.supabase.rpc(
    "crm_issue_message_send_authorization",
    {
      p_message_id: messageId,
      p_recipient_phone: toDigits,
      p_sender_phone: senderPhone,
      p_channel: channel,
      p_provider: provider,
      p_content_sha256: contentSha256,
      p_executor_id: "crm-provider-api",
    },
  )
  const authorization = Array.isArray(issued) ? issued[0] : issued
  if (issueError || !authorization?.authorization_id || !authorization?.nonce) {
    await saveState(admin, auth.session.userId, messageId, {
      send_state: "queued", send_via: "", provider_status: "",
      send_error: "Owner single-use authorization could not be issued; no provider request was made.",
    }).catch(() => null)
    return jsonError("owner_message_authorization_failed", 423)
  }

  const { data: providerBound, error: providerBindError } = await admin.from("crm_messages").update({
    send_via: provider,
    updated_at: new Date().toISOString(),
  }).eq("id", messageId).eq("user_id", auth.session.userId).eq("send_state", "sending").eq("send_via", "")
    .select("id").maybeSingle()
  if (providerBindError || !providerBound) {
    await saveState(admin, auth.session.userId, messageId, {
      send_state: "queued", send_via: "", provider_status: "",
      send_error: "Provider identity could not be bound to the approved message; no provider request was made.",
    }).catch(() => null)
    return jsonError("owner_message_provider_binding_failed", 423)
  }

  const { data: consumed, error: consumeError } = await admin.rpc("crm_consume_message_send_authorization", {
    p_authorization_id: authorization.authorization_id,
    p_nonce: authorization.nonce,
    p_message_id: messageId,
    p_user_id: auth.session.userId,
    p_actor_id: auth.session.userId,
    p_owner_session_id: auth.session.sessionId,
    p_recipient_phone: toDigits,
    p_sender_phone: senderPhone,
    p_channel: channel,
    p_provider: provider,
    p_content_sha256: contentSha256,
    p_executor_id: "crm-provider-api",
    p_consume_request_id: randomUUID(),
  })
  const consumeResult = Array.isArray(consumed) ? consumed[0] : consumed
  if (consumeError || consumeResult?.consumed !== true) {
    await saveState(admin, auth.session.userId, messageId, {
      send_state: "queued", send_via: "", provider_status: "",
      send_error: "Owner authorization was not consumed; no provider request was made.",
    }).catch(() => null)
    return jsonError("owner_message_authorization_consume_denied", 423)
  }

  if (channel === "sms") {
    try {
      const response = await fetch("https://api.telnyx.com/v2/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + (process.env.TELNYX_API_KEY || ""),
        },
        body: JSON.stringify({
          from: telnyxFromE164,
          to: telnyxToE164,
          text,
          messaging_profile_id: process.env.TELNYX_MESSAGING_PROFILE_ID,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      })
      const payload = await response.json().catch(() => ({})) as {
        data?: { id?: string; to?: Array<{ status?: string }> }
        errors?: Array<{ code?: string; detail?: string; title?: string }>
      }
      const providerId = String(payload.data?.id || "")
      if (!response.ok || !providerId) {
        const rejected = response.status >= 400 && response.status < 500
        await saveState(admin, auth.session.userId, messageId, {
          send_state: rejected ? "failed" : "indeterminate",
          provider_status: rejected ? "failed" : "indeterminate",
          provider_error_code: String(payload.errors?.[0]?.code || response.status || "TELNYX_SEND_UNCONFIRMED"),
          send_error: safeError(payload.errors?.[0]?.detail || payload.errors?.[0]?.title, "Telnyx did not confirm the SMS request."),
          provider_status_at: new Date().toISOString(),
        })
        return jsonError(rejected ? "telnyx_send_rejected" : "telnyx_send_indeterminate", rejected ? 502 : 202)
      }
      const providerStatus = String(payload.data?.to?.[0]?.status || "queued").toLowerCase()
      const saved = await saveState(admin, auth.session.userId, messageId, {
        send_state: "sent",
        status: "sent",
        send_via: "telnyx_sms",
        from_phone: telnyxFromE164,
        ext_source: "telnyx",
        ext_id: providerId,
        provider_message_id: providerId,
        provider_reference_id: providerId,
        provider_status: providerStatus,
        provider_error_code: "",
        send_error: "",
        sent_at: new Date().toISOString(),
        provider_status_at: new Date().toISOString(),
      })
      return NextResponse.json({
        ok: true, provider: "telnyx", providerAccepted: true,
        deliveryConfirmed: ["delivered", "delivery_succeeded"].includes(providerStatus),
        status: saved.provider_status, sendState: saved.send_state, providerMessageId: providerId,
      })
    } catch {
      await saveState(admin, auth.session.userId, messageId, {
        send_state: "indeterminate", provider_status: "indeterminate",
        send_error: "Telnyx response was lost; reconcile by provider event before any retry.",
        provider_status_at: new Date().toISOString(),
      })
      return jsonError("telnyx_send_indeterminate", 202)
    }
  }

  const base = (process.env.ZAPCLAW_API_BASE_URL || "https://api.zapclaw.app").replace(/\/$/, "")
  const fromDigits = normalizeProviderPhone(process.env.ZAPCLAW_FROM_PHONE)
  if (!fromDigits) {
    await saveState(admin, auth.session.userId, messageId, { send_state: "failed", provider_status: "failed", send_error: "ZapClaw sender number is invalid." })
    return jsonError("zapclaw_sender_number_invalid", 503)
  }
  try {
    const response = await fetch(base + "/api/v1/send/text", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": process.env.ZAPCLAW_API_KEY || "",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({ from: "+" + fromDigits, to: "+" + toDigits, text }),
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
