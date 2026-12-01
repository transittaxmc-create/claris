import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { normalizeProviderPhone, providerEventKey, verifyTwilioFormSignature } from "@/lib/crm/message-providers"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(req: Request) {
  const authToken = process.env.TWILIO_AUTH_TOKEN || ""
  const configuredUrl = (process.env.TWILIO_SMS_STATUS_URL || "").replace(/\/$/, "")
  const callbackMessageId = new URL(req.url).searchParams.get("messageId") || ""
  const ownerId = process.env.CRM_WEBHOOK_OWNER_ID || process.env.CRM_PHONE_DISPATCH_OWNER_ID || ""
  const admin = crmSupabaseAdmin()
  if (!authToken || !configuredUrl || !UUID.test(ownerId) || !admin ||
      (callbackMessageId && !UUID.test(callbackMessageId))) {
    return NextResponse.json({ ok: false, error: "twilio_status_not_configured" }, { status: 503 })
  }
  const rawBody = await req.text()
  if (Buffer.byteLength(rawBody, "utf8") > 128_000) return NextResponse.json({ ok: false, error: "request_too_large" }, { status: 413 })
  const signature = req.headers.get("x-twilio-signature") || ""
  const signedUrl = callbackMessageId ? configuredUrl + "?messageId=" + encodeURIComponent(callbackMessageId) : configuredUrl
  if (!verifyTwilioFormSignature({ authToken, signature, configuredUrl: signedUrl, rawBody })) {
    return NextResponse.json({ ok: false, error: "invalid_twilio_signature" }, { status: 401 })
  }
  const params = new URLSearchParams(rawBody)
  const sid = params.get("MessageSid") || params.get("SmsSid") || ""
  const status = String(params.get("MessageStatus") || params.get("SmsStatus") || "").toLowerCase()
  const errorCode = String(params.get("ErrorCode") || "")
  if (!/^SM[a-fA-F0-9]{32}$/.test(sid) ||
      !["accepted", "queued", "sending", "sent", "delivered", "undelivered", "failed", "read"].includes(status)) {
    return NextResponse.json({ ok: false, error: "invalid_twilio_status_callback" }, { status: 400 })
  }
  const eventKey = providerEventKey(["twilio", sid, status, errorCode, params.get("RawDlrDoneDate") || params.get("ChannelStatusMessage")])
  const { data: existing, error: readError } = await admin.from("crm_message_provider_events")
    .select("id,processed_at").eq("user_id", ownerId).eq("provider", "twilio").eq("event_key", eventKey).maybeSingle()
  if (readError) return NextResponse.json({ ok: false, error: "twilio_event_read_failed" }, { status: 503 })
  if (existing?.processed_at) return NextResponse.json({ ok: true, duplicate: true })
  let eventId = existing?.id as string | undefined
  if (!eventId) {
    const { data, error } = await admin.from("crm_message_provider_events").insert({
      user_id: ownerId, provider: "twilio", event_key: eventKey, event_type: "message.status",
      external_message_id: sid, payload: { status, error_code: errorCode, to: normalizeProviderPhone(params.get("To")), from: normalizeProviderPhone(params.get("From")) },
    }).select("id").single()
    if (error || !data) {
      if (error?.code === "23505") return NextResponse.json({ ok: true, duplicate: true })
      return NextResponse.json({ ok: false, error: "twilio_event_persist_failed" }, { status: 503 })
    }
    eventId = data.id
  }

  const terminalFailure = status === "failed" || status === "undelivered"
  const update: Record<string, unknown> = {
    provider_status: status,
    provider_status_at: new Date().toISOString(),
    provider_error_code: errorCode,
  }
  if (status === "delivered" || status === "read") update.delivered_at = new Date().toISOString()
  if (status === "read") update.read_at = new Date().toISOString()
  if (terminalFailure) {
    update.send_state = "failed"
    update.send_error = (errorCode ? "Twilio error " + errorCode + ": " : "Twilio delivery failed: ") +
      String(params.get("ChannelStatusMessage") || status).slice(0, 420)
  } else if (status === "sent" || status === "delivered" || status === "read") {
    update.send_state = "sent"
  }
  let updateQuery = admin.from("crm_messages").update({ ...update, provider_message_id: sid })
    .eq("user_id", ownerId).eq("ext_source", "twilio")
  updateQuery = callbackMessageId
    ? updateQuery.eq("id", callbackMessageId)
    : updateQuery.eq("provider_message_id", sid)
  const { data: rows, error: updateError } = await updateQuery.select("id").limit(1)
  if (updateError) return NextResponse.json({ ok: false, error: "twilio_status_update_failed" }, { status: 503 })
  if (!rows?.length) {
    await admin.from("crm_message_provider_events").update({ processing_error: "message_row_not_yet_present" }).eq("id", eventId).eq("user_id", ownerId)
    return NextResponse.json({ ok: false, error: "message_row_not_yet_present" }, { status: 503 })
  }
  const { error: finishError } = await admin.from("crm_message_provider_events")
    .update({ processed_at: new Date().toISOString(), processing_error: "" }).eq("id", eventId).eq("user_id", ownerId)
  if (finishError) return NextResponse.json({ ok: false, error: "twilio_event_ack_failed" }, { status: 503 })
  return NextResponse.json({ ok: true, status })
}
