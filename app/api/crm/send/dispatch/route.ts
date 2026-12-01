import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { verifyPhoneDispatchSignature } from "@/lib/crm/phone-dispatch"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function config() {
  const secret = process.env.CRM_PHONE_DISPATCH_SECRET || ""
  const ownerId = process.env.CRM_PHONE_DISPATCH_OWNER_ID || ""
  const deviceId = process.env.CRM_PHONE_DISPATCH_DEVICE_ID || "samsung-s26-ultra"
  const enabled = process.env.CRM_PHONE_DISPATCH_ENABLED === "true"
  const supabase = crmSupabaseAdmin()
  if (!enabled || secret.length < 32 || !UUID.test(ownerId) || !supabase) return null
  return { secret, ownerId, deviceId, supabase }
}

function rpcStatus(message: string): number {
  if (message.includes("dispatch_message_not_found")) return 404
  if (
    message.includes("dispatch_claim_mismatch") ||
    message.includes("dispatch_device_mismatch") ||
    message.includes("dispatch_message_not_claimed") ||
    message.includes("dispatch_result_conflict") ||
    message.includes("dispatch_request_id_conflict")
  ) return 409
  if (message.includes("dispatch_outcome_invalid") || message.includes("dispatch_result_fields_missing") || message.includes("dispatch_owner_device_or_request_missing")) return 400
  return 502
}

/**
 * Authenticated Samsung S26 Ultra → Muse/Amani bridge.
 *
 * HMAC: hex(HMAC-SHA256(secret, timestamp + "." + exactRawBody))
 * Headers: X-CRM-Dispatch-Timestamp (Unix seconds),
 *          X-CRM-Dispatch-Signature (hex)
 *
 * action=claim returns only approved SMS rows atomically claimed as sending.
 * A stable requestId makes a retried claim return the same batch, never a new one.
 * action=result records the phone's local send outcome. "sent" is NOT
 * carrier delivery and there is deliberately no "delivered" outcome.
 */
export async function POST(req: Request) {
  const cfg = config()
  if (!cfg) {
    return NextResponse.json({
      ok: false,
      error: "phone_dispatch_not_configured",
      message: "The authenticated phone dispatcher is disabled or missing CRM-only server configuration.",
    }, { status: 503 })
  }

  const rawBody = await req.text()
  if (rawBody.length > 32_000) return NextResponse.json({ ok: false, error: "request_too_large" }, { status: 413 })

  const timestamp = req.headers.get("x-crm-dispatch-timestamp") || ""
  const signature = req.headers.get("x-crm-dispatch-signature") || ""
  if (!verifyPhoneDispatchSignature({ secret: cfg.secret, timestamp, signature, rawBody })) {
    return NextResponse.json({ ok: false, error: "invalid_dispatch_signature" }, { status: 401 })
  }

  let body: Record<string, unknown>
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 })
  }

  const deviceId = String(body.deviceId || "")
  if (deviceId !== cfg.deviceId) return NextResponse.json({ ok: false, error: "dispatch_device_not_allowed" }, { status: 403 })

  if (body.action === "claim") {
    const limit = typeof body.limit === "number" && Number.isInteger(body.limit) ? body.limit : 5
    const requestId = String(body.requestId || "")
    if (limit < 1 || limit > 20) return NextResponse.json({ ok: false, error: "invalid_claim_limit" }, { status: 400 })
    if (!UUID.test(requestId)) return NextResponse.json({ ok: false, error: "invalid_claim_request_id" }, { status: 400 })

    const { data, error } = await cfg.supabase.rpc("crm_claim_outbox_messages", {
      p_user_id: cfg.ownerId,
      p_device_id: deviceId,
      p_limit: limit,
      p_request_id: requestId,
    })
    if (error) {
      const status = rpcStatus(error.message || "")
      return NextResponse.json({ ok: false, error: status === 409 ? "dispatch_claim_conflict" : status === 400 ? "invalid_claim_request" : "dispatch_claim_failed" }, { status })
    }

    const messages = (Array.isArray(data) ? data : []).map((row: {
      id: string
      to_phone: string
      approved_reply: string
      dispatch_claim_token: string
      dispatch_claimed_at: string
      dispatch_attempts: number
      created_at: string
      send_state: string
      dispatch_result_at: string | null
    }) => ({
      messageId: row.id,
      idempotencyKey: row.id,
      toPhone: row.to_phone,
      text: row.approved_reply,
      claimToken: row.dispatch_claim_token,
      claimedAt: row.dispatch_claimed_at,
      attempt: row.dispatch_attempts,
      createdAt: row.created_at,
      sendState: row.send_state,
      resultAt: row.dispatch_result_at,
    }))

    return NextResponse.json({
      ok: true,
      deviceId,
      messages,
      pollAfterSeconds: 5,
      deliveryMeaning: "A sent result means Muse/Android accepted the send operation; carrier delivery is not confirmed.",
    })
  }

  if (body.action === "result") {
    const messageId = String(body.messageId || "")
    const claimToken = String(body.claimToken || "")
    const outcome = String(body.outcome || "").toLowerCase()
    const providerMessageId = String(body.providerMessageId || "").slice(0, 200) || null
    const errorText = String(body.error || "").slice(0, 500) || null
    if (!UUID.test(messageId) || !UUID.test(claimToken) || !["sent", "failed"].includes(outcome)) {
      return NextResponse.json({ ok: false, error: "invalid_dispatch_result" }, { status: 400 })
    }
    if (outcome === "failed" && !errorText) {
      return NextResponse.json({ ok: false, error: "dispatch_failure_reason_missing" }, { status: 400 })
    }

    const { data, error } = await cfg.supabase.rpc("crm_record_outbox_dispatch_result", {
      p_user_id: cfg.ownerId,
      p_message_id: messageId,
      p_claim_token: claimToken,
      p_device_id: deviceId,
      p_outcome: outcome,
      p_provider_message_id: providerMessageId,
      p_error: errorText,
    })
    if (error) {
      const status = rpcStatus(error.message || "")
      return NextResponse.json({ ok: false, error: status === 409 ? "dispatch_claim_conflict" : status === 404 ? "dispatch_message_not_found" : "dispatch_result_failed" }, { status })
    }
    return NextResponse.json({ ok: true, result: data })
  }

  return NextResponse.json({ ok: false, error: "unsupported_dispatch_action" }, { status: 400 })
}
