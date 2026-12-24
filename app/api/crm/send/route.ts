import { NextResponse } from "next/server"
import { getCrmSession } from "@/lib/crm/square"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { isMessageRecipientAllowedInMode, isProtectedCrmRecipient } from "@/lib/crm/message-providers"
import { APPROVABLE_SEND_STATE_FILTER, canApproveSendState } from "@/lib/crm/message-flow"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * CRM SMS outbox endpoint.
 *
 * This route authenticates the CRM owner, validates the destination and text,
 * and atomically records the owner's approval as a durable outbox transition.
 *
 * IMPORTANT: this endpoint does not contact a carrier and does not send SMS.
 * No Twilio sender or paired-phone/Amani bridge is implemented. A queued
 * message must remain visibly NOT SENT until the authenticated phone
 * dispatcher claims it and records the dispatch result.
 */


/** Normaliza un teléfono de cliente a dígitos: 10 dígitos → prefijo 1 (EE. UU.). */
function normalizeTo(raw: string): string | null {
  let d = (raw || "").replace(/\D/g, "")
  if (d.length === 10) d = "1" + d
  if (d.length < 8 || d.length > 15) return null
  return d
}

type QueueBody = {
  messageId?: string
  to?: string
  text?: string
}

export async function POST(req: Request) {
  // §297 (Miguel, 2026-12-23 19:07 EST): queueing an approved SMS is the
  // same owner action as approving it (/api/crm/messages/approve and
  // /api/crm/state both accept the normal owner session). Requiring an
  // MFA/AAL2 session here — a Square/payment guard — made every approval
  // save and then fail to enter the outbox with a generic error whenever
  // the session was not MFA-verified, and retrying could never succeed.
  // The owner session is still required and every row stays user-scoped;
  // MFA remains required for Square/payment/provider actions.
  const s = await getCrmSession()
  if (!s) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 })
  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: "crm_admin_not_configured" }, { status: 503 })

  let body: QueueBody | null = null
  try {
    body = (await req.json()) as QueueBody
  } catch {}
  if (!body || typeof body !== "object") {
    return NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400 })
  }
  const messageId = String(body.messageId || "")
  const to = normalizeTo(String(body.to || ""))
  const text = String(body.text || "").trim()
  if (!messageId) return NextResponse.json({ ok: false, error: "missing_message" }, { status: 400 })
  if (!to) return NextResponse.json({ ok: false, error: "invalid_phone" }, { status: 400 })
  if (!text) return NextResponse.json({ ok: false, error: "empty_text" }, { status: 400 })
  if (text.length > 1600) return NextResponse.json({ ok: false, error: "text_too_long" }, { status: 400 })

  // Read the owner's row and treat an already-queued request as idempotent.
  // The state transition below is conditional, so two approvals racing for
  // the same message cannot create two queue entries.
  const { data: row, error: readError } = await s.supabase
    .from("crm_messages")
    .select("id, send_state, approved_reply, to_phone, client_id")
    .eq("user_id", s.userId)
    .eq("id", messageId)
    .maybeSingle()
  if (readError) return NextResponse.json({ ok: false, error: "queue_unavailable" }, { status: 502 })
  if (!row) {
    return NextResponse.json({ ok: false, error: "message_not_in_cloud" }, { status: 409 })
  }

  // Protected recipient (PR #95, adopted 2026-12-01): a client whose name
  // marks them protected (Mr. Shah) requires Miguel's specific approval —
  // the generic queue transition never sends to them. Test mode, when
  // explicitly enabled by env, restricts sends to the allowlist.
  let protectedRecipient = false
  try {
    protectedRecipient = await isProtectedCrmRecipient(admin, s.userId, row.client_id, to)
  } catch {
    return NextResponse.json({ ok: false, error: "recipient_policy_lookup_failed" }, { status: 503 })
  }
  if (protectedRecipient) return NextResponse.json({ ok: false, error: "protected_recipient_requires_specific_approval" }, { status: 403 })
  if (!isMessageRecipientAllowedInMode(to)) return NextResponse.json({ ok: false, error: "test_recipient_not_allowlisted" }, { status: 403 })

  const currentState = String(row.send_state || "").toLowerCase()
  if (currentState === "queued") {
    const approvedTextMatches = String(row.approved_reply || "") === text
    const savedDestination = normalizeTo(String(row.to_phone || ""))
    if (approvedTextMatches && savedDestination === to) {
      return NextResponse.json({ ok: true, queued: true, alreadyQueued: true, to })
    }
    // One-time safe repair for legacy queued rows created before to_phone
    // existed. Never overwrite from_phone or change the approved text.
    if (approvedTextMatches && !savedDestination) {
      const { data: repaired, error: repairError } = await s.supabase
        .from("crm_messages")
        .update({ to_phone: to })
        .eq("user_id", s.userId)
        .eq("id", messageId)
        .eq("send_state", "queued")
        .eq("approved_reply", text)
        .or("to_phone.is.null,to_phone.eq.")
        .select("id")
        .maybeSingle()
      if (repairError) return NextResponse.json({ ok: false, error: "queue_unavailable" }, { status: 502 })
      if (repaired) return NextResponse.json({ ok: true, queued: true, repairedRecipient: true, to })
    }
    return NextResponse.json({ ok: false, error: "message_already_queued" }, { status: 409 })
  }
  if (currentState === "sending" || currentState === "sent") {
    return NextResponse.json({ ok: false, error: "message_already_dispatched" }, { status: 409 })
  }

  const now = new Date().toISOString()
  const { data: updated, error: updateError } = await s.supabase
    .from("crm_messages")
    .update({
      status: "approved",
      approved_at: now,
      approved_reply: text,
      to_phone: to,
      send_state: "queued",
      send_error: "",
      send_via: "",
      dispatched_at: null,
      sent_at: null,
    })
    .eq("user_id", s.userId)
    .eq("id", messageId)
    .or(APPROVABLE_SEND_STATE_FILTER)
    .select("id")
    .maybeSingle()

  if (updateError) return NextResponse.json({ ok: false, error: "queue_unavailable" }, { status: 502 })
  if (updated) return NextResponse.json({ ok: true, queued: true, to })
  if (canApproveSendState(currentState)) {
    const retry = await s.supabase
      .from("crm_messages")
      .update({
        status: "approved",
        approved_at: now,
        approved_reply: text,
        to_phone: to,
        send_state: "queued",
        send_error: "",
        send_via: "",
        dispatched_at: null,
        sent_at: null,
      })
      .eq("user_id", s.userId)
      .eq("id", messageId)
      .select("id")
      .maybeSingle()
    if (!retry.error && retry.data) return NextResponse.json({ ok: true, queued: true, to })
  }

  // Another request may have won the conditional update. Confirm the actual
  // cloud state instead of guessing that this request was accepted.
  const { data: latest, error: latestError } = await s.supabase
    .from("crm_messages")
    .select("send_state, approved_reply, to_phone")
    .eq("user_id", s.userId)
    .eq("id", messageId)
    .maybeSingle()
  if (latestError) return NextResponse.json({ ok: false, error: "queue_unavailable" }, { status: 502 })
  if (
    String(latest?.send_state || "").toLowerCase() === "queued" &&
    String(latest?.approved_reply || "") === text &&
    normalizeTo(String(latest?.to_phone || "")) === to
  ) {
    return NextResponse.json({ ok: true, queued: true, alreadyQueued: true, to })
  }
  return NextResponse.json({ ok: false, error: "message_not_queueable" }, { status: 409 })
}
