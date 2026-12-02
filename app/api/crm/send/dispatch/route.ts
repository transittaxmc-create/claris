import { createHash } from "node:crypto"
import { NextResponse } from "next/server"
import { crmSupabaseAdminReady } from "@/lib/crm/supabase-admin"
import { verifyPhoneDispatchSignature } from "@/lib/crm/phone-dispatch-security"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

type DispatchBody =
  | { action: "claim"; deviceId: string; limit?: number }
  | { action: "result"; deviceId: string; messageId: string; attemptId: string; outcome: "sent" | "failed" | "indeterminate"; providerMessageId?: string; error?: string }
  | { action: "delivery"; deviceId: string; messageId: string; providerMessageId: string; outcome: "delivered" | "failed"; deliveredAt?: string; error?: string }
  | { action: "ping"; deviceId: string }

function fail(error: string, status: number, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ ok: false, error, ...extra }, { status })
}

function validUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value)
}

export async function POST(req: Request) {
  const secret = process.env.CRM_PHONE_DISPATCH_SECRET || ""
  if (secret.length < 32) return fail("phone_dispatch_not_configured", 503)

  const raw = await req.text()
  const timestamp = req.headers.get("x-crm-dispatch-timestamp") || ""
  const requestId = req.headers.get("x-crm-dispatch-request-id") || ""
  const signature = req.headers.get("x-crm-dispatch-signature") || ""
  if (!validUuid(requestId) || !verifyPhoneDispatchSignature(raw, timestamp, requestId, signature, secret)) {
    return fail("invalid_dispatch_signature", 401)
  }

  let body: DispatchBody
  try {
    body = JSON.parse(raw) as DispatchBody
  } catch {
    return fail("invalid_body", 400)
  }
  if (!body || typeof body !== "object" || !["claim", "result", "delivery", "ping"].includes(body.action)) {
    return fail("invalid_body", 400)
  }

  const configuredDeviceId = (process.env.CRM_PHONE_DISPATCH_DEVICE_ID || "").trim()
  if (!configuredDeviceId || !body.deviceId || body.deviceId !== configuredDeviceId) {
    return fail("dispatch_device_not_authorized", 403)
  }

  // Test mode is a hard stop at the final dispatch boundary. The phone must
  // receive no message payload and must not call Android/SMS while this flag
  // is enabled. Synthetic QA rows are tagged is_test=true and are also
  // excluded inside the SQL claim function, even if the live flag is changed.
  if (process.env.CRM_MESSAGE_TEST_MODE === "true") {
    return NextResponse.json({
      ok: true,
      mode: "test",
      claimed: false,
      providerDispatchBlocked: true,
      reason: "test_mode_provider_dispatch_blocked",
    })
  }

  if (process.env.CRM_PHONE_DISPATCH_ENABLED !== "true" ||
      process.env.CRM_LIVE_MESSAGE_SEND_ENABLED !== "true") {
    return fail("live_message_send_disabled", 503)
  }

  const ownerId = (process.env.CRM_PHONE_DISPATCH_OWNER_ID || "").trim()
  if (!validUuid(ownerId)) return fail("phone_dispatch_owner_not_configured", 503)

  const db = await crmSupabaseAdminReady()
  if (!db) return fail("crm_api_key_rejected", 503)

  if (body.action === "ping") {
    return NextResponse.json({
      ok: true,
      mode: "live",
      bridge: "samsung_muse",
      deviceId: configuredDeviceId,
      dispatchEnabled: true,
    })
  }

  if (body.action === "claim") {
    const limit = Number.isInteger(body.limit) ? Math.max(1, Math.min(5, Number(body.limit))) : 1
    const requestHash = createHash("sha256").update(raw).digest("hex")
    const { data, error } = await db.rpc("crm_claim_outbox_messages", {
      p_user_id: ownerId,
      p_device_id: configuredDeviceId,
      p_limit: limit,
      p_request_id: requestId,
      p_request_hash: requestHash,
    })
    if (error) {
      const message = String(error.message || "")
      if (/dispatch_request_id_conflict/.test(message)) return fail("dispatch_request_id_reused", 409)
      if (/dispatch_service_role_required|permission denied/i.test(message)) return fail("dispatch_service_role_required", 503)
      if (/crm_claim_outbox_messages|schema cache|does not exist/i.test(message)) return fail("dispatch_schema_not_ready", 503)
      return fail("outbox_claim_failed", 502)
    }
    const rows = Array.isArray(data) ? data : []
    const messages = rows.map((row: Record<string, unknown>) => ({
      id: String(row.id || ""),
      ownerId,
      to: String(row.to_phone || ""),
      text: String(row.approved_reply || ""),
      attemptId: String(row.dispatch_claim_token || ""),
      claimToken: String(row.dispatch_claim_token || ""),
      claimedAt: String(row.dispatch_claimed_at || ""),
      attemptCount: Number(row.dispatch_attempts || 0),
      leaseExpiresAt: null,
      deviceId: configuredDeviceId,
    })).filter((row: { id: string; attemptId: string; to: string; text: string }) =>
      validUuid(row.id) && validUuid(row.attemptId) && !!row.to && !!row.text
    )
    return NextResponse.json({
      ok: true,
      mode: "live",
      claimed: messages.length > 0,
      count: messages.length,
      messages,
      message: messages[0] || null,
    })
  }

  if (body.action === "result") {
    if (!validUuid(body.messageId) || !validUuid(body.attemptId) ||
        !["sent", "failed", "indeterminate"].includes(body.outcome)) {
      return fail("invalid_dispatch_result", 400)
    }
    const providerMessageId = String(body.providerMessageId || "").trim().slice(0, 200)
    const errorText = String(body.error || "").replace(/[\r\n\t]/g, " ").slice(0, 500)
    if (body.outcome === "sent" && !providerMessageId) return fail("dispatch_provider_message_id_missing", 400)
    if (body.outcome !== "sent" && !errorText) return fail("dispatch_failure_reason_missing", 400)

    const { data, error } = await db.rpc("crm_record_outbox_dispatch_result", {
      p_user_id: ownerId,
      p_message_id: body.messageId,
      p_claim_token: body.attemptId,
      p_device_id: configuredDeviceId,
      p_outcome: body.outcome,
      p_provider_message_id: providerMessageId || null,
      p_error: errorText || null,
    })
    if (error) {
      const message = String(error.message || "")
      if (/dispatch_claim_mismatch|dispatch_message_not_claimed|dispatch_result_conflict/i.test(message)) return fail("dispatch_attempt_stale", 409)
      if (/dispatch_message_not_found/i.test(message)) return fail("dispatch_message_not_found", 404)
      return fail("dispatch_result_write_failed", 502)
    }
    return NextResponse.json({ ok: true, result: data })
  }

  if (body.action === "delivery") {
    if (!validUuid(body.messageId)) return fail("invalid_message_id", 400)
    const providerMessageId = String(body.providerMessageId || "").trim().slice(0, 200)
    const errorText = String(body.error || "").replace(/[\r\n\t]/g, " ").slice(0, 500)
    if (!providerMessageId || !["delivered", "failed"].includes(body.outcome) ||
        (body.outcome === "failed" && !errorText)) {
      return fail("invalid_delivery_receipt", 400)
    }
    const deliveredAt = body.deliveredAt && Number.isFinite(Date.parse(body.deliveredAt))
      ? new Date(body.deliveredAt).toISOString()
      : null
    const { data, error } = await db.rpc("crm_record_phone_delivery_receipt", {
      p_user_id: ownerId,
      p_message_id: body.messageId,
      p_device_id: configuredDeviceId,
      p_provider_message_id: providerMessageId,
      p_outcome: body.outcome,
      p_delivered_at: deliveredAt,
      p_error: errorText || null,
    })
    if (error) {
      const message = String(error.message || "")
      if (/phone_delivery_identity_mismatch|phone_delivery_send_not_accepted|phone_delivery_result_conflict/i.test(message)) return fail("delivery_receipt_conflict", 409)
      if (/phone_delivery_message_not_found/i.test(message)) return fail("message_not_found", 404)
      return fail("delivery_receipt_write_failed", 502)
    }
    return NextResponse.json({ ok: true, delivery: data })
  }

  return fail("unsupported_action", 400)
}
