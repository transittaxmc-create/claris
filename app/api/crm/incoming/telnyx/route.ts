import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { uniqueClientIdForPhone } from "@/lib/crm/message-providers"
import { normalizeTelnyxPhone, telnyxEventKey, telnyxStatus, verifyTelnyxWebhook } from "@/lib/crm/telnyx-sms"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
type TelnyxEvent = { data?: { id?: string; event_type?: string; occurred_at?: string; payload?: {
  id?: string; direction?: string; from?: { phone_number?: string } | string
  to?: Array<{ phone_number?: string; status?: string }>; text?: string; type?: string
  errors?: Array<{ code?: string; title?: string; detail?: string }>
} } }
function phoneFrom(value: unknown): string {
  if (typeof value === "string") return normalizeTelnyxPhone(value)
  if (value && typeof value === "object") return normalizeTelnyxPhone((value as { phone_number?: unknown }).phone_number)
  return ""
}
function configuredNumbers(): string[] {
  return String(process.env.CRM_SMS_EXISTING_NUMBERS || "").split(/[;,\n]+/).map(normalizeTelnyxPhone).filter(Boolean)
}
export async function POST(req: Request) {
  const publicKey = process.env.TELNYX_PUBLIC_KEY || ""
  const ownerId = process.env.CRM_WEBHOOK_OWNER_ID || process.env.CRM_OWNER_USER_ID || ""
  const admin = crmSupabaseAdmin()
  if (!publicKey || !UUID.test(ownerId) || !admin) return NextResponse.json({ ok: false, error: "telnyx_sms_webhook_not_configured" }, { status: 503 })
  const rawBody = await req.text()
  if (Buffer.byteLength(rawBody, "utf8") > 1_000_000) return NextResponse.json({ ok: false, error: "request_too_large" }, { status: 413 })
  if (!verifyTelnyxWebhook(rawBody, req.headers.get("telnyx-signature-ed25519") || "", req.headers.get("telnyx-timestamp") || "", publicKey)) {
    return NextResponse.json({ ok: false, error: "invalid_telnyx_signature" }, { status: 401 })
  }
  let event: TelnyxEvent
  try { event = JSON.parse(rawBody) as TelnyxEvent } catch { return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 }) }
  const data = event.data, payload = data?.payload
  const eventId = telnyxEventKey(data?.id), eventType = String(data?.event_type || "")
  if (!data || !payload || !eventId) return NextResponse.json({ ok: false, error: "invalid_telnyx_event" }, { status: 400 })
  if (!["message.received", "message.sent", "message.finalized"].includes(eventType)) return NextResponse.json({ ok: true, ignored: true, event: eventType })
  const providerMessageId = String(payload.id || "")
  if (!providerMessageId || providerMessageId.length > 200) return NextResponse.json({ ok: false, error: "telnyx_message_id_invalid" }, { status: 400 })
  const occurredAt = data.occurred_at && Number.isFinite(Date.parse(data.occurred_at)) ? new Date(data.occurred_at).toISOString() : new Date().toISOString()
  try {
    const { data: prior, error: priorError } = await admin.from("crm_message_provider_events").select("id,processed_at")
      .eq("user_id", ownerId).eq("provider", "telnyx").eq("event_key", eventId).maybeSingle()
    if (priorError) throw new Error("telnyx_event_lookup_failed")
    if (prior?.processed_at) return NextResponse.json({ ok: true, duplicate: true })
    let eventRowId = prior?.id as string | undefined
    if (!eventRowId) {
      const inserted = await admin.from("crm_message_provider_events").insert({
        user_id: ownerId, provider: "telnyx", event_key: eventId, event_type: eventType,
        external_message_id: providerMessageId,
        payload: { event_type: eventType, occurred_at: occurredAt, message_id: providerMessageId },
      }).select("id").single()
      if (inserted.error || !inserted.data) {
        if (inserted.error?.code === "23505") {
          const { data: raced, error: racedError } = await admin.from("crm_message_provider_events")
            .select("id,processed_at").eq("user_id", ownerId).eq("provider", "telnyx").eq("event_key", eventId).maybeSingle()
          if (racedError || !raced) throw new Error("telnyx_event_race_lookup_failed")
          if (raced.processed_at) return NextResponse.json({ ok: true, duplicate: true })
          eventRowId = raced.id
        } else {
          throw new Error("telnyx_event_persist_failed")
        }
      } else {
        eventRowId = inserted.data.id
      }
    }
    if (eventType === "message.received" && payload.direction === "inbound") {
      // SMS inbound quarantine: persist only. No client matching, parsing, drafts,
      // automatic replies, or downstream actions.
      const fromPhone = phoneFrom(payload.from)
      const toPhone = normalizeTelnyxPhone(payload.to?.[0]?.phone_number)
      if (!fromPhone || !toPhone || !configuredNumbers().includes(toPhone)) throw new Error("telnyx_inbound_number_not_allowlisted")
      const text = String(payload.text || "").slice(0, 4096)
      const body = text || (payload.type === "MMS" ? "[MMS message]" : "")
      if (!body) throw new Error("telnyx_message_content_missing")
      const keyword = text.trim().toUpperCase()
      // Record STOP as an immediate suppression; never send an automatic confirmation.
      if (["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"].includes(keyword)) {
        const now = new Date().toISOString()
        const { error } = await admin.from("crm_message_contact_preferences").upsert({
          user_id: ownerId, phone: fromPhone, sms_consent_status: "opted_out",
          sms_opted_out_at: now, sms_consent_source: "telnyx_keyword",
          sms_consent_evidence: keyword, updated_at: now,
        }, { onConflict: "user_id,phone" })
        if (error) throw new Error("telnyx_opt_out_persist_failed")
      }
      const { error: insertError } = await admin.from("crm_messages").insert({
        user_id: ownerId, client_id: null, reservation_id: null, channel: "SMS",
        lane: "sms_transport", fn: "transport", from_name: fromPhone,
        from_phone: fromPhone, to_phone: toPhone, body, draft_reply: "",
        approved_reply: "", status: "pending", send_state: "", send_error: "",
        send_via: "", direction: "inbound", needs_follow_up: true,
        ext_source: "telnyx", ext_id: providerMessageId,
        provider_message_id: providerMessageId, provider_status: "received",
        provider_status_at: occurredAt, created_at: occurredAt,
        updated_at: new Date().toISOString(),
      })
      if (insertError && insertError.code !== "23505") throw new Error("telnyx_quarantine_persist_failed")
      const { error: finishError } = await admin.from("crm_message_provider_events")
        .update({ processed_at: new Date().toISOString(), processing_error: "" })
        .eq("id", eventRowId).eq("user_id", ownerId)
      if (finishError) throw new Error("telnyx_event_ack_failed")
      return NextResponse.json({ ok: true, quarantined: true, duplicate: insertError?.code === "23505" })
    }

      const fromPhone = phoneFrom(payload.from), toPhone = normalizeTelnyxPhone(payload.to?.[0]?.phone_number)
      if (!fromPhone || !toPhone || !configuredNumbers().includes(toPhone)) throw new Error("telnyx_inbound_number_not_allowlisted")
      const text = String(payload.text || "").slice(0, 4096)
      const body = text || (payload.type === "MMS" ? "[MMS message]" : "")
      if (!body) throw new Error("telnyx_message_content_missing")
      const { data: clients, error: clientError } = await admin.from("crm_clients").select("id,phone")
        .eq("user_id", ownerId).not("phone", "is", null).limit(5000)
      if (clientError) throw new Error("telnyx_contact_lookup_failed")
      const clientId = uniqueClientIdForPhone(clients || [], fromPhone)
      const keyword = text.trim().toUpperCase()
      const optedOut = ["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"].includes(keyword)
      const optedIn = ["START", "UNSTOP"].includes(keyword)
      if (optedOut || optedIn) {
        const now = new Date().toISOString()
        const { error } = await admin.from("crm_message_contact_preferences").upsert({
          user_id: ownerId, phone: fromPhone, sms_consent_status: optedOut ? "opted_out" : "opted_in",
          sms_consent_at: optedIn ? now : null, sms_opted_out_at: optedOut ? now : null,
          sms_consent_source: "telnyx_keyword", sms_consent_evidence: keyword, updated_at: now,
        }, { onConflict: "user_id,phone" })
        if (error) throw new Error("telnyx_consent_update_failed")
      }
      const { error: insertError } = await admin.from("crm_messages").insert({
        user_id: ownerId, client_id: clientId, reservation_id: null, channel: "SMS",
        lane: "sms_transport", fn: "transport", from_name: fromPhone, from_phone: fromPhone, to_phone: toPhone,
        body, draft_reply: "", approved_reply: "", status: "pending", send_state: "", send_error: "",
        send_via: "telnyx_sms", direction: "inbound", needs_follow_up: false,
        ext_source: "telnyx", ext_id: providerMessageId, provider_message_id: providerMessageId,
        provider_status: "received", provider_status_at: occurredAt, created_at: occurredAt, updated_at: new Date().toISOString(),
      })
      if (insertError && insertError.code !== "23505") throw new Error("telnyx_message_persist_failed")
    } else if (payload.direction === "outbound") {
      const status = telnyxStatus(payload.to?.[0]?.status || (eventType === "message.sent" ? "sent" : "finalized"))
      const update: Record<string, unknown> = { provider_status: status, provider_status_at: occurredAt }
      if (["delivered", "delivery_succeeded"].includes(status)) { update.send_state = "sent"; update.delivered_at = occurredAt }
      else if (["delivery_failed", "failed", "undelivered"].includes(status)) {
        update.send_state = "failed"
        update.send_error = String(payload.errors?.[0]?.detail || payload.errors?.[0]?.title || "SMS delivery failed").slice(0, 500)
        update.provider_error_code = String(payload.errors?.[0]?.code || "SMS_DELIVERY_FAILED")
      } else if (["sent", "queued", "sending"].includes(status)) update.send_state = "sent"
      const { data: updated, error } = await admin.from("crm_messages").update(update).eq("user_id", ownerId)
        .eq("ext_source", "telnyx").eq("provider_message_id", providerMessageId).select("id").limit(1)
      if (error) throw new Error("telnyx_status_update_failed")
      if (!updated?.length) throw new Error("telnyx_status_message_not_found")
    }
    const { error: finishError } = await admin.from("crm_message_provider_events").update({ processed_at: new Date().toISOString(), processing_error: "" })
      .eq("id", eventRowId).eq("user_id", ownerId)
    if (finishError) throw new Error("telnyx_event_ack_failed")
    return NextResponse.json({ ok: true, event: eventType })
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "telnyx_webhook_processing_failed" }, { status: 503 })
  }
}
