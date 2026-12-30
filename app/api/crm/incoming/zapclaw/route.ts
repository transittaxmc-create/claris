import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { parseMessageForReservation } from "@/lib/crm/parse-message"
import { buildDraftReply } from "@/lib/crm/draft-reply"
import { ensureAutoReservation, newYorkWallDate } from "@/lib/crm/auto-reservation"
import { signedName } from "@/lib/crm/message-conclude"
import { normalizeProviderPhone, parseProviderTimestamp, providerEventKey, uniqueClientIdForPhone } from "@/lib/crm/message-providers"
import { downloadZapClawMediaToPrivateStorage } from "@/lib/crm/message-media"
import {
  classifyZapClawPersonalInbound,
  zapclawAccountForSignature,
  zapclawAccountsFromEnv,
  zapclawChatIdentity,
} from "@/lib/crm/zapclaw-accounts"
import { classifyInbound, type CrmGroupLike } from "@/lib/crm/classify-inbound"
import { isPickupAlert } from "@/lib/crm/pickup-alert"
import { contactRealName, planClientFile } from "@/lib/crm/client-match"
import { DOC_EXTRACT_PROMPT, parseDocClientFields } from "@/lib/crm/document-client"
import { getBuiltInAgentKey } from "@/lib/crm/agent-keys"
import { CRM_MESSAGE_MEDIA_BUCKET } from "@/lib/crm/message-media"
import { crmPushIsConfigured, sendCrmPushToUser } from "@/lib/crm-push"
import { isTombstoned, tombstonesFromVehicle } from "@/lib/crm/message-tombstones"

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


/** §176/§177 general: match por número -> ficha actualizada o
 *  creada sola; enlaza mensajes existentes de ese número sin dueño. */
async function ensureClientFile(admin: NonNullable<ReturnType<typeof crmSupabaseAdmin>>, ownerId: string, phone: string, realName: string, lane: "taxes" | "transport"): Promise<string | null> {
  if (!phone) return null
  const { data: rows } = await admin.from("crm_clients").select("id,phone,name,lane_label").eq("user_id", ownerId).not("phone", "is", null).limit(5000)
  const plan = planClientFile({ clients: rows || [], phone, realName, lane })
  let clientId: string | null = null
  if (plan.action === "create") {
    const { data: created } = await admin.from("crm_clients").insert({
      user_id: ownerId, name: plan.name, phone: plan.phone, status: "Lead", source: "WhatsApp", lane_label: plan.laneLabel, notes: "[Copiloto category: unclassified]",
    }).select("id").single()
    clientId = created?.id || null
  } else if (plan.action === "link") {
    clientId = plan.clientId
    const upd: Record<string, string> = {}
    if (plan.updateName) upd.name = plan.updateName
    if (plan.updateLane) upd.lane_label = plan.updateLane
    if (Object.keys(upd).length) await admin.from("crm_clients").update(upd).eq("id", plan.clientId).eq("user_id", ownerId)
  }
  if (clientId) {
    await admin.from("crm_messages").update({ client_id: clientId }).eq("user_id", ownerId).is("client_id", null)
      .or(`from_phone.eq.${phone},to_phone.eq.${phone}`)
  }
  return clientId
}

