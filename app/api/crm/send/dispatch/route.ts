import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { verifyPhoneDispatchSignature } from "@/lib/crm/phone-dispatch"
import { isMessageRecipientAllowedInMode, isMessageSendEnabled, isProtectedCrmRecipient, normalizeProviderPhone, parseProviderTimestamp, providerEventKey, uniqueClientIdForPhone } from "@/lib/crm/message-providers"
import { parseMessageForReservation } from "@/lib/crm/parse-message"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function config() {
  const secret = process.env.CRM_PHONE_DISPATCH_SECRET || ""
  const ownerId = process.env.CRM_PHONE_DISPATCH_OWNER_ID || ""
  const deviceId = process.env.CRM_PHONE_DISPATCH_DEVICE_ID || "samsung-s26-ultra"
  const phoneNumber = normalizeProviderPhone(process.env.CRM_PHONE_DISPATCH_PHONE_NUMBER)
  const enabled = process.env.CRM_PHONE_DISPATCH_ENABLED === "true"
  const supabase = crmSupabaseAdmin()
  if (!enabled || secret.length < 32 || !UUID.test(ownerId) || !supabase) return null
  return { secret, ownerId, deviceId, phoneNumber, supabase }
}

type DispatchClaimSnapshot = {
  id: string
  dispatch_claim_token: string
  dispatch_attempts: number
}

async function releaseDispatchClaims(
  supabase: NonNullable<ReturnType<typeof crmSupabaseAdmin>>,
  ownerId: string,
  snapshots: DispatchClaimSnapshot[],
): Promise<boolean> {
  let failed = false
  for (const snapshot of snapshots) {
    const { error } = await supabase.from("crm_messages").update({
      send_state: "queued",
      send_via: "",
      dispatch_claim_token: null,
      dispatch_claimed_at: null,
      dispatch_device_id: null,
      dispatch_result_at: null,
      dispatch_attempts: Math.max(0, Number(snapshot.dispatch_attempts || 0) - 1),
      updated_at: new Date().toISOString(),
    }).eq("id", snapshot.id).eq("user_id", ownerId)
      .eq("send_state", "sending").eq("dispatch_claim_token", snapshot.dispatch_claim_token)
    if (error) failed = true
  }
  return !failed
}

function rpcStatus(message: string): number {
  if (message.includes("dispatch_message_not_found") || message.includes("phone_delivery_message_not_found")) return 404
  if (
    message.includes("dispatch_claim_mismatch") ||
    message.includes("dispatch_device_mismatch") ||
    message.includes("dispatch_message_not_claimed") ||
    message.includes("dispatch_result_conflict") ||
    message.includes("dispatch_request_id_conflict") ||
    message.includes("phone_delivery_identity_mismatch") ||
    message.includes("phone_delivery_send_not_accepted") ||
    message.includes("phone_delivery_result_conflict")
  ) return 409
  if (message.includes("dispatch_outcome_invalid") || message.includes("dispatch_result_fields_missing") || message.includes("dispatch_owner_device_or_request_missing") || message.includes("dispatch_provider_message_id_missing") || message.includes("phone_delivery_payload_invalid")) return 400
  return 502
}

/**
 * Authenticated Samsung S26 Ultra → Muse/Amani bridge.
 *
 * HMAC: hex(HMAC-SHA256(secret, timestamp + "." + exactRawBody))
 * Headers: X-CRM-Dispatch-Timestamp (Unix seconds),
 *          X-CRM-Dispatch-Signature (hex)
 *
 * action=claim returns only approved SMS rows atomically claimed as sending.
 * A stable requestId makes a retried claim return the same batch, never a new one.
 * action=result records sent, failed or indeterminate local phone outcome.
 * "sent" is NOT carrier delivery; only action=delivery can confirm delivery.
 */
