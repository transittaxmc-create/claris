import { createHash } from "node:crypto"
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
  if (!OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY) {
    return NextResponse.json({ ok: false, error: OUTBOUND_LOCK_ERROR }, { status: 423 })
  }
  const admin = crmSupabaseAdmin()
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

  // A retry is a new send attempt: mint a fresh, short-lived AAL2 approval.
  const senderPhone = String(process.env.CRM_PHONE_SENDER_E164 || "").trim()
  const executorId = String(process.env.CRM_PHONE_DISPATCH_EXECUTOR_ID || "").trim()
  const deviceId = String(process.env.CRM_PHONE_DISPATCH_DEVICE_ID || "").trim()
  if (!/^[+][1-9][0-9]{7,14}$/.test(senderPhone) ||
      !deviceId || executorId !== "watcher:" + deviceId ||
      !/^watcher:[A-Za-z0-9._:-]{3,120}$/.test(executorId)) {
    await admin.from("crm_messages").update({
      status: "sent", send_state: "sent", provider_status: "failed",
      send_error: "Fresh owner authorization could not be configured; no retry was dispatched.",
      updated_at: new Date().toISOString(),
    }).eq("id", messageId).eq("user_id", auth.session.userId).eq("send_state", "queued")
    return NextResponse.json({ ok: false, error: "phone_retry_authorization_not_configured" }, { status: 423 })
  }
  const contentSha256 = createHash("sha256").update(String(row.approved_reply).trim(), "utf8").digest("hex")
  const { data: issued, error: issueError } = await auth.session.supabase.rpc("crm_issue_message_send_authorization", {
    p_message_id: messageId,
    p_recipient_phone: String(row.to_phone).replace(/[^0-9]/g, ""),
    p_sender_phone: senderPhone,
    p_channel: "sms",
    p_provider: "samsung_phone_sms",
    p_content_sha256: contentSha256,
    p_executor_id: executorId,
  })
  const authorization = Array.isArray(issued) ? issued[0] : issued
  if (issueError || !authorization?.authorization_id) {
    await admin.from("crm_messages").update({
      status: "sent", send_state: "sent", provider_status: "failed",
      send_error: "Fresh owner authorization was denied; no retry was dispatched.",
      updated_at: new Date().toISOString(),
    }).eq("id", messageId).eq("user_id", auth.session.userId).eq("send_state", "queued")
    return NextResponse.json({ ok: false, error: "phone_retry_owner_authorization_failed" }, { status: 423 })
  }
  return NextResponse.json({
    ok: true, queued: true, messageId, retry: "carrier_delivery_failure",
    authorizationExpiresAt: authorization.expires_at,
    message: "A fresh owner authorization was issued for this retry. The Samsung sender has not sent it yet.",
  })
}
