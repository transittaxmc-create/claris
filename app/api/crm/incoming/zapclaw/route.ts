import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { parseMessageForReservation } from "@/lib/crm/parse-message"
import { normalizeProviderPhone, parseProviderTimestamp, providerEventKey, uniqueClientIdForPhone, verifyZapClawSignature } from "@/lib/crm/message-providers"
import { downloadZapClawMediaToPrivateStorage } from "@/lib/crm/message-media"
import { parseZapClawSenderMappings, parseZapClawTransportChatMappings, resolveZapClawMessageRouting } from "@/lib/crm/zapclaw-routing"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const EXTERNAL_ID = /^[A-Za-z0-9._:-]{1,200}$/
type ZapEvent = {
  event?: string
  timestamp?: string
  sequence?: number
  data?: Record<string, unknown>
  account?: { phone_number_id?: string; display_phone_number?: string; display_name?: string }
  held?: { since?: string; seconds?: number; reason?: string }
}

function textFor(data: Record<string, unknown>): { body: string; media: Record<string, unknown>[] } {
  const type = String(data.type || "text").toLowerCase()
  const mediaBlock = data.media && typeof data.media === "object" ? data.media as Record<string, unknown> : {}
  const content = data[type] && typeof data[type] === "object" ? data[type] as Record<string, unknown> : mediaBlock
  if (type === "text") return { body: String((content.body ?? data.body) || "").slice(0, 4096), media: [] }

  if (type === "location") {
    const location = data.location && typeof data.location === "object" ? data.location as Record<string, unknown> : content
    const name = String(location.name || "").slice(0, 160)
    const address = String(location.address || "").slice(0, 300)
    const latitude = Number(location.latitude)
    const longitude = Number(location.longitude)
    const coordinates = Number.isFinite(latitude) && Number.isFinite(longitude) ? " (" + latitude + ", " + longitude + ")" : ""
    return { body: ("[WhatsApp location] " + [name, address].filter(Boolean).join(" · ") + coordinates).slice(0, 4096), media: [] }
  }

  if (type === "contacts") {
    const contacts = Array.isArray(data.contacts) ? data.contacts : Array.isArray(content.contacts) ? content.contacts : []
    const summaries = contacts.slice(0, 5).map((entry) => {
      const contact = entry && typeof entry === "object" ? entry as Record<string, unknown> : {}
      const nameObj = contact.name && typeof contact.name === "object" ? contact.name as Record<string, unknown> : {}
      const name = String(nameObj.formatted_name || nameObj.first_name || "Contact").slice(0, 120)
      const phones = Array.isArray(contact.phones) ? contact.phones.slice(0, 5).map((phone) => {
        const item = phone && typeof phone === "object" ? phone as Record<string, unknown> : {}
        return String(item.phone || item.wa_id || "").slice(0, 40)
      }).filter(Boolean) : []
      return name + (phones.length ? " — " + phones.join(", ") : "")
    })
    return { body: ("[WhatsApp contact] " + summaries.join("; ")).slice(0, 4096), media: [] }
  }

  if (type === "interactive") {
    const interactive = data.interactive && typeof data.interactive === "object" ? data.interactive as Record<string, unknown> : content
    const button = interactive.button_reply && typeof interactive.button_reply === "object" ? interactive.button_reply as Record<string, unknown> : {}
    const list = interactive.list_reply && typeof interactive.list_reply === "object" ? interactive.list_reply as Record<string, unknown> : {}
    return { body: ("[WhatsApp reply] " + String(button.title || list.title || button.id || list.id || "Interactive response")).slice(0, 4096), media: [] }
  }

  if (type === "button" || type === "reaction") {
    const item = data[type] && typeof data[type] === "object" ? data[type] as Record<string, unknown> : content
    const value = String(item.text || item.title || item.emoji || item.payload || "")
    return { body: ("[WhatsApp " + type + "] " + value).slice(0, 4096), media: [] }
  }

  const mediaTypes = new Set(["image", "video", "audio", "document", "sticker"])
  if (!mediaTypes.has(type)) return { body: ("[WhatsApp " + type + " message]").slice(0, 4096), media: [] }
  const caption = String(content.caption || data.caption || "").slice(0, 1024)
  const body = caption || "[WhatsApp " + type + " message]"
  return {
    body,
    media: [{
      type,
      id: String(data.media_id || content.id || mediaBlock.id || ""),
      mime_type: String(data.mime_type || content.mime_type || mediaBlock.mime_type || ""),
      sha256: String(content.sha256 || mediaBlock.sha256 || data.sha256 || ""),
      filename: String(data.file_name || content.filename || mediaBlock.filename || ""),
    }],
  }
}

