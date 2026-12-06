import { NextResponse } from "next/server"
import { getCrmMfaSession } from "@/lib/crm/square"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { isMessageRecipientAllowedInMode, isProtectedCrmRecipient } from "@/lib/crm/message-providers"
import { OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY, OUTBOUND_LOCK_ERROR } from "@/lib/crm/communications-security"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(req: Request) {
  const auth = await getCrmMfaSession()
  if (!auth.session) {
    return NextResponse.json({ ok: false, error: auth.error || "unauthorized" }, { status: auth.error === "mfa_required" ? 403 : 401 })
  }
  if (!OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY) {\n    return NextResponse.json({ ok: false, error: OUTBOUND_LOCK_ERROR }, { status: 423 })\n  }\n  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: "crm_admin_not_configured" }, { status: 503 })

  let body: { messageId?: unknown }
  try { body = await req.json() } catch {
    return NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400 })
  }
  const messageId = typeof body.messageId === "string" ? body.messageId : ""
  if (!UUID.test(messageId)) return NextResponse.json({ ok: false, error: "invalid_message_id" }, { status: 400 })

  const { data: row, error: readError } = await auth.session.supabase.from("crm_messages")
    .select("id,client_id,channel,lane,direction,status,send_state,send_via,provider_status,to_phone,approved_reply")
    .eq("id", messageId).eq("user_id", auth.session.userId).maybeSingle()
  if (readError) return NextResponse.json({ ok: false, error: "message_read_failed" }, { status: 502 })
  if (!row) return NextResponse.json({ ok: false, error: "message_not_found" }, { status: 404 })
  let protectedRecipient = false
  try {
    protectedRecipient = await isProtectedCrmRecipient(auth.session.supabase, auth.session.userId, row.client_id, row.to_phone)
  } catch {
    return NextResponse.json({ ok: false, error: "recipient_policy_lookup_failed" }, { status: 503 })
  }
  if (protectedRecipient) return NextResponse.json({ ok: false, error: "protected_recipient_requires_specific_approval" }, { status: 403 })
  if (!isMessageRecipientAllowedInMode(row.to_phone)) return NextResponse.json({ ok: false, error: "test_recipient_not_allowlisted" }, { status: 403 })

  if (row.channel !== "SMS" || row.lane !== "sms_transport" || row.direction !== "outbound" ||
      row.status !== "sent" || row.send_state !== "sent" || row.send_via !== "muse_phone" ||
      row.provider_status !== "failed" || !row.to_phone || !row.approved_reply) {
    return NextResponse.json({ ok: false, error: "sms_delivery_failure_not_retryable", sendState: row.send_state, providerStatus: row.provider_status }, { status: 409 })
  }

  const now = new Date().toISOString()
  const { data: updated, error: updateError } = await admin.from("crm_messages").update({
    status: "approved",
    send_state: "queued",
    send_via: "muse_phone",
    send_error: "",
    dispatched_at: null,
    sent_at: null,
    dispatch_claim_token: null,
    dispatch_claimed_at: null,
    dispatch_result_at: null,
    dispatch_device_id: null,
    provider_message_id: null,
    provider_reference_id: null,
    provider_status: "",
    provider_status_at: null,
    provider_error_code: "",
    provider_idempotency_key: null,
    provider_send_started_at: null,
    delivered_at: null,
    read_at: null,
    updated_at: now,
  }).eq("id", messageId).eq("user_id", auth.session.userId)
    .eq("send_state", "sent").eq("provider_status", "failed")
    .select("id").maybeSingle()
  if (updateError) return NextResponse.json({ ok: false, error: "sms_retry_queue_failed" }, { status: 502 })
  if (!updated) return NextResponse.json({ ok: false, error: "sms_retry_state_changed" }, { status: 409 })
  return NextResponse.json({ ok: true, queued: true, messageId, retry: "carrier_delivery_failure", message: "Queued for a new authenticated Samsung/Muse dispatch attempt." })
}
