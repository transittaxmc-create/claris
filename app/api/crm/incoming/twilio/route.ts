import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { parseMessageForReservation } from "@/lib/crm/parse-message"
import { normalizeProviderPhone, parseProviderTimestamp, providerEventKey, verifyTwilioFormSignature } from "@/lib/crm/message-providers"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(req: Request) {
  const authToken = process.env.TWILIO_AUTH_TOKEN || ""
  const configuredUrl = process.env.TWILIO_SMS_INBOUND_URL || ""
  const ownerId = process.env.CRM_WEBHOOK_OWNER_ID || process.env.CRM_PHONE_DISPATCH_OWNER_ID || ""
  const expectedTo = normalizeProviderPhone(process.env.TWILIO_SMS_FROM_NUMBER)
  const admin = crmSupabaseAdmin()
  if (!authToken || !configuredUrl || !UUID.test(ownerId) || !admin) {
    return NextResponse.json({ ok: false, error: "twilio_inbound_not_configured" }, { status: 503 })
  }
  const rawBody = await req.text()
  if (Buffer.byteLength(rawBody, "utf8") > 1_000_000) return NextResponse.json({ ok: false, error: "request_too_large" }, { status: 413 })
  const signature = req.headers.get("x-twilio-signature") || ""
  if (!verifyTwilioFormSignature({ authToken, signature, configuredUrl, rawBody })) {
    return NextResponse.json({ ok: false, error: "invalid_twilio_signature" }, { status: 401 })
  }

  const params = new URLSearchParams(rawBody)
  const sid = params.get("MessageSid") || params.get("SmsMessageSid") || ""
  const from = normalizeProviderPhone(params.get("From"))
  const to = normalizeProviderPhone(params.get("To"))
  const body = (params.get("Body") || "").trim().slice(0, 4096)
  if (!/^SM[a-fA-F0-9]{32}$/.test(sid) || !from || !to || (!body && Number(params.get("NumMedia") || 0) === 0)) {
    return NextResponse.json({ ok: false, error: "invalid_twilio_inbound_message" }, { status: 400 })
  }
  if (expectedTo && to !== expectedTo) return NextResponse.json({ ok: false, error: "twilio_number_mismatch" }, { status: 403 })

  const eventKey = providerEventKey(["twilio", "inbound", sid])
  const safeMedia: Record<string, unknown>[] = []
  const count = Math.min(10, Math.max(0, Number(params.get("NumMedia") || 0)))
  for (let i = 0; i < count; i++) {
    safeMedia.push({
      type: "media",
      url: params.get("MediaUrl" + i) || "",
      mime_type: params.get("MediaContentType" + i) || "",
    })
  }
  const { data: existing, error: readError } = await admin.from("crm_message_provider_events")
    .select("id,processed_at").eq("user_id", ownerId).eq("provider", "twilio").eq("event_key", eventKey).maybeSingle()
  if (readError) return NextResponse.json({ ok: false, error: "twilio_event_read_failed" }, { status: 503 })
  if (existing?.processed_at) return NextResponse.json({ ok: true, duplicate: true })
  let eventId = existing?.id as string | undefined
  if (!eventId) {
    const { data: inserted, error } = await admin.from("crm_message_provider_events").insert({
      user_id: ownerId, provider: "twilio", event_key: eventKey, event_type: "message.inbound",
      external_message_id: sid, payload: { from, to, body, media: safeMedia },
    }).select("id").single()
    if (error || !inserted) {
      if (error?.code === "23505") return NextResponse.json({ ok: true, duplicate: true })
      return NextResponse.json({ ok: false, error: "twilio_event_persist_failed" }, { status: 503 })
    }
    eventId = inserted.id
  }

  const { data: client, error: clientError } = await admin.from("crm_clients")
    .select("id").eq("user_id", ownerId).eq("phone", from).limit(1).maybeSingle()
  if (clientError) return NextResponse.json({ ok: false, error: "twilio_contact_lookup_failed" }, { status: 503 })
  const parsed = parseMessageForReservation(body)
  const timestamp = parseProviderTimestamp(params.get("DateCreated")) || new Date().toISOString()
  const keyword = body.trim().toUpperCase()
  const now = new Date().toISOString()
  const smsOptOut = ["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"].includes(keyword)
  const smsOptIn = ["START", "UNSTOP", "YES"].includes(keyword)
  if (smsOptOut || smsOptIn) {
    const { error: preferenceError } = await admin.from("crm_message_contact_preferences").upsert({
      user_id: ownerId,
      phone: from,
      sms_consent_status: smsOptOut ? "opted_out" : "opted_in",
      sms_consent_at: smsOptIn ? now : null,
      sms_opted_out_at: smsOptOut ? now : null,
      sms_consent_source: "twilio_keyword",
      sms_consent_evidence: body.slice(0, 500),
      updated_at: now,
    }, { onConflict: "user_id,phone" })
    if (preferenceError) return NextResponse.json({ ok: false, error: "twilio_consent_update_failed" }, { status: 503 })
  }
  const { error: insertError } = await admin.from("crm_messages").insert({
    user_id: ownerId, client_id: client?.id || null, reservation_id: null,
    channel: "SMS", from_name: params.get("FromCity") || from, from_phone: from, to_phone: to,
    body: body || "[SMS media message]", draft_reply: "", approved_reply: "",
    status: "pending", send_state: "", send_error: "", send_via: "",
    needs_follow_up: !!(parsed.pickupAddress || parsed.dropoffAddress || parsed.serviceDate),
    lane: "sms_transport", fn: "transport", direction: "inbound",
    ext_source: "twilio", ext_id: sid, provider_message_id: sid,
    provider_status: "received", provider_status_at: timestamp,
    media: safeMedia, created_at: timestamp, updated_at: new Date().toISOString(),
  })
  if (insertError && insertError.code !== "23505") {
    await admin.from("crm_message_provider_events").update({ processing_error: "message_insert_failed" }).eq("id", eventId).eq("user_id", ownerId)
    return NextResponse.json({ ok: false, error: "twilio_message_persist_failed" }, { status: 503 })
  }
  const { error: finishError } = await admin.from("crm_message_provider_events")
    .update({ processed_at: new Date().toISOString(), processing_error: "" }).eq("id", eventId).eq("user_id", ownerId)
  if (finishError) return NextResponse.json({ ok: false, error: "twilio_event_ack_failed" }, { status: 503 })
  return NextResponse.json({ ok: true, duplicate: insertError?.code === "23505" })
}