async function persistEvent(admin: ReturnType<typeof crmSupabaseAdmin> & {}, userId: string, provider: string, eventKey: string, eventType: string, externalId: string, payload: Record<string, unknown>) {
  const { data: existing, error: readError } = await admin.from("crm_message_provider_events")
    .select("id,processed_at").eq("user_id", userId).eq("provider", provider).eq("event_key", eventKey).maybeSingle()
  if (readError) throw new Error("provider_event_read_failed")
  if (existing?.processed_at) return { id: existing.id, duplicate: true }
  if (existing) return { id: existing.id, duplicate: false }
  const { data, error } = await admin.from("crm_message_provider_events").insert({
    user_id: userId, provider, event_key: eventKey, event_type: eventType,
    external_message_id: externalId, payload,
  }).select("id").single()
  if (error || !data) {
    if (error?.code === "23505") {
      const { data: raced, error: racedError } = await admin.from("crm_message_provider_events")
        .select("id,processed_at").eq("user_id", userId).eq("provider", provider).eq("event_key", eventKey).maybeSingle()
      if (!racedError && raced) return { id: raced.id, duplicate: !!raced.processed_at }
    }
    throw new Error("provider_event_persist_failed")
  }
  return { id: data.id, duplicate: false }
}

async function finishEvent(admin: NonNullable<ReturnType<typeof crmSupabaseAdmin>>, userId: string, id: string) {
  const { error } = await admin.from("crm_message_provider_events")
    .update({ processed_at: new Date().toISOString(), processing_error: "" })
    .eq("id", id).eq("user_id", userId)
  if (error) throw new Error("provider_event_ack_failed")
}