export async function POST(req: Request) {
  const ownerId = process.env.CRM_WEBHOOK_OWNER_ID || process.env.CRM_PHONE_DISPATCH_OWNER_ID || process.env.CRM_OWNER_USER_ID || ""
  // §124: two ZapClaw accounts share this one URL — the business account
  // (1400, transport) and Miguel's personal account (8109). Each account
  // has its own signing secret, so the secret that verifies the body
  // names the account; the payload's phone_number_id must match it.
  const accounts = zapclawAccountsFromEnv(process.env)
  const admin = crmSupabaseAdmin()
  if (!accounts.length || !UUID.test(ownerId) || !admin) {
    return NextResponse.json({ ok: false, error: "zapclaw_webhook_not_configured" }, { status: 503 })
  }

  const rawBody = await req.text()
  if (Buffer.byteLength(rawBody, "utf8") > 1_000_000) {
    return NextResponse.json({ ok: false, error: "request_too_large" }, { status: 413 })
  }
  const signature = req.headers.get("x-zapclaw-signature") || ""
  const account = zapclawAccountForSignature(accounts, rawBody, signature)
  if (!account) {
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
  // §166: canonical wamid — ZapClaw history (and any padded live
  // event) carries base64 "=" padding that EXTERNAL_ID rejects;
  // stripping it keeps one identifier for dedupe everywhere.
  const messageId = String(data?.message_id || "").replace(/=+$/, "")
  if (!data || !EXTERNAL_ID.test(messageId)) {
    return NextResponse.json({ ok: false, error: "invalid_zapclaw_event" }, { status: 400 })
  }
  const phoneNumberId = String(event.account?.phone_number_id || "")
  if (!phoneNumberId || phoneNumberId !== account.phoneNumberId) {
    return NextResponse.json({ ok: false, error: "zapclaw_number_mismatch" }, { status: 403 })
  }

  const providerStatus = String(data.status || "").toLowerCase()
  const eventTimestamp = parseProviderTimestamp(data.timestamp) || parseProviderTimestamp(event.timestamp) || new Date().toISOString()
  const key = eventType === "message.status"
    ? providerEventKey(["zapclaw", account.id, messageId, providerStatus, String(data.timestamp || event.timestamp || "")])
    : providerEventKey(["zapclaw", account.id, eventType, messageId])
  const safePayload: Record<string, unknown> = {
    event: eventType, message_id: messageId, timestamp: eventTimestamp,
    account: account.id,
    phone_number_id: phoneNumberId,
    status: eventType === "message.status" ? providerStatus : undefined,
    from: eventType === "message.received" ? data.from : undefined,
    to: eventType === "message.echo" ? data.to : undefined,
    type: data.type,
    text: eventType === "message.received" || eventType === "message.echo"
      ? String(((data.text as Record<string, unknown> | undefined)?.body) || "").slice(0, 4096) : undefined,
  }

  try {
    const saved = await persistEvent(admin, ownerId, "zapclaw", key, eventType, messageId, safePayload)
    if (saved.duplicate) {
      // §177 backfill: mensaje viejo sin ficha (PDF de hoy) igual
      // crea/enlaza su archivo de cliente al replays del poll.
      try {
        const chat0 = zapclawChatIdentity(data)
        const phone0 = normalizeProviderPhone(eventType === "message.received" ? data.from : data.to)
        if (!chat0.isGroup && phone0 && eventType !== "message.status") {
          await ensureClientFile(admin, ownerId, phone0,
            contactRealName(data.contact_saved_name, data.contact_name, chat0.chatName),
            account.kind === "personal" ? "taxes" : "transport")
        }
      } catch {}
      return NextResponse.json({ ok: true, duplicate: true, event: eventType })
    }

    // §191: lo que Miguel borró no resucita por replay del poller.
    try {
      const tombRes = await admin.from("crm_settings").select("vehicle").eq("user_id", ownerId).maybeSingle()
      const tombstones = tombstonesFromVehicle((tombRes.data as { vehicle?: unknown } | null)?.vehicle)
      if (isTombstoned(tombstones, { extId: messageId })) {
        await finishEvent(admin, ownerId, saved.id)
        return NextResponse.json({ ok: true, duplicate: true, deleted: true, event: eventType })
      }
    } catch {}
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

    const messageText = String(((data.text as Record<string, unknown> | undefined)?.body) || "")
    const inbound = eventType === "message.received"
    const fromRaw = inbound ? data.from : event.account?.display_phone_number
    const toRaw = inbound ? event.account?.display_phone_number : data.to
    const fromPhone = normalizeProviderPhone(fromRaw)
    const toPhone = normalizeProviderPhone(toRaw)
    // §124: a group chat files under its own chat id (and the group name),
    // a 1:1 chat under the contact id — as the original route filed them.
    const chat = zapclawChatIdentity(data)
    const chatId = chat.chatId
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
      if (toPhone && messageText) {
        const cutoff = new Date(Date.now() - 2 * 60 * 1000).toISOString()
        const { data: pendingOutbound, error: pendingError } = await admin.from("crm_messages")
          .select("id").eq("user_id", ownerId).in("channel", ["WhatsApp", "WHATSAPP"]).eq("direction", "outbound")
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
    const waHelp = inbound && ["HELP", "INFO"].includes(inboundKeyword)
    if (inbound && contactPhone) {
      const keyword = inboundKeyword
      const waOptOut = ["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"].includes(keyword)
      const waOptIn = ["START", "UNSTOP", "YES"].includes(keyword)
      if (waOptOut || waOptIn) {
        const now = new Date().toISOString()
        const { error: preferenceError } = await admin.from("crm_message_contact_preferences").upsert({
          user_id: ownerId,
          phone: contactPhone,
          whatsapp_consent_status: waOptOut ? "opted_out" : "opted_in",
          whatsapp_consent_at: waOptIn ? now : null,
          whatsapp_opted_out_at: waOptOut ? now : null,
          whatsapp_consent_source: "zapclaw_keyword",
          whatsapp_consent_evidence: keyword,
          updated_at: now,
        }, { onConflict: "user_id,phone" })
        if (preferenceError) throw new Error("zapclaw_consent_update_failed")
      }
    }
    const { data: clientRows, error: contactError } = contactPhone
      ? await admin.from("crm_clients").select("id,phone,name,lane_label,address,special_fare").eq("user_id", ownerId).not("phone", "is", null).limit(5000)
      : { data: [], error: null }
    if (contactError) throw new Error("zapclaw_contact_lookup_failed")
    const matchedClientId = uniqueClientIdForPhone(clientRows || [], contactPhone)
    const { body, media } = textFor(data)
    if (!body && !media.length) throw new Error("zapclaw_message_content_missing")
    // Provider media URLs are temporary. Download, hash-check and save the
    // bytes to the owner's private CRM bucket before acknowledging the event.
    // §124: media is fetched with the API key of the account it arrived on.
    // §161: si la descarga del adjunto falla (carta/PDF), el RECORD
    // no se pierde: se guarda el mensaje con el adjunto marcado
    // storage_status "failed" y su nombre, visible en el hilo. Antes
    // el throw tumbaba el insert entero y el saliente desaparecía.
    const storedMedia = await Promise.all(media.map(async (item) => {
      try {
        return await downloadZapClawMediaToPrivateStorage(admin, ownerId, key, item, account.apiKey || undefined)
      } catch {
        return {
          type: String(item.type || "document"),
          id: String(item.id || ""),
          filename: String(item.filename || "Attachment"),
          mime_type: String(item.mime_type || ""),
          storage_status: "failed",
        }
      }
    }))
    const parsed = parseMessageForReservation(body, newYorkWallDate(new Date(eventTimestamp)))
    // §124 filing: the transport account files exactly as it always has.
    // The personal account (8109) files in its own lane — group chats by
    // Miguel's group labels (WORK GROUPS = a detected job offer), 1:1
    // chats to taxes, carrier/system junk discarded out of every lane —
    // and a group message never links to a 1:1 client file.
    let filing = {
      lane: "wa_business_transport",
      fn: "transport",
      status: inbound ? "pending" : "sent",
      needsFollowUp: inbound && (waHelp || !!(parsed.pickupAddress || parsed.dropoffAddress || parsed.serviceDate)),
      draftReply: "", // §175: nada genérico guardado; la sugerencia se compone del contenido real al abrir (suggest route / draft-reply)
      clientId: matchedClientId,
      outboundName: "Island City Transit",
    }
    if (account.kind === "personal") {
      let groupRows: CrmGroupLike[] = []
      try {
        const { data: gRows, error: groupError } = await admin.from("crm_groups")
          .select("group_key,fn").eq("user_id", ownerId).limit(5000)
        if (!groupError) {
          groupRows = (gRows || []).map((g) => ({
            groupId: String((g as { group_key?: unknown }).group_key || ""),
            fn: String((g as { fn?: unknown }).fn || ""),
          }))
        }
      } catch { groupRows = [] }
      if (inbound) {
        const personal = classifyZapClawPersonalInbound({
          isGroup: chat.isGroup,
          chatId,
          groups: groupRows,
          rawFrom: data.from,
          body,
          clientMatched: !!matchedClientId,
        })
        filing = {
          lane: personal.lane,
          fn: personal.fn,
          status: personal.junk ? "discarded" : "pending",
          needsFollowUp: personal.needsFollowUp,
          draftReply: "",
          clientId: chat.isGroup ? null : matchedClientId,
          outboundName: filing.outboundName,
        }
      } else {
        filing = {
          ...filing,
          lane: "wa_personal",
          fn: classifyInbound({ lane: "wa_personal", isGroup: chat.isGroup, chatId }, groupRows),
          status: "sent",
          needsFollowUp: false,
          draftReply: "",
          clientId: chat.isGroup ? null : matchedClientId,
          outboundName: String(event.account?.display_name || "").slice(0, 120) || "Miguel Cabrera",
        }
      }
    }
    // §176: match general por número — si es de sus contactos la
    // ficha se actualiza y el nombre sale en bandeja; si no existe,
    // el archivo del cliente se crea solo (taxes/transporte según
    // línea). Grupos y junk nunca crean ficha. Sin inventar.
    if (!chat.isGroup && contactPhone && filing.status !== "discarded") {
      const realName = contactRealName(data.contact_saved_name, data.contact_name, chat.chatName, parsed.senderName)
      const plan = planClientFile({ clients: clientRows || [], phone: contactPhone, realName, lane: filing.fn === "taxes" ? "taxes" : "transport" })
      try {
        if (plan.action === "create") {
          const { data: created } = await admin.from("crm_clients").insert({
            user_id: ownerId, name: plan.name, phone: plan.phone, status: "Lead",
            source: "WhatsApp", lane_label: plan.laneLabel, notes: "[Copiloto category: unclassified]",
          }).select("id").single()
          if (created?.id) filing.clientId = created.id
        } else if (plan.action === "link") {
          filing.clientId = plan.clientId
          const upd: Record<string, string> = {}
          if (plan.updateName) upd.name = plan.updateName
          if (plan.updateLane) upd.lane_label = plan.updateLane
          if (Object.keys(upd).length) await admin.from("crm_clients").update(upd).eq("id", plan.clientId).eq("user_id", ownerId)
        }
      } catch { /* la ficha nunca tumba el record del mensaje */ }
    }
    // §177: documento de cliente en bóveda privada -> nombre/
    // dirección/teléfono del documento completan la ficha (solo
    // campos vacíos; social jamás). Best-effort, sin logs de contenido.
    if (filing.clientId && storedMedia.some((x) => x.storage_status === "stored" && /pdf|image\//.test(String(x.mime_type || "")))) {
      try {
        const doc = storedMedia.find((x) => x.storage_status === "stored" && /pdf|image\//.test(String(x.mime_type || "")))!
        const geminiKey = await getBuiltInAgentKey("gemini").catch(() => "")
        const { data: file } = await admin.storage.from(CRM_MESSAGE_MEDIA_BUCKET).download(String(doc.storage_path))
        if (geminiKey && file && file.size > 0 && file.size < 15_000_000) {
          const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
            method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
            signal: AbortSignal.timeout(25000),
            body: JSON.stringify({ contents: [{ role: "user", parts: [
              { text: DOC_EXTRACT_PROMPT },
              { inlineData: { mimeType: String(doc.mime_type), data: Buffer.from(await file.arrayBuffer()).toString("base64") } },
            ] }], generationConfig: { temperature: 0 } }),
          })
          if (res.ok) {
            const data = await res.json()
            const fields = parseDocClientFields(data?.candidates?.[0]?.content?.parts?.map((x: { text?: string }) => x.text || "").join("") || "")
            const { data: cur } = await admin.from("crm_clients").select("name,address,phone,notes").eq("id", filing.clientId).eq("user_id", ownerId).maybeSingle()
            const upd: Record<string, string> = {}
            if (fields.name && !/[a-záéíóúñ]/i.test(String(cur?.name || ""))) upd.name = fields.name
            if (fields.address && !String(cur?.address || "").trim()) upd.address = fields.address
            if (fields.phone && !String(cur?.phone || "").trim()) upd.phone = fields.phone
            // §191 caso Sandra: documento identificado (nombre +
            // dirección/teléfono del PDF, hilo ya casado por número)
            // = cuenta de CLIENTE creada/completada con el documento
            // enlazado a su ficha. Solo sube de TO CLASSIFY; una
            // clasificación que Miguel ya puso no se pisa. Sin datos
            // legibles no se inventa nada.
            const identified = !!fields.name && !!(fields.address || fields.phone)
            const curNotes = String(cur?.notes || "")
            if (identified && /\[Copiloto category: unclassified\]\s*$/.test(curNotes)) {
              upd.notes = curNotes.replace(/\[Copiloto category: unclassified\]\s*$/, "[Copiloto category: client]")
            }
            if (Object.keys(upd).length) await admin.from("crm_clients").update(upd).eq("id", filing.clientId).eq("user_id", ownerId)
          }
        }
      } catch { /* la ficha nunca tumba el record */ }
    }
    // §287 AUTOMATICO DE RAIZ (WhatsApp): misma funcion que SMS —
    // reservacion visible + sugerencia guardada, en el servidor,
    // sin Amani y sin Copiloto abierto. Grupos/junk no crean nada.
    let autoReservationId: string | null = null
    let autoReservationAction = "none"
    if (inbound && !chat.isGroup && filing.status === "pending") {
      const clientRow = (clientRows || []).find((c: { id: string }) => c.id === filing.clientId) as
        | { name?: string; address?: string; special_fare?: string }
        | undefined
      const ensured = await ensureAutoReservation(admin, {
        userId: ownerId, body, fn: filing.fn, direction: "inbound",
        phone: contactPhone, clientId: filing.clientId,
        clientName: clientRow?.name || "",
        clientAddress: clientRow?.address || "",
        clientSpecialFare: clientRow?.special_fare || null,
        fromName: String(data.contact_saved_name || data.contact_name || ""),
        existing: [], eventAt: new Date(eventTimestamp), parsed,
      })
      autoReservationId = ensured.reservationId
      autoReservationAction = ensured.action
      try {
        filing.draftReply = buildDraftReply({
          body,
          fromName: signedName(body) || String(data.contact_saved_name || data.contact_name || ""),
          parsed, now: newYorkWallDate(new Date(eventTimestamp)),
          client: filing.clientId ? { name: clientRow?.name || "", phone: contactPhone } : null,
          lane: filing.lane, fn: filing.fn,
          mediaTypes: storedMedia.map((x) => String((x as { type?: unknown }).type || "")).filter(Boolean),
        })
      } catch { filing.draftReply = "" }
      if (autoReservationId) filing.needsFollowUp = true
    }
    const { data: insertedMsg, error: insertError } = await admin.from("crm_messages").insert({
      user_id: ownerId,
      client_id: filing.clientId,
      reservation_id: autoReservationId,
      channel: "WhatsApp",
      from_name: inbound ? String(data.contact_name || fromPhone || chatId || "WhatsApp contact").slice(0, 120) : filing.outboundName,
      from_phone: fromPhone,
      to_phone: toPhone,
      body,
      draft_reply: filing.draftReply,
      approved_reply: "",
      status: filing.status,
      send_state: inbound ? "" : "sent",
      send_error: "",
      send_via: inbound ? "" : "whatsapp_business_app",
      sent_at: inbound ? null : eventTimestamp,
      approved_at: null,
      needs_follow_up: filing.needsFollowUp,
      lane: filing.lane,
      fn: filing.fn,
      direction: inbound ? "inbound" : "outbound",
      ext_source: "zapclaw",
      ext_id: messageId,
      provider_message_id: messageId,
      provider_status: inbound ? "received" : "sent",
      provider_status_at: eventTimestamp,
      media: storedMedia,
      chat_id: chatId,
      // §161: nombre guardado del contacto (address_book) cuando
      // ZapClaw lo manda; en el saliente nombra al cliente receptor.
      chat_name: String(data.contact_saved_name || "").slice(0, 160) || chat.chatName,
      created_at: eventTimestamp,
      updated_at: new Date().toISOString(),
    }).select("id").single()
    if (insertError && insertError.code !== "23505") throw new Error("zapclaw_message_persist_failed")
    await finishEvent(admin, ownerId, saved.id)
    // §161: aviso al momento cuando entra un WhatsApp de cliente —
    // el servidor empuja solo, sin depender de Amani. El saliente
    // propio y el junk descartado no avisan; un fallo de push nunca
    // tumba el record ya guardado.
    let alert: "sent" | "failed" | "not_configured" | "none" = "none"
    if (inbound && !insertError && filing.status === "pending") {
      if (!crmPushIsConfigured()) alert = "not_configured"
      else {
        try {
          const who = String(data.contact_saved_name || data.contact_name || fromPhone || "WhatsApp")
          const push = await sendCrmPushToUser(ownerId, {
            title: isPickupAlert({ body, lane: filing.lane, fn: filing.fn, direction: "inbound" }) ? "🚨 POSSIBLE RESERVATION — open Copiloto now" : filing.fn === "taxes" ? "New WhatsApp message · Taxes" : "New WhatsApp message",
            body: (who + ": " + body).slice(0, 1000),
            url: "/?message=" + encodeURIComponent(String(insertedMsg?.id || "")),
            tag: "crm-zapclaw-" + messageId,
          })
          alert = push.sent > 0 ? "sent" : "failed"
        } catch { alert = "failed" }
      }
    }
    return NextResponse.json({ ok: true, duplicate: insertError?.code === "23505", direction: inbound ? "inbound" : "outbound", account: account.id, lane: filing.lane, fn: filing.fn, alert, reservationId: autoReservationId, reservationAction: autoReservationAction, filedAt: eventTimestamp })
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "zapclaw_webhook_processing_failed" }, { status: 503 })
  }
}
