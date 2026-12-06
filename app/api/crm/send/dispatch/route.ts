import { createHash, randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { crmSupabaseAdminReady, diagnoseCrmKeys } from "@/lib/crm/supabase-admin"
import { verifyPhoneDispatchSignature } from "@/lib/crm/phone-dispatch-security"
import { OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY, OUTBOUND_LOCK_ERROR } from "@/lib/crm/communications-security"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type DispatchBody =
  | { action: "claim" }
  | { action: "result"; messageId: string; attemptId: string; outcome: "sent" | "failed"; error?: string }



export async function POST(req: Request) {
  const secret = process.env.CRM_PHONE_DISPATCH_SECRET || ""
  if (secret.length < 32) return NextResponse.json({ ok: false, error: "phone_dispatch_not_configured" }, { status: 503 })

  const raw = await req.text()
  const timestamp = req.headers.get("x-crm-dispatch-timestamp") || ""
  const requestId = req.headers.get("x-crm-dispatch-request-id") || ""
  const signature = req.headers.get("x-crm-dispatch-signature") || ""
  if (!/^[0-9a-f-]{36}$/i.test(requestId) || !verifyPhoneDispatchSignature(raw, timestamp, requestId, signature, secret)) {
    return NextResponse.json({ ok: false, error: "invalid_dispatch_signature" }, { status: 401 })
  }

  let body: DispatchBody | null = null
  try { body = JSON.parse(raw) as DispatchBody } catch {}
  if (!body || typeof body !== "object") return NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400 })

  if (body.action === "claim" && !OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY) {
    return NextResponse.json({ ok: false, error: OUTBOUND_LOCK_ERROR }, { status: 423 })
  }

  const db = await crmSupabaseAdminReady()
  if (!db) {
    const keys = await diagnoseCrmKeys()
    console.error("[crm-dispatch] key rejected", JSON.stringify(keys))
    return NextResponse.json({ ok: false, error: "crm_api_key_rejected", keys }, { status: 503 })
  }
  const requestHash = createHash("sha256").update(raw).digest("hex")
  const ledgerMissing = (error: { code?: string; message?: string } | null) => {
    if (!error) return false
    const code = String(error.code || "")
    const message = String(error.message || "").toLowerCase()
    return code === "PGRST205" || code === "42P01" || (message.includes("crm_dispatch_requests") && (message.includes("does not exist") || message.includes("schema cache") || message.includes("could not find")))
  }
  let ledger = true
  const { error: requestInsertError } = await db.from("crm_dispatch_requests").insert({
    request_id: requestId,
    request_hash: requestHash,
    response: null,
  })
  if (requestInsertError) {
    const { data: previous, error: previousError } = await db.from("crm_dispatch_requests")
      .select("request_hash, response")
      .eq("request_id", requestId)
      .maybeSingle()
    if (previousError) {
      const denied = /invalid api key/i.test(String(previousError.message || requestInsertError.message || ""))
      if (denied) return NextResponse.json({ ok: false, error: "crm_api_key_rejected" }, { status: 503 })
      if (!ledgerMissing(requestInsertError) && !ledgerMissing(previousError)) {
        return NextResponse.json({ ok: false, error: "dispatch_idempotency_unavailable" }, { status: 502 })
      }
      ledger = false
    } else {
      if (!previous || previous.request_hash !== requestHash) {
        return NextResponse.json({ ok: false, error: "dispatch_request_id_reused" }, { status: 409 })
      }
      if (previous.response) return NextResponse.json(previous.response)
      return NextResponse.json({ ok: false, error: "dispatch_request_in_progress" }, { status: 409 })
    }
  }

  const respond = async (payload: Record<string, unknown>, status = 200) => {
    if (ledger) {
      const { error } = await db.from("crm_dispatch_requests").update({ response: payload }).eq("request_id", requestId)
      if (error) return NextResponse.json({ ok: false, error: "dispatch_response_persist_failed" }, { status: 502 })
    }
    return NextResponse.json(payload, { status })
  }

  if (body.action === "claim") {
    const now = new Date()
    const nowIso = now.toISOString()
    const leaseExpiresAt = new Date(now.getTime() + 2 * 60 * 1000).toISOString()
    const { data: queued, error: queuedError } = await db
      .from("crm_messages")
      .select("id, user_id, to_phone, approved_reply, dispatch_attempt_id, dispatch_attempts")
      .eq("send_state", "queued")
      .eq("channel", "SMS")
      .not("to_phone", "is", null)
      .neq("to_phone", "")
      .not("approved_reply", "is", null)
      .neq("approved_reply", "")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle()
    if (queuedError) return respond({ ok: false, error: "outbox_read_failed" }, 502)

    let candidate = queued
    let expiredLease = false
    if (!candidate) {
      const { data: expired, error: expiredError } = await db
        .from("crm_messages")
        .select("id, user_id, to_phone, approved_reply, dispatch_attempt_id, dispatch_attempts")
        .eq("send_state", "sending")
        .lt("dispatch_lease_expires_at", nowIso)
        .order("dispatch_lease_expires_at", { ascending: true })
        .limit(1)
        .maybeSingle()
      if (expiredError) return respond({ ok: false, error: "outbox_read_failed" }, 502)
      candidate = expired
      expiredLease = !!expired
    }
    if (!candidate) return respond({ ok: true, claimed: false, empty: true })

    const attemptId = randomUUID()
    let update = db.from("crm_messages").update({
      send_state: "sending",
      dispatch_attempt_id: attemptId,
      dispatch_lease_expires_at: leaseExpiresAt,
      dispatch_attempts: Number(candidate.dispatch_attempts || 0) + 1,
      send_error: "",
    }).eq("id", candidate.id).eq("user_id", candidate.user_id)

    if (expiredLease) {
      update = update.eq("send_state", "sending").eq("dispatch_attempt_id", candidate.dispatch_attempt_id).lt("dispatch_lease_expires_at", nowIso)
    } else {
      update = update.eq("send_state", "queued")
    }
    const { data: claimed, error: claimError } = await update
      .select("id, user_id, to_phone, approved_reply, dispatch_attempt_id, dispatch_lease_expires_at")
      .maybeSingle()
    if (claimError) return respond({ ok: false, error: "outbox_claim_failed" }, 502)
    if (!claimed) return respond({ ok: true, claimed: false, raceLost: true })
    return respond({
      ok: true,
      claimed: true,
      message: {
        id: claimed.id,
        ownerId: claimed.user_id,
        to: claimed.to_phone,
        text: claimed.approved_reply,
        attemptId: claimed.dispatch_attempt_id,
        leaseExpiresAt: claimed.dispatch_lease_expires_at,
      },
    })
  }

  if (body.action === "result") {
    if (!body.messageId || !body.attemptId || !["sent", "failed"].includes(body.outcome)) {
      return respond({ ok: false, error: "invalid_dispatch_result" }, 400)
    }
    const now = new Date().toISOString()
    const updateValues = body.outcome === "sent"
      ? { send_state: "sent", send_error: "", send_via: "phone", dispatched_at: now, sent_at: now, status: "sent", dispatch_lease_expires_at: null }
      : { send_state: "failed", send_error: String(body.error || "Phone dispatch failed").slice(0, 500), send_via: "phone", dispatched_at: now, dispatch_lease_expires_at: null }
    const { data: updated, error: updateError } = await db
      .from("crm_messages")
      .update(updateValues)
      .eq("id", body.messageId)
      .eq("dispatch_attempt_id", body.attemptId)
      .eq("send_state", "sending")
      .select("id, send_state, status")
      .maybeSingle()
    if (updateError) return respond({ ok: false, error: "dispatch_result_write_failed" }, 502)
    if (updated) return respond({ ok: true, recorded: true, sendState: updated.send_state, status: updated.status })

    const { data: current, error: readError } = await db
      .from("crm_messages")
      .select("send_state, dispatch_attempt_id")
      .eq("id", body.messageId)
      .maybeSingle()
    if (readError) return respond({ ok: false, error: "dispatch_result_read_failed" }, 502)
    if (current?.dispatch_attempt_id === body.attemptId && current.send_state === body.outcome) {
      return respond({ ok: true, recorded: true, alreadyRecorded: true, sendState: current.send_state })
    }
    return respond({ ok: false, error: "dispatch_attempt_stale" }, 409)
  }

  return respond({ ok: false, error: "unsupported_action" }, 400)
}