export async function POST(req: Request) {
  const cfg = config()
  if (!cfg) {
    return NextResponse.json({
      ok: false,
      error: "phone_dispatch_not_configured",
      message: "The authenticated phone dispatcher is disabled or missing CRM-only server configuration.",
    }, { status: 503 })
  }

  const rawBody = await req.text()
  if (rawBody.length > 32_000) return NextResponse.json({ ok: false, error: "request_too_large" }, { status: 413 })

  const timestamp = req.headers.get("x-crm-dispatch-timestamp") || ""
  const signature = req.headers.get("x-crm-dispatch-signature") || ""
  if (!verifyPhoneDispatchSignature({ secret: cfg.secret, timestamp, signature, rawBody })) {
    return NextResponse.json({ ok: false, error: "invalid_dispatch_signature" }, { status: 401 })
  }

  let body: Record<string, unknown>
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 })
  }

  const deviceId = String(body.deviceId || "")
  if (deviceId !== cfg.deviceId) return NextResponse.json({ ok: false, error: "dispatch_device_not_allowed" }, { status: 403 })

  if (body.action === "inbound") {
    if (!cfg.phoneNumber) return NextResponse.json({ ok: false, error: "phone_inbound_number_not_configured" }, { status: 503 })
    const externalMessageId = String(body.externalMessageId || body.messageId || "")
    const fromPhone = normalizeProviderPhone(body.fromPhone || body.from)
    const toPhone = normalizeProviderPhone(body.toPhone || body.to)
    const rawMessageText = String(body.text || body.body || "").trim()
    if (rawMessageText.length > 4096) return NextResponse.json({ ok: false, error: "phone_inbound_message_too_long" }, { status: 413 })
    const messageText = rawMessageText
    const receivedAt = parseProviderTimestamp(body.receivedAt) || new Date().toISOString()
    const fromName = String(body.fromName || "").trim().slice(0, 120)
    if (!/^[A-Za-z0-9._:-]{1,200}$/.test(externalMessageId) || !fromPhone || toPhone !== cfg.phoneNumber || !messageText) {
      return NextResponse.json({ ok: false, error: "invalid_phone_inbound_message" }, { status: 400 })
    }
    if (Array.isArray(body.media) && body.media.length) {
      return NextResponse.json({ ok: false, error: "mms_media_not_yet_supported" }, { status: 422 })
    }
    const eventKey = providerEventKey(["muse_phone", "message.inbound", externalMessageId])
    const { data: existingEvent, error: eventReadError } = await cfg.supabase.from("crm_message_provider_events")
      .select("id,processed_at").eq("user_id", cfg.ownerId).eq("provider", "muse_phone").eq("event_key", eventKey).maybeSingle()
    if (eventReadError) return NextResponse.json({ ok: false, error: "phone_inbound_event_read_failed" }, { status: 503 })
    if (existingEvent?.processed_at) return NextResponse.json({ ok: true, duplicate: true })
    let eventId = existingEvent?.id as string | undefined
    if (!eventId) {
      const { data, error } = await cfg.supabase.from("crm_message_provider_events").insert({
        user_id: cfg.ownerId, provider: "muse_phone", event_key: eventKey,
        event_type: "message.inbound", external_message_id: externalMessageId,
        payload: { from_phone: fromPhone, to_phone: toPhone, body: messageText, received_at: receivedAt },
      }).select("id").single()
      if (error?.code === "23505") {
        const { data: raced, error: racedError } = await cfg.supabase.from("crm_message_provider_events")
          .select("id,processed_at").eq("user_id", cfg.ownerId).eq("provider", "muse_phone").eq("event_key", eventKey).maybeSingle()
        if (racedError || !raced) return NextResponse.json({ ok: false, error: "phone_inbound_event_retry_required" }, { status: 503 })
        if (raced.processed_at) return NextResponse.json({ ok: true, duplicate: true })
        eventId = raced.id
      } else if (error || !data) {
        return NextResponse.json({ ok: false, error: "phone_inbound_event_persist_failed" }, { status: 503 })
      } else {
        eventId = data.id
      }
    }
    if (!eventId) return NextResponse.json({ ok: false, error: "phone_inbound_event_id_missing" }, { status: 503 })
    const { data: duplicateMessage, error: duplicateReadError } = await cfg.supabase.from("crm_messages")
      .select("id").eq("user_id", cfg.ownerId).eq("ext_source", "muse_phone").eq("ext_id", externalMessageId).maybeSingle()
    if (duplicateReadError) return NextResponse.json({ ok: false, error: "phone_inbound_message_lookup_failed" }, { status: 503 })
    if (!duplicateMessage) {
      const { data: clientRows, error: clientReadError } = await cfg.supabase.from("crm_clients")
        .select("id,phone").eq("user_id", cfg.ownerId).not("phone", "is", null).limit(5000)
      if (clientReadError) return NextResponse.json({ ok: false, error: "phone_inbound_contact_lookup_failed" }, { status: 503 })
      const clientId = uniqueClientIdForPhone(clientRows || [], fromPhone)
      const keyword = messageText.toUpperCase()
      const smsOptOut = ["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"].includes(keyword)
      const smsOptIn = ["START", "UNSTOP", "YES"].includes(keyword)
      const smsHelp = ["HELP", "INFO"].includes(keyword)
      if (smsOptOut || smsOptIn) {
        const { error } = await cfg.supabase.from("crm_message_contact_preferences").upsert({
          user_id: cfg.ownerId, phone: fromPhone,
          sms_consent_status: smsOptOut ? "opted_out" : "opted_in",
          sms_consent_at: smsOptIn ? new Date().toISOString() : null,
          sms_opted_out_at: smsOptOut ? new Date().toISOString() : null,
          sms_consent_source: "muse_phone_keyword",
          sms_consent_evidence: messageText.slice(0, 500),
          updated_at: new Date().toISOString(),
        }, { onConflict: "user_id,phone" })
        if (error) return NextResponse.json({ ok: false, error: "phone_inbound_consent_update_failed" }, { status: 503 })
      }
      const parsed = parseMessageForReservation(messageText)
      const { error } = await cfg.supabase.from("crm_messages").insert({
        user_id: cfg.ownerId, client_id: clientId, reservation_id: null,
        channel: "SMS", from_name: fromName || fromPhone, from_phone: fromPhone, to_phone: toPhone,
        body: messageText, draft_reply: smsHelp ? "Thanks for reaching out. What can we help you with?" : "", approved_reply: "", status: "pending",
        send_state: "", send_error: "", send_via: "",
        needs_follow_up: smsHelp || !!(parsed.pickupAddress || parsed.dropoffAddress || parsed.serviceDate),
        lane: "sms_transport", fn: "transport", direction: "inbound",
        ext_source: "muse_phone", ext_id: externalMessageId,
        provider_message_id: externalMessageId, provider_status: "received",
        provider_status_at: receivedAt, media: [],
        created_at: receivedAt, updated_at: new Date().toISOString(),
      })
      if (error && error.code !== "23505") {
        await cfg.supabase.from("crm_message_provider_events").update({ processing_error: "message_insert_failed" }).eq("id", eventId).eq("user_id", cfg.ownerId)
        return NextResponse.json({ ok: false, error: "phone_inbound_message_persist_failed" }, { status: 503 })
      }
    }
    const { error: finishError } = await cfg.supabase.from("crm_message_provider_events")
      .update({ processed_at: new Date().toISOString(), processing_error: "" }).eq("id", eventId).eq("user_id", cfg.ownerId)
    if (finishError) return NextResponse.json({ ok: false, error: "phone_inbound_event_ack_failed" }, { status: 503 })
    return NextResponse.json({ ok: true, duplicate: !!duplicateMessage, messageId: externalMessageId })
  }

  if (body.action === "claim") {
    const limit = typeof body.limit === "number" && Number.isInteger(body.limit) ? body.limit : 5
    const requestId = String(body.requestId || "")
    if (limit < 1 || limit > 20) return NextResponse.json({ ok: false, error: "invalid_claim_limit" }, { status: 400 })
    if (!UUID.test(requestId)) return NextResponse.json({ ok: false, error: "invalid_claim_request_id" }, { status: 400 })
    if (!isMessageSendEnabled()) return NextResponse.json({ ok: false, error: "live_message_send_disabled" }, { status: 503 })

    const { data, error } = await cfg.supabase.rpc("crm_claim_outbox_messages", {
      p_user_id: cfg.ownerId,
      p_device_id: deviceId,
      p_limit: limit,
      p_request_id: requestId,
    })
    if (error) {
      const status = rpcStatus(error.message || "")
      return NextResponse.json({ ok: false, error: status === 409 ? "dispatch_claim_conflict" : status === 400 ? "invalid_claim_request" : "dispatch_claim_failed" }, { status })
    }

    const snapshots = Array.isArray(data) ? data as Array<{
      id: string; to_phone: string; approved_reply: string; dispatch_claim_token: string;
      dispatch_claimed_at: string; dispatch_attempts: number; created_at: string;
    }> : []
    const ids = snapshots.map(row => row.id).filter(Boolean)
    if (!ids.length) return NextResponse.json({
      ok: true, deviceId, messages: [], pollAfterSeconds: 5, blockedByRecipientPolicy: 0,
      deliveryMeaning: "A sent result means Muse/Android accepted the send operation. Only a signed Android SMS_DELIVERED receipt may set provider_status=delivered.",
    })

    const { data: currentRows, error: currentError } = await cfg.supabase.from("crm_messages")
      .select("id,client_id,to_phone,send_state,dispatch_claim_token,dispatch_attempts,dispatch_result_at")
      .eq("user_id", cfg.ownerId).in("id", ids)
    if (currentError) {
      const released = await releaseDispatchClaims(cfg.supabase, cfg.ownerId, snapshots)
      return NextResponse.json({ ok: false, error: released ? "dispatch_claim_state_unavailable" : "dispatch_claim_release_failed" }, { status: 503 })
    }
    const currentById = new Map((currentRows || []).map(row => [row.id, row] as const))
    const validSnapshots = snapshots.filter(snapshot => {
      const current = currentById.get(snapshot.id)
      return current && current.send_state === "sending" && current.dispatch_claim_token === snapshot.dispatch_claim_token
    })

    const messages: Array<Record<string, unknown>> = []
    let blockedByRecipientPolicy = 0
    for (const snapshot of validSnapshots) {
      const current = currentById.get(snapshot.id)!
      let protectedRecipient = false
      try {
        protectedRecipient = await isProtectedCrmRecipient(cfg.supabase, cfg.ownerId, current.client_id, current.to_phone || snapshot.to_phone)
      } catch {
        const released = await releaseDispatchClaims(cfg.supabase, cfg.ownerId, validSnapshots)
        return NextResponse.json({ ok: false, error: released ? "recipient_policy_lookup_failed" : "dispatch_claim_release_failed" }, { status: 503 })
      }
      const testRecipientAllowed = isMessageRecipientAllowedInMode(current.to_phone || snapshot.to_phone)
      if (protectedRecipient || !testRecipientAllowed) {
        blockedByRecipientPolicy++
        const released = await releaseDispatchClaims(cfg.supabase, cfg.ownerId, [snapshot])
        if (!released) return NextResponse.json({ ok: false, error: "dispatch_policy_release_failed" }, { status: 503 })
        continue
      }
      messages.push({
        messageId: snapshot.id,
        idempotencyKey: snapshot.id,
        toPhone: snapshot.to_phone,
        text: snapshot.approved_reply,
        claimToken: snapshot.dispatch_claim_token,
        claimedAt: snapshot.dispatch_claimed_at,
        attempt: snapshot.dispatch_attempts,
        createdAt: snapshot.created_at,
        sendState: current.send_state,
        resultAt: current.dispatch_result_at,
      })
    }

    return NextResponse.json({
      ok: true,
      deviceId,
      messages,
      blockedByRecipientPolicy,
      pollAfterSeconds: 5,
      deliveryMeaning: "A sent result means Muse/Android accepted the send operation. Only a signed Android SMS_DELIVERED receipt may set provider_status=delivered.",
    })
  }

  if (body.action === "result") {
    const messageId = String(body.messageId || "")
    const claimToken = String(body.claimToken || "")
    const outcome = String(body.outcome || "").toLowerCase()
    const providerMessageId = String(body.providerMessageId || "").slice(0, 200) || null
    const errorText = String(body.error || "").slice(0, 500) || null
    if (!UUID.test(messageId) || !UUID.test(claimToken) || !["sent", "failed", "indeterminate"].includes(outcome)) {
      return NextResponse.json({ ok: false, error: "invalid_dispatch_result" }, { status: 400 })
    }
    if (outcome === "sent" && !providerMessageId) {
      return NextResponse.json({ ok: false, error: "dispatch_provider_message_id_missing" }, { status: 400 })
    }
    if (outcome !== "sent" && !errorText) {
      return NextResponse.json({ ok: false, error: outcome === "failed" ? "dispatch_failure_reason_missing" : "dispatch_indeterminate_reason_missing" }, { status: 400 })
    }

    const { data, error } = await cfg.supabase.rpc("crm_record_outbox_dispatch_result", {
      p_user_id: cfg.ownerId,
      p_message_id: messageId,
      p_claim_token: claimToken,
      p_device_id: deviceId,
      p_outcome: outcome,
      p_provider_message_id: providerMessageId,
      p_error: errorText,
    })
    if (error) {
      const status = rpcStatus(error.message || "")
      return NextResponse.json({ ok: false, error: status === 409 ? "dispatch_claim_conflict" : status === 404 ? "dispatch_message_not_found" : "dispatch_result_failed" }, { status })
    }
    return NextResponse.json({ ok: true, result: data })
  }

  if (body.action === "delivery") {
    const messageId = String(body.messageId || "")
    const providerMessageId = String(body.providerMessageId || "").slice(0, 200)
    const deliveryId = String(body.deliveryId || "").slice(0, 200)
    const outcome = String(body.outcome || "").toLowerCase()
    const deliveredAt = parseProviderTimestamp(body.deliveredAt)
    const errorText = String(body.error || "").slice(0, 500) || null
    if (!UUID.test(messageId) || !/^[A-Za-z0-9._:-]{1,200}$/.test(providerMessageId) ||
        !/^[A-Za-z0-9._:-]{1,200}$/.test(deliveryId) || !["delivered", "failed"].includes(outcome)) {
      return NextResponse.json({ ok: false, error: "invalid_phone_delivery_receipt" }, { status: 400 })
    }
    if (outcome === "failed" && !errorText) {
      return NextResponse.json({ ok: false, error: "phone_delivery_failure_reason_missing" }, { status: 400 })
    }

    const eventKey = providerEventKey(["muse_phone", "message.delivery", messageId, deliveryId, outcome])
    const { data: existing, error: eventReadError } = await cfg.supabase.from("crm_message_provider_events")
      .select("id,processed_at").eq("user_id", cfg.ownerId).eq("provider", "muse_phone").eq("event_key", eventKey).maybeSingle()
    if (eventReadError) return NextResponse.json({ ok: false, error: "phone_delivery_event_read_failed" }, { status: 503 })
    if (existing?.processed_at) return NextResponse.json({ ok: true, duplicate: true, providerStatus: outcome })
    let eventId = existing?.id as string | undefined
    if (!eventId) {
      const { data, error } = await cfg.supabase.from("crm_message_provider_events").insert({
        user_id: cfg.ownerId, provider: "muse_phone", event_key: eventKey,
        event_type: "message.delivery", external_message_id: providerMessageId,
        payload: { message_id: messageId, provider_message_id: providerMessageId, delivery_id: deliveryId, outcome, delivered_at: deliveredAt, error: errorText },
      }).select("id").single()
      if (error?.code === "23505") {
        const { data: raced, error: racedError } = await cfg.supabase.from("crm_message_provider_events")
          .select("id,processed_at").eq("user_id", cfg.ownerId).eq("provider", "muse_phone").eq("event_key", eventKey).maybeSingle()
        if (racedError || !raced) return NextResponse.json({ ok: false, error: "phone_delivery_event_retry_required" }, { status: 503 })
        if (raced.processed_at) return NextResponse.json({ ok: true, duplicate: true, providerStatus: outcome })
        eventId = raced.id
      } else if (error || !data) {
        return NextResponse.json({ ok: false, error: "phone_delivery_event_persist_failed" }, { status: 503 })
      } else {
        eventId = data.id
      }
    }
    if (!eventId) return NextResponse.json({ ok: false, error: "phone_delivery_event_id_missing" }, { status: 503 })
    const { data, error } = await cfg.supabase.rpc("crm_record_phone_delivery_receipt", {
      p_user_id: cfg.ownerId,
      p_message_id: messageId,
      p_device_id: deviceId,
      p_provider_message_id: providerMessageId,
      p_outcome: outcome,
      p_delivered_at: outcome === "delivered" ? deliveredAt : null,
      p_error: errorText,
    })
    if (error) {
      await cfg.supabase.from("crm_message_provider_events").update({ processing_error: "phone_delivery_record_failed" })
        .eq("id", eventId).eq("user_id", cfg.ownerId)
      const status = rpcStatus(error.message || "")
      return NextResponse.json({ ok: false, error: status === 409 ? "phone_delivery_conflict" : status === 404 ? "message_not_found" : status === 400 ? "invalid_phone_delivery_receipt" : "phone_delivery_record_failed" }, { status })
    }
    const { error: finishError } = await cfg.supabase.from("crm_message_provider_events")
      .update({ processed_at: new Date().toISOString(), processing_error: "" }).eq("id", eventId).eq("user_id", cfg.ownerId)
    if (finishError) return NextResponse.json({ ok: false, error: "phone_delivery_event_ack_failed" }, { status: 503 })
    return NextResponse.json({ ok: true, result: data, providerStatus: outcome, deliveryConfirmed: outcome === "delivered" })
  }

  return NextResponse.json({ ok: false, error: "unsupported_dispatch_action" }, { status: 400 })
}