export async function POST(req: Request) {
  const secret = process.env.ZAPCLAW_WEBHOOK_SIGNING_SECRET || ""
  const ownerId = process.env.CRM_WEBHOOK_OWNER_ID || process.env.CRM_PHONE_DISPATCH_OWNER_ID || process.env.CRM_OWNER_USER_ID || ""
  const senderMappings = parseZapClawSenderMappings(process.env.ZAPCLAW_PHONE_NUMBER_LANES, process.env.ZAPCLAW_PHONE_NUMBER_ID)
  const chatMappings = parseZapClawTransportChatMappings(process.env.ZAPCLAW_TRANSPORT_CHAT_SOURCES)
  const admin = crmSupabaseAdmin()
  if (!secret || !UUID.test(ownerId) || !senderMappings.length || !admin) {
    return NextResponse.json({ ok: false, error: "zapclaw_webhook_not_configured" }, { status: 503 })
  }

  const rawBody = await req.text()
  if (Buffer.byteLength(rawBody, "utf8") > 1_000_000) {
    return NextResponse.json({ ok: false, error: "request_too_large" }, { status: 413 })
  }
  const signature = req.headers.get("x-zapclaw-signature") || ""
  if (!verifyZapClawSignature(rawBody, signature, secret)) {
    return NextResponse.json({ ok: false, error: "invalid_zapclaw_signature" }, { status: 401 })
  }

  let event: ZapEvent
  try { event = JSON.parse(rawBody) as ZapEvent } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 })
  }
  const eventType = String(event.event || "")
  if (!["message.received", "message.echo", "message.status"].includes(eventType)) {
    // ZapClaw can also forward account-level events. They are acknowledged,
    // not misclassified as passenger messages.
    return NextResponse.json({ ok: true, ignored: true, event: eventType })
  }
  const data = event.data
  const messageId = String(data?.message_id || "")
  if (!data || !EXTERNAL_ID.test(messageId)) {
    return NextResponse.json({ ok: false, error: "invalid_zapclaw_event" }, { status: 400 })
  }
  const phoneNumberId = String(event.account?.phone_number_id || "")
  const chatId = String(data.chat_id || data.user_id || "")
  const routing = resolveZapClawMessageRouting(phoneNumberId, chatId, senderMappings, chatMappings)

  const providerStatus = String(data.status || "").toLowerCase()
  const eventTimestamp = parseProviderTimestamp(data.timestamp) || parseProviderTimestamp(event.timestamp) || new Date().toISOString()
  const deliveryId = String(req.headers.get("x-zapclaw-delivery") || "").trim()
  const redeliveryOf = String(req.headers.get("x-zapclaw-redelivery") || "").trim()
  const key = deliveryId && EXTERNAL_ID.test(deliveryId)
    ? providerEventKey(["zapclaw_delivery", deliveryId])
    : eventType === "message.status"
      ? providerEventKey(["zapclaw", messageId, providerStatus, String(data.timestamp || event.timestamp || "")])
      : providerEventKey(["zapclaw", eventType, messageId])
  const safePayload: Record<string, unknown> = {
    event: eventType, message_id: messageId, timestamp: eventTimestamp,
    delivery_id: deliveryId || undefined, redelivery_of: redeliveryOf || undefined,
    phone_number_id: phoneNumberId,
    routing_status: routing.status,
    routing_reason: routing.reason || undefined,
    resolved_business: routing.business,
    resolved_lane: routing.lane,
    resolved_fn: routing.fn,
    chat_id: chatId || undefined,
    status: eventType === "message.status" ? providerStatus : undefined,
    from: eventType === "message.received" ? data.from : undefined,
    to: eventType === "message.echo" ? data.to : undefined,
    type: data.type,
    text: eventType === "message.received" || eventType === "message.echo"
      ? String(((data.text as Record<string, unknown> | undefined)?.body) || "").slice(0, 4096) : undefined,
  }

  try {
    const saved = await persistEvent(admin, ownerId, "zapclaw", key, eventType, messageId, safePayload)
    if (saved.duplicate) return NextResponse.json({ ok: true, duplicate: true, event: eventType })

    if (eventType === "message.status") {
      if (!["sent", "delivered", "read", "played", "failed"].includes(providerStatus)) {
        await finishEvent(admin, ownerId, saved.id)
        return NextResponse.json({ ok: true, ignoredStatus: providerStatus })
      }
      const update: Record<string, unknown> = {
        provider_status: providerStatus,
        provider_status_at: eventTimestamp,
        provider_error_code: providerStatus === "failed"
          ? String(((data.errors as Array<Record<string, unknown>> | undefined)?.[0]?.code) || "WHATSAPP_DELIVERY_FAILED")
          : "",
      }
      if (["delivered", "read", "played"].includes(providerStatus)) update.delivered_at = eventTimestamp
      if (["read", "played"].includes(providerStatus)) update.read_at = eventTimestamp
      if (providerStatus === "failed") {
        update.send_state = "failed"
        update.send_error = String(((data.errors as Array<Record<string, unknown>> | undefined)?.[0]?.message) || "WhatsApp delivery failed").slice(0, 500)
      } else if (providerStatus === "sent") {
        update.send_state = "sent"
      }
      const { data: updated, error } = await admin.from("crm_messages").update(update)
        .eq("user_id", ownerId).eq("ext_source", "zapclaw")
        .or("ext_id.eq." + messageId + ",provider_message_id.eq." + messageId + ",provider_reference_id.eq." + messageId)
        .select("id").limit(1)
      if (error) throw new Error("zapclaw_status_update_failed")
      if (!updated?.length) {
        await admin.from("crm_message_provider_events").update({ processing_error: "message_row_not_yet_present" })
          .eq("id", saved.id).eq("user_id", ownerId)
        // Retry gives the send path time to persist the outbound message ID.
        return NextResponse.json({ ok: false, error: "message_row_not_yet_present" }, { status: 503 })
      }
      await finishEvent(admin, ownerId, saved.id)
      return NextResponse.json({ ok: true, updated: true, status: providerStatus })
    }

    if (eventType === "message.received") {
      // Owner-review quarantine: do not match clients, parse reservations, download media,
      // create drafts, or trigger outbound actions from inbound WhatsApp content.
      const fromPhone = normalizeProviderPhone(data.from)
      const toPhone = normalizeProviderPhone(event.account?.display_phone_number)
      const quarantined = textFor(data)
      if (!quarantined.body && !quarantined.media.length) throw new Error("zapclaw_message_content_missing")
      const keyword = quarantined.body.trim().toUpperCase()
      // Honor STOP immediately as a suppression-only action; never auto-reply.
      if (fromPhone && ["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"].includes(keyword)) {
        const now = new Date().toISOString()
        const { error } = await admin.from("crm_message_contact_preferences").upsert({
          user_id: ownerId, phone: fromPhone, whatsapp_consent_status: "opted_out",
          whatsapp_opted_out_at: now, whatsapp_consent_source: "zapclaw_keyword",
          whatsapp_consent_evidence: keyword, updated_at: now,
        }, { onConflict: "user_id,phone" })
        if (error) throw new Error("zapclaw_opt_out_persist_failed")
      }
      const { error: insertError } = await admin.from("crm_messages").insert({
        user_id: ownerId, client_id: null, reservation_id: null, channel: "WhatsApp",
        from_name: String(data.contact_name || fromPhone || chatId || "WhatsApp contact").slice(0, 120),
        from_phone: fromPhone || null, to_phone: toPhone || null,
        body: quarantined.body || "[WhatsApp media message]",
        draft_reply: "", approved_reply: "", status: "pending", send_state: "",
        send_error: "", send_via: "", sent_at: null, approved_at: null,
        needs_follow_up: true, lane: routing.lane, fn: routing.fn,
        direction: "inbound", ext_source: "zapclaw", ext_id: messageId,
        provider_message_id: messageId, provider_status: "received",
        provider_status_at: eventTimestamp,
        media: quarantined.media.map((item) => ({ ...item, storage_status: "quarantined_not_downloaded" })),
        chat_id: chatId, chat_name: String(data.contact_name || ""),
        created_at: eventTimestamp, updated_at: new Date().toISOString(),
      })
      if (insertError && insertError.code !== "23505") throw new Error("zapclaw_quarantine_persist_failed")
      await finishEvent(admin, ownerId, saved.id)
      return NextResponse.json({ ok: true, quarantined: true, duplicate: insertError?.code === "23505" })
    }

    const messageText = String(((data.text as Record<string, unknown> | undefined)?.body) || "")
    const inbound = eventType === "message.received"
    const fromRaw = inbound ? data.from : event.account?.display_phone_number
    const toRaw = inbound ? event.account?.display_phone_number : data.to
    const fromPhone = normalizeProviderPhone(fromRaw)
    const toPhone = normalizeProviderPhone(toRaw)
    if (!inbound && eventType === "message.echo") {
      const { data: existingOutbound, error: existingOutboundError } = await admin.from("crm_messages")
        .select("id").eq("user_id", ownerId).in("channel", ["WhatsApp", "WHATSAPP"]).eq("direction", "outbound")
        .or("ext_id.eq." + messageId + ",provider_message_id.eq." + messageId + ",provider_reference_id.eq." + messageId)
        .limit(1).maybeSingle()
      if (existingOutboundError) throw new Error("zapclaw_echo_match_failed")
      if (existingOutbound) {
        await finishEvent(admin, ownerId, saved.id)
        return NextResponse.json({ ok: true, duplicate: true, linkedExisting: true })
      }
      if (toPhone && messageText && routing.status === "mapped") {
        const cutoff = new Date(Date.now() - 2 * 60 * 1000).toISOString()
        const { data: pendingOutbound, error: pendingError } = await admin.from("crm_messages")
          .select("id").eq("user_id", ownerId).in("channel", ["WhatsApp", "WHATSAPP"]).eq("direction", "outbound")
          .eq("lane", routing.lane).eq("fn", routing.fn)
          .eq("to_phone", toPhone).eq("approved_reply", messageText).eq("send_via", "zapclaw_whatsapp")
          .in("send_state", ["sending", "indeterminate", "sent"]).is("provider_message_id", null)
          .gte("created_at", cutoff).limit(2)
        if (pendingError) throw new Error("zapclaw_echo_pending_match_failed")
        if ((pendingOutbound?.length || 0) > 1) {
          await admin.from("crm_message_provider_events").update({ processing_error: "zapclaw_echo_match_ambiguous" })
            .eq("id", saved.id).eq("user_id", ownerId)
          return NextResponse.json({ ok: false, error: "zapclaw_echo_match_ambiguous" }, { status: 409 })
        }
        if (pendingOutbound?.length === 1) {
          const { error: linkError } = await admin.from("crm_messages").update({
            ext_source: "zapclaw", ext_id: messageId, provider_message_id: messageId,
            updated_at: new Date().toISOString(),
          }).eq("id", pendingOutbound[0].id).eq("user_id", ownerId).is("provider_message_id", null)
          if (linkError) throw new Error("zapclaw_echo_link_failed")
          await finishEvent(admin, ownerId, saved.id)
          return NextResponse.json({ ok: true, linkedExisting: true, matchedPendingSend: true })
        }
      }
    }

    const contactPhone = inbound ? fromPhone : toPhone
    const inboundKeyword = inbound ? String(((data.text as Record<string, unknown> | undefined)?.body) || "").trim().toUpperCase() : ""
    if (inbound && contactPhone) {
      const waOptOut = ["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"].includes(inboundKeyword)
      if (waOptOut) {
        const now = new Date().toISOString()
        const { error: preferenceError } = await admin.from("crm_message_contact_preferences").upsert({
          user_id: ownerId,
          phone: contactPhone,
          whatsapp_consent_status: "opted_out",
          whatsapp_consent_at: null,
          whatsapp_opted_out_at: now,
          whatsapp_consent_source: "zapclaw_keyword",
          whatsapp_consent_evidence: inboundKeyword,
          updated_at: now,
        }, { onConflict: "user_id,phone" })
        if (preferenceError) throw new Error("zapclaw_consent_update_failed")
      }
    }

    // Inbound WhatsApp is quarantined: no client matching, booking parsing,
    // media downloads, draft replies, opt-in changes, or push/agent side effects.
    if (inbound) {
      const { body, media } = textFor(data)
      if (!body && !media.length) throw new Error("zapclaw_message_content_missing")
      const { error: insertError } = await admin.from("crm_messages").insert({
        user_id: ownerId,
        client_id: null,
        reservation_id: null,
        channel: "WhatsApp",
        from_name: String(data.contact_name || fromPhone || chatId || "WhatsApp contact").slice(0, 120),
        from_phone: fromPhone,
        to_phone: toPhone,
        body,
        draft_reply: "",
        approved_reply: "",
        status: "pending",
        send_state: "",
        send_error: "",
        send_via: "",
        needs_follow_up: false,
        lane: routing.lane,
        fn: routing.fn,
        direction: "inbound",
        ext_source: "zapclaw",
        ext_id: messageId,
        provider_message_id: messageId,
        provider_status: "received",
        provider_status_at: eventTimestamp,
        media: media.map((item) => ({ ...item, storage_status: "quarantine_not_downloaded" })),
        chat_id: chatId,
        chat_name: String(data.contact_name || ""),
        created_at: eventTimestamp,
        updated_at: new Date().toISOString(),
      })
      if (insertError && insertError.code !== "23505") throw new Error("zapclaw_message_persist_failed")
      await finishEvent(admin, ownerId, saved.id)
      return NextResponse.json({ ok: true, quarantined: true, duplicate: insertError?.code === "23505" })
    }

    const { data: clientRows, error: contactError } = routing.transportCustomerInbox && contactPhone
      ? await admin.from("crm_clients").select("id,phone").eq("user_id", ownerId).not("phone", "is", null).limit(5000)
      : { data: [], error: null }
    if (contactError) throw new Error("zapclaw_contact_lookup_failed")
    const clientId = routing.transportCustomerInbox ? uniqueClientIdForPhone(clientRows || [], contactPhone) : null
    const { body, media } = textFor(data)
    if (!body && !media.length) throw new Error("zapclaw_message_content_missing")
    // Only Transport-owned conversations are copied into the Transport
    // private media bucket. Tax and unknown-source attachments remain
    // metadata-only until their own storage/review path is approved.
    const storedMedia = routing.storeMediaInTransport
      ? await Promise.all(media.map((item) => downloadZapClawMediaToPrivateStorage(admin, ownerId, key, item)))
      : media.map((item) => ({ ...item, storage_status: routing.business === "taxes" ? "tax_private_storage_pending" : "quarantine_not_downloaded" }))
    const parsed = routing.parseReservation ? parseMessageForReservation(body) : null
    const { error: insertError } = await admin.from("crm_messages").insert({
      user_id: ownerId,
      client_id: clientId,
      reservation_id: null,
      channel: "WhatsApp",
      from_name: inbound ? String(data.contact_name || fromPhone || chatId || "WhatsApp contact").slice(0, 120) : String(event.account?.display_name || "WhatsApp Business").slice(0, 120),
      from_phone: fromPhone,
      to_phone: toPhone,
      body,
      draft_reply: inbound && waHelp ? "Thanks for reaching out. What can we help you with?" : "",
      approved_reply: "",
      status: inbound ? "pending" : "sent",
      send_state: inbound ? "" : "sent",
      send_error: "",
      send_via: inbound ? "" : "whatsapp_business_app",
      sent_at: inbound ? null : eventTimestamp,
      approved_at: null,
      needs_follow_up: inbound && (
        routing.status === "needs_review" || routing.fn === "taxes" || routing.fn === "work_groups" ||
        (routing.transportCustomerInbox && (waHelp || !!(parsed?.pickupAddress || parsed?.dropoffAddress || parsed?.serviceDate)))
      ),
      lane: routing.lane,
      fn: routing.fn,
      direction: inbound ? "inbound" : "outbound",
      ext_source: "zapclaw",
      ext_id: messageId,
      provider_message_id: messageId,
      provider_status: inbound ? "received" : "sent",
      provider_status_at: eventTimestamp,
      media: storedMedia,
      chat_id: chatId,
      chat_name: String(data.contact_name || ""),
      created_at: eventTimestamp,
      updated_at: new Date().toISOString(),
    })
    if (insertError && insertError.code !== "23505") throw new Error("zapclaw_message_persist_failed")
    await finishEvent(admin, ownerId, saved.id)
    return NextResponse.json({ ok: true, duplicate: insertError?.code === "23505", direction: inbound ? "inbound" : "outbound" })
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "zapclaw_webhook_processing_failed" }, { status: 503 })
  }
}
