import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { normalizeGatewayPhone, parsePhoneGatewayEvent, verifyPhoneGatewayWebhook, PHONE_GATEWAY_PROVIDER } from "@/lib/crm/phone-gateway-sms"

/**
 * INBOUND ONLY. Signed webhook from the owner's own phone (SMS gateway app).
 * Inert until PHONE_GATEWAY_WEBHOOK_SECRET, the owner id and the line
 * allowlist exist: without them it answers 503 and touches nothing.
 * Inbound text is only quarantined: no client matching, classification,
 * reservation parsing, consent change, reply or push.
 * The provider-event ledger needs migration 20261206180000 (NOT applied).
 */
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function lineNumbers(): string[] {
  return String(process.env.CRM_SMS_EXISTING_NUMBERS || "").split(/[;,\n]+/).map(normalizeGatewayPhone).filter(Boolean)
}

export async function POST(req: Request) {
  const secret = process.env.PHONE_GATEWAY_WEBHOOK_SECRET || ""
  const ownerId = process.env.CRM_WEBHOOK_OWNER_ID || process.env.CRM_OWNER_USER_ID || ""
  const line = lineNumbers()[0] || ""
  const admin = crmSupabaseAdmin()
  if (!secret || !UUID.test(ownerId) || !line || !admin) return NextResponse.json({ ok: false, error: "phone_gateway_webhook_not_configured" }, { status: 503 })
  const rawBody = await req.text()
  if (Buffer.byteLength(rawBody, "utf8") > 200_000) return NextResponse.json({ ok: false, error: "request_too_large" }, { status: 413 })
  if (!verifyPhoneGatewayWebhook(rawBody, req.headers.get("x-signature") || "", req.headers.get("x-timestamp") || "", secret)) {
    return NextResponse.json({ ok: false, error: "invalid_phone_gateway_signature" }, { status: 401 })
  }
  const event = parsePhoneGatewayEvent(rawBody)
  if (!event) return NextResponse.json({ ok: false, error: "invalid_phone_gateway_event" }, { status: 400 })
  if (event.kind === "ignored") return NextResponse.json({ ok: true, ignored: true, event: event.event })
  // Optional exact device pin: when set, only the owner's registered phone is accepted.
  const pinnedDevice = (process.env.PHONE_GATEWAY_DEVICE_ID || "").trim()
  if (pinnedDevice && event.deviceId !== pinnedDevice) return NextResponse.json({ ok: false, error: "phone_gateway_device_not_allowlisted" }, { status: 403 })
  try {
    const { data: prior, error: priorError } = await admin.from("crm_message_provider_events").select("id,processed_at")
      .eq("user_id", ownerId).eq("provider", PHONE_GATEWAY_PROVIDER).eq("event_key", event.eventId).maybeSingle()
    if (priorError) throw new Error("phone_gateway_event_lookup_failed")
    if (prior?.processed_at) return NextResponse.json({ ok: true, duplicate: true })
    let rowId = prior?.id as string | undefined
    if (!rowId) {
      const inserted = await admin.from("crm_message_provider_events").insert({
        user_id: ownerId, provider: PHONE_GATEWAY_PROVIDER, event_key: event.eventId, event_type: event.kind,
        external_message_id: event.messageId, payload: { kind: event.kind, at: event.at, message_id: event.messageId },
      }).select("id").single()
      if (inserted.error || !inserted.data) {
        if (inserted.error?.code !== "23505") throw new Error("phone_gateway_event_persist_failed")
        const { data: raced } = await admin.from("crm_message_provider_events").select("id,processed_at")
          .eq("user_id", ownerId).eq("provider", PHONE_GATEWAY_PROVIDER).eq("event_key", event.eventId).maybeSingle()
        if (!raced) throw new Error("phone_gateway_event_race_lookup_failed")
        if (raced.processed_at) return NextResponse.json({ ok: true, duplicate: true })
        rowId = raced.id
      } else rowId = inserted.data.id
    }
    if (event.kind === "received") {
      const { error } = await admin.from("crm_messages").insert({
        user_id: ownerId, client_id: null, reservation_id: null, channel: "SMS",
        lane: "sms_transport", fn: "", from_name: event.from, from_phone: event.from, to_phone: line,
        body: event.text, draft_reply: "", approved_reply: "", status: "pending", send_state: "", send_error: "",
        send_via: "", direction: "inbound", needs_follow_up: true,
        ext_source: PHONE_GATEWAY_PROVIDER, ext_id: event.messageId, provider_message_id: event.messageId,
        provider_status: "received", provider_status_at: event.at, created_at: event.at, updated_at: new Date().toISOString(),
      })
      if (error && error.code !== "23505") throw new Error("phone_gateway_message_persist_failed")
    } else {
      const update: Record<string, unknown> = { provider_status: event.status, provider_status_at: event.at }
      if (event.status === "delivered") { update.send_state = "sent"; update.delivered_at = event.at }
      else if (event.status === "failed") { update.send_state = "failed"; update.send_error = event.error; update.provider_error_code = "PHONE_SMS_FAILED" }
      else update.send_state = "sent"
      const { data: updated, error } = await admin.from("crm_messages").update(update).eq("user_id", ownerId)
        .eq("ext_source", PHONE_GATEWAY_PROVIDER).eq("provider_message_id", event.messageId).select("id").limit(1)
      if (error) throw new Error("phone_gateway_status_update_failed")
      if (!updated?.length) throw new Error("phone_gateway_status_message_not_found")
    }
    const { error: finishError } = await admin.from("crm_message_provider_events")
      .update({ processed_at: new Date().toISOString(), processing_error: "" }).eq("id", rowId).eq("user_id", ownerId)
    if (finishError) throw new Error("phone_gateway_event_ack_failed")
    return NextResponse.json({ ok: true, event: event.kind })
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "phone_gateway_webhook_processing_failed" }, { status: 503 })
  }
}
