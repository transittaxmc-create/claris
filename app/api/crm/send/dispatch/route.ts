import { createHash, randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { crmSupabaseAdminReady, diagnoseCrmKeys } from "@/lib/crm/supabase-admin"
import { verifyPhoneDispatchSignature } from "@/lib/crm/phone-dispatch-security"
import { normalizeProviderPhone, providerEventKey, uniqueClientIdForPhone } from "@/lib/crm/message-providers"
import { parseMessageForReservation } from "@/lib/crm/parse-message"
import { parseMusePhoneInbound } from "@/lib/crm/phone-incoming"
import { crmPushIsConfigured, sendCrmPushToUser } from "@/lib/crm-push"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type DispatchBody =
  | { action: "claim" }
  | { action: "result"; messageId: string; attemptId: string; outcome: "sent" | "failed"; error?: string }
  | { action: "inbound"; deviceId: string; externalMessageId?: string; messageId?: string; fromPhone?: string; toPhone?: string; text?: string; receivedAt?: string; fromName?: string; media?: unknown[] }



export async function POST(req: Request) {
  const secret = process.env.CRM_PHONE_DISPATCH_SECRET || ""
  if (secret.length < 32) return NextResponse.json({ ok: false, error: "phone_dispatch_not_configured" }, { status: 503 })

  const raw = await req.text()
  if (Buffer.byteLength(raw, "utf8") > 32_000) return NextResponse.json({ ok: false, error: "request_too_large" }, { status: 413 })
  const timestamp = req.headers.get("x-crm-dispatch-timestamp") || ""
  const requestId = req.headers.get("x-crm-dispatch-request-id") || ""
  const signature = req.headers.get("x-crm-dispatch-signature") || ""
  if (!/^[0-9a-f-]{36}$/i.test(requestId) || !verifyPhoneDispatchSignature(raw, timestamp, requestId, signature, secret)) {
    return NextResponse.json({ ok: false, error: "invalid_dispatch_signature" }, { status: 401 })
  }

  let body: DispatchBody | null = null
  try { body = JSON.parse(raw) as DispatchBody } catch {}
  if (!body || typeof body !== "object") return NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400 })

  const db = await crmSupabaseAdminReady()
  if (!db) {
    const keys = await diagnoseCrmKeys()
    console.error("[crm-dispatch] key rejected", JSON.stringify(keys))
    return NextResponse.json({ ok: false, error: "crm_api_key_rejected", keys }, { status: 503 })
  }
  const requestHash = createHash("sha256").update(raw).digest("hex")
  const ledgerMissing = (error: { code?: string; message?: string } | null) => {
    if (!error) return false
    const code = String(error.code || "")
    const message = String(error.message || "").toLowerCase()
    return code === "PGRST205" || code === "42P01" || (message.includes("crm_dispatch_requests") && (message.includes("does not exist") || message.includes("schema cache") || message.includes("could not find")))
  }
  let ledger = true
  const { error: requestInsertError } = await db.from("crm_dispatch_requests").insert({
    request_id: requestId,
    request_hash: requestHash,
    response: null,
  })
  if (requestInsertError) {
    const { data: previous, error: previousError } = await db.from("crm_dispatch_requests")
      .select("request_hash, response")
      .eq("request_id", requestId)
      .maybeSingle()
    if (previousError) {
      const denied = /invalid api key/i.test(String(previousError.message || requestInsertError.message || ""))
      if (denied) return NextResponse.json({ ok: false, error: "crm_api_key_rejected" }, { status: 503 })
      if (!ledgerMissing(requestInsertError) && !ledgerMissing(previousError)) {
        return NextResponse.json({ ok: false, error: "dispatch_idempotency_unavailable" }, { status: 502 })
      }
      ledger = false
    } else {
      if (!previous || previous.request_hash !== requestHash) {
        return NextResponse.json({ ok: false, error: "dispatch_request_id_reused" }, { status: 409 })
      }
      if (previous.response) return NextResponse.json(previous.response)
      return NextResponse.json({ ok: false, error: "dispatch_request_in_progress" }, { status: 409 })
    }
  }

  const respond = async (payload: Record<string, unknown>, status = 200) => {
    if (ledger) {
      const { error } = await db.from("crm_dispatch_requests").update({ response: payload }).eq("request_id", requestId)
      if (error) return NextResponse.json({ ok: false, error: "dispatch_response_persist_failed" }, { status: 502 })
    }
    return NextResponse.json(payload, { status })
  }

  if (body.action === "inbound") {
    const ownerId = process.env.CRM_PHONE_DISPATCH_OWNER_ID || process.env.CRM_OWNER_USER_ID || ""
    const expectedDevice = process.env.CRM_PHONE_DISPATCH_DEVICE_ID || "samsung-s26-ultra"
    const expectedPhone = normalizeProviderPhone(process.env.CRM_PHONE_DISPATCH_PHONE_NUMBER)
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerId)) {
      return respond({ ok: false, error: "phone_dispatch_owner_not_configured" }, 503)
    }
    if (!expectedPhone) return respond({ ok: false, error: "phone_inbound_number_not_configured" }, 503)

    const inbound = parseMusePhoneInbound(body)
    if (!inbound) return respond({ ok: false, error: "invalid_phone_inbound_message" }, 400)
    if (inbound.deviceId !== expectedDevice) return respond({ ok: false, error: "dispatch_device_not_allowed" }, 403)
    if (inbound.toPhone !== expectedPhone) return respond({ ok: false, error: "phone_inbound_recipient_mismatch" }, 403)
    if (inbound.hasMedia) return respond({ ok: false, error: "mms_media_not_yet_supported" }, 422)

    const receivedAt = inbound.receivedAt || new Date().toISOString()
    const eventKey = providerEventKey(["muse_phone", "message.inbound", inbound.messageId])
    const { data: existingEvent, error: eventReadError } = await db.from("crm_message_provider_events")
      .select("id,processed_at")
      .eq("user_id", ownerId).eq("provider", "muse_phone").eq("event_key", eventKey).maybeSingle()
    if (eventReadError) return respond({ ok: false, error: "phone_inbound_event_read_failed" }, 503)
    if (existingEvent?.processed_at) return respond({ ok: true, duplicate: true, providerMessageId: inbound.messageId })

    let eventId: string | null = existingEvent?.id || null
    if (!eventId) {
      const { data: insertedEvent, error: eventInsertError } = await db.from("crm_message_provider_events").insert({
        user_id: ownerId,
        provider: "muse_phone",
        event_key: eventKey,
        event_type: "message.inbound",
        external_message_id: inbound.messageId,
        payload: {
          from_phone: inbound.fromPhone,
          to_phone: inbound.toPhone,
          body: inbound.body,
          received_at: receivedAt,
        },
      }).select("id").single()
      if (eventInsertError?.code === "23505") {
        const { data: racedEvent, error: racedError } = await db.from("crm_message_provider_events")
          .select("id,processed_at")
          .eq("user_id", ownerId).eq("provider", "muse_phone").eq("event_key", eventKey).maybeSingle()
        if (racedError || !racedEvent) return respond({ ok: false, error: "phone_inbound_event_retry_required" }, 503)
        if (racedEvent.processed_at) return respond({ ok: true, duplicate: true, providerMessageId: inbound.messageId })
        eventId = racedEvent.id
      } else if (eventInsertError || !insertedEvent) {
        return respond({ ok: false, error: "phone_inbound_event_persist_failed" }, 503)
      } else {
        eventId = insertedEvent.id
      }
    }
    if (!eventId) return respond({ ok: false, error: "phone_inbound_event_id_missing" }, 503)

    const { data: duplicateMessage, error: duplicateReadError } = await db.from("crm_messages")
      .select("id")
      .eq("user_id", ownerId).eq("ext_source", "muse_phone").eq("ext_id", inbound.messageId).maybeSingle()
    if (duplicateReadError) return respond({ ok: false, error: "phone_inbound_message_lookup_failed" }, 503)

    let crmMessageId = duplicateMessage?.id || null
    let isDuplicate = Boolean(duplicateMessage)
    if (!crmMessageId) {
      const { data: clientRows, error: clientReadError } = await db.from("crm_clients")
        .select("id,phone").eq("user_id", ownerId).not("phone", "is", null).limit(5000)
      if (clientReadError) {
        await db.from("crm_message_provider_events").update({ processing_error: "contact_lookup_failed" }).eq("id", eventId).eq("user_id", ownerId)
        return respond({ ok: false, error: "phone_inbound_contact_lookup_failed" }, 503)
      }
      const clientId = uniqueClientIdForPhone(clientRows || [], inbound.fromPhone)
      const keyword = inbound.body.trim().toUpperCase()
      const smsOptOut = ["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"].includes(keyword)
      const smsOptIn = ["START", "UNSTOP", "YES"].includes(keyword)
      const smsHelp = ["HELP", "INFO"].includes(keyword)
      const now = new Date().toISOString()

      if (smsOptOut || smsOptIn) {
        const { error: consentError } = await db.from("crm_message_contact_preferences").upsert({
          user_id: ownerId,
          phone: inbound.fromPhone,
          sms_consent_status: smsOptOut ? "opted_out" : "opted_in",
          sms_consent_at: smsOptIn ? now : null,
          sms_opted_out_at: smsOptOut ? now : null,
          sms_consent_source: "muse_phone_keyword",
          sms_consent_evidence: inbound.body.slice(0, 500),
          updated_at: now,
        }, { onConflict: "user_id,phone" })
        if (consentError) {
          await db.from("crm_message_provider_events").update({ processing_error: "consent_update_failed" }).eq("id", eventId).eq("user_id", ownerId)
          return respond({ ok: false, error: "phone_inbound_consent_update_failed" }, 503)
        }
      }

      const parsed = parseMessageForReservation(inbound.body, new Date(receivedAt))
      const { data: insertedMessage, error: messageInsertError } = await db.from("crm_messages").insert({
        user_id: ownerId,
        client_id: clientId,
        reservation_id: null,
        channel: "SMS",
        from_name: inbound.fromName || inbound.fromPhone,
        from_phone: inbound.fromPhone,
        to_phone: inbound.toPhone,
        chat_id: inbound.fromPhone,
        chat_name: inbound.fromName || inbound.fromPhone,
        body: inbound.body,
        draft_reply: smsHelp ? "Thanks for reaching out. What can we help you with?" : "",
        approved_reply: "",
        status: "pending",
        send_state: "",
        send_error: "",
        send_via: "",
        needs_follow_up: smsHelp || !!(parsed.pickupAddress || parsed.dropoffAddress || parsed.serviceDate),
        lane: "sms_transport",
        fn: "transport",
        direction: "inbound",
        ext_source: "muse_phone",
        ext_id: inbound.messageId,
        provider_message_id: inbound.messageId,
        provider_status: "received",
        provider_status_at: receivedAt,
        media: [],
        created_at: receivedAt,
        updated_at: now,
      }).select("id").single()

      if (messageInsertError?.code === "23505") {
        const { data: racedMessage, error: racedMessageError } = await db.from("crm_messages")
          .select("id").eq("user_id", ownerId).eq("ext_source", "muse_phone").eq("ext_id", inbound.messageId).maybeSingle()
        if (racedMessageError || !racedMessage) {
          await db.from("crm_message_provider_events").update({ processing_error: "duplicate_reconcile_failed" }).eq("id", eventId).eq("user_id", ownerId)
          return respond({ ok: false, error: "phone_inbound_duplicate_reconcile_failed" }, 503)
        }
        crmMessageId = racedMessage.id
        isDuplicate = true
      } else if (messageInsertError || !insertedMessage) {
        await db.from("crm_message_provider_events").update({ processing_error: "message_insert_failed" }).eq("id", eventId).eq("user_id", ownerId)
        return respond({ ok: false, error: "phone_inbound_message_persist_failed" }, 503)
      } else {
        crmMessageId = insertedMessage.id
      }
    }

    const { error: eventFinishError } = await db.from("crm_message_provider_events")
      .update({ processed_at: new Date().toISOString(), processing_error: "" })
      .eq("id", eventId).eq("user_id", ownerId)
    if (eventFinishError) return respond({ ok: false, error: "phone_inbound_event_ack_failed" }, 503)

    if (!isDuplicate && crmMessageId && crmPushIsConfigured()) {
      try {
        await sendCrmPushToUser(ownerId, {
          title: "New SMS message",
          body: ((inbound.fromName || inbound.fromPhone) + ": " + inbound.body).slice(0, 240),
          url: "/",
          tag: "crm-incoming-sms-" + crmMessageId,
        })
      } catch {}
    }
    return respond({ ok: true, received: true, duplicate: isDuplicate, messageId: crmMessageId, providerMessageId: inbound.messageId })
  }

  if (body.action === "claim") {
    const now = new Date()
    const nowIso = now.toISOString()
    const leaseExpiresAt = new Date(now.getTime() + 2 * 60 * 1000).toISOString()
    const { data: queued, error: queuedError } = await db
      .from("crm_messages")
      .select("id, user_id, to_phone, approved_reply, dispatch_attempt_id, dispatch_attempts")
      .eq("send_state", "queued")
      .eq("channel", "SMS")
      .not("to_phone", "is", null)
      .neq("to_phone", "")
      .not("approved_reply", "is", null)
      .neq("approved_reply", "")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle()
    if (queuedError) return respond({ ok: false, error: "outbox_read_failed" }, 502)

    let candidate = queued
    let expiredLease = false
    if (!candidate) {
      const { data: expired, error: expiredError } = await db
        .from("crm_messages")
        .select("id, user_id, to_phone, approved_reply, dispatch_attempt_id, dispatch_attempts")
        .eq("send_state", "sending")
        .lt("dispatch_lease_expires_at", nowIso)
        .order("dispatch_lease_expires_at", { ascending: true })
        .limit(1)
        .maybeSingle()
      if (expiredError) return respond({ ok: false, error: "outbox_read_failed" }, 502)
      candidate = expired
      expiredLease = !!expired
    }
    if (!candidate) return respond({ ok: true, claimed: false, empty: true })

    const attemptId = randomUUID()
    let update = db.from("crm_messages").update({
      send_state: "sending",
      dispatch_attempt_id: attemptId,
      dispatch_lease_expires_at: leaseExpiresAt,
      dispatch_attempts: Number(candidate.dispatch_attempts || 0) + 1,
      send_error: "",
    }).eq("id", candidate.id).eq("user_id", candidate.user_id)

    if (expiredLease) {
      update = update.eq("send_state", "sending").eq("dispatch_attempt_id", candidate.dispatch_attempt_id).lt("dispatch_lease_expires_at", nowIso)
    } else {
      update = update.eq("send_state", "queued")
    }
    const { data: claimed, error: claimError } = await update
      .select("id, user_id, to_phone, approved_reply, dispatch_attempt_id, dispatch_lease_expires_at")
      .maybeSingle()
    if (claimError) return respond({ ok: false, error: "outbox_claim_failed" }, 502)
    if (!claimed) return respond({ ok: true, claimed: false, raceLost: true })
    return respond({
      ok: true,
      claimed: true,
      message: {
        id: claimed.id,
        ownerId: claimed.user_id,
        to: claimed.to_phone,
        text: claimed.approved_reply,
        attemptId: claimed.dispatch_attempt_id,
        leaseExpiresAt: claimed.dispatch_lease_expires_at,
      },
    })
  }

  if (body.action === "result") {
    if (!body.messageId || !body.attemptId || !["sent", "failed"].includes(body.outcome)) {
      return respond({ ok: false, error: "invalid_dispatch_result" }, 400)
    }
    const now = new Date().toISOString()
    const updateValues = body.outcome === "sent"
      ? { send_state: "sent", send_error: "", send_via: "phone", dispatched_at: now, sent_at: now, status: "sent", dispatch_lease_expires_at: null }
      : { send_state: "failed", send_error: String(body.error || "Phone dispatch failed").slice(0, 500), send_via: "phone", dispatched_at: now, dispatch_lease_expires_at: null }
    const { data: updated, error: updateError } = await db
      .from("crm_messages")
      .update(updateValues)
      .eq("id", body.messageId)
      .eq("dispatch_attempt_id", body.attemptId)
      .eq("send_state", "sending")
      .select("id, send_state, status")
      .maybeSingle()
    if (updateError) return respond({ ok: false, error: "dispatch_result_write_failed" }, 502)
    if (updated) return respond({ ok: true, recorded: true, sendState: updated.send_state, status: updated.status })

    const { data: current, error: readError } = await db
      .from("crm_messages")
      .select("send_state, dispatch_attempt_id")
      .eq("id", body.messageId)
      .maybeSingle()
    if (readError) return respond({ ok: false, error: "dispatch_result_read_failed" }, 502)
    if (current?.dispatch_attempt_id === body.attemptId && current.send_state === body.outcome) {
      return respond({ ok: true, recorded: true, alreadyRecorded: true, sendState: current.send_state })
    }
    return respond({ ok: false, error: "dispatch_attempt_stale" }, 409)
  }

  return respond({ ok: false, error: "unsupported_action" }, 400)
}
