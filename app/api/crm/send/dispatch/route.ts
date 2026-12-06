import { createHash, randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { crmSupabaseAdminReady } from "@/lib/crm/supabase-admin"
import { verifyPhoneDispatchSignature } from "@/lib/crm/phone-dispatch-security"
import { OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY, OUTBOUND_LOCK_ERROR } from "@/lib/crm/communications-security"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type DispatchBody =
  | { action: "claim"; ownerId: string; deviceId: string; limit?: number }
  | { action: "verify"; ownerId: string; deviceId: string; messageId: string }
  | { action: "consume"; ownerId: string; deviceId: string; executorId: string; messageId: string; recipientPhone: string; text: string }
  | { action: "result"; ownerId: string; deviceId: string; messageId: string; claimToken: string; outcome: "sent" | "failed" | "indeterminate"; providerMessageId?: string; error?: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const E164 = /^[+][1-9][0-9]{7,14}$/

function fail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status })
}

export async function POST(req: Request) {
  const secret = process.env.CRM_PHONE_DISPATCH_SECRET || ""
  if (secret.length < 32) return fail("phone_dispatch_not_configured", 503)

  const raw = await req.text()
  if (Buffer.byteLength(raw, "utf8") > 32 * 1024) return fail("dispatch_request_too_large", 413)
  const timestamp = req.headers.get("x-crm-dispatch-timestamp") || ""
  const requestId = req.headers.get("x-crm-dispatch-request-id") || ""
  const signature = req.headers.get("x-crm-dispatch-signature") || ""
  if (!UUID.test(requestId) || !verifyPhoneDispatchSignature(raw, timestamp, requestId, signature, secret)) {
    return fail("invalid_dispatch_signature", 401)
  }

  let body: DispatchBody
  try {
    const parsed = JSON.parse(raw) as DispatchBody
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fail("invalid_body", 400)
    body = parsed
  } catch {
    return fail("invalid_body", 400)
  }

  if (body.action === "claim" && !OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY) return fail(OUTBOUND_LOCK_ERROR, 423)
  if (body.action === "consume" && !OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY) return fail(OUTBOUND_LOCK_ERROR, 423)

  const ownerId = String(process.env.CRM_PHONE_DISPATCH_OWNER_ID || "")
  const deviceId = String(process.env.CRM_PHONE_DISPATCH_DEVICE_ID || "")
  if (!UUID.test(ownerId) || !deviceId || body.ownerId !== ownerId || body.deviceId !== deviceId) {
    return fail("dispatch_owner_or_device_binding_mismatch", 403)
  }

  const db = await crmSupabaseAdminReady()
  if (!db) return fail("crm_server_storage_not_configured", 503)

  const requestHash = createHash("sha256").update(raw).digest("hex")
  const { error: insertError } = await db.from("crm_dispatch_requests").insert({
    request_id: requestId,
    request_hash: requestHash,
    response: null,
  })
  if (insertError) {
    const { data: prior, error: priorError } = await db.from("crm_dispatch_requests")
      .select("request_hash,response").eq("request_id", requestId).maybeSingle()
    if (priorError) return fail("dispatch_idempotency_unavailable", 503)
    if (!prior || prior.request_hash !== requestHash) return fail("dispatch_request_id_reused", 409)
    if (prior.response) return NextResponse.json(prior.response)
    return fail("dispatch_request_in_progress", 409)
  }

  const respond = async (payload: Record<string, unknown>, status = 200) => {
    const { error } = await db.from("crm_dispatch_requests").update({ response: payload }).eq("request_id", requestId)
    if (error) return fail("dispatch_response_persist_failed", 503)
    return NextResponse.json(payload, { status })
  }

  try {
    if (body.action === "claim") {
      const limit = Math.min(20, Math.max(1, Number(body.limit || 5)))
      const { data, error } = await db.rpc("crm_claim_outbox_messages", {
        p_user_id: ownerId,
        p_device_id: deviceId,
        p_limit: limit,
        p_request_id: requestId,
      })
      if (error) return respond({ ok: false, error: "outbox_claim_denied" }, 423)
      const rows = Array.isArray(data) ? data : []
      return respond({
        ok: true,
        claimed: rows.length > 0,
        empty: rows.length === 0,
        messages: rows,
      })
    }

    if (body.action === "verify") {
      if (!UUID.test(body.messageId || "")) return respond({ ok: false, error: "invalid_message_id" }, 400)
      const { data, error } = await db.from("crm_messages")
        .select("id,direction,send_state,is_test,status,lane")
        .eq("id", body.messageId).eq("user_id", ownerId).maybeSingle()
      if (error || !data) return respond({ ok: false, error: "claimed_message_verification_failed" }, 503)
      return respond({ ok: true, row: data })
    }

    if (body.action === "consume") {
      if (!UUID.test(body.messageId || "") || !E164.test(String(process.env.CRM_PHONE_SENDER_E164 || "")) ||
          !/^watcher:[A-Za-z0-9._:-]{3,120}$/.test(body.executorId || "") ||
          body.executorId !== "watcher:" + deviceId ||
          !/^\+?[0-9]{8,15}$/.test(body.recipientPhone || "") ||
          typeof body.text !== "string" || !body.text.trim() || body.text.trim().length > 4096) {
        return respond({ ok: false, error: "owner_authorization_binding_invalid" }, 400)
      }
      const recipient = body.recipientPhone.replace(/[^0-9]/g, "")
      const contentSha256 = createHash("sha256").update(body.text.trim(), "utf8").digest("hex")
      const { data, error } = await db.rpc("crm_consume_message_send_authorization", {
        p_authorization_id: null,
        p_message_id: body.messageId,
        p_user_id: ownerId,
        p_actor_id: ownerId,
        p_recipient_phone: recipient,
        p_sender_phone: process.env.CRM_PHONE_SENDER_E164,
        p_channel: "sms",
        p_provider: "samsung_phone_sms",
        p_content_sha256: contentSha256,
        p_executor_id: body.executorId,
        p_consume_request_id: requestId,
      })
      const consumed = Array.isArray(data) ? data[0]?.consumed : data?.consumed
      if (error || consumed !== true) return respond({ ok: false, error: "owner_phone_authorization_consume_denied" }, 423)
      return respond({ ok: true, consumed: true })
    }

    if (body.action === "result") {
      if (!UUID.test(body.messageId || "") || !UUID.test(body.claimToken || "") ||
          !["sent", "failed", "indeterminate"].includes(body.outcome)) {
        return respond({ ok: false, error: "invalid_dispatch_result" }, 400)
      }
      const { data, error } = await db.rpc("crm_record_outbox_dispatch_result", {
        p_user_id: ownerId,
        p_message_id: body.messageId,
        p_claim_token: body.claimToken,
        p_device_id: deviceId,
        p_outcome: body.outcome,
        p_provider_message_id: body.providerMessageId || null,
        p_error: body.error || null,
      })
      if (error) return respond({ ok: false, error: "dispatch_result_denied" }, 409)
      return respond({ ok: true, recorded: true, result: data })
    }

    return respond({ ok: false, error: "unsupported_action" }, 400)
  } catch {
    return respond({ ok: false, error: "dispatch_operation_failed" }, 503)
  }
}
