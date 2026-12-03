import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { isMessageRecipientAllowedInMode, isProtectedCrmRecipient, normalizeProviderPhone } from "@/lib/crm/message-providers"
import { APPROVABLE_SEND_STATE_FILTER, canApproveSendState } from "@/lib/crm/message-flow"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

async function requireSession() {
  const supabase = await crmSupabaseServer()
  if (!supabase) return { error: NextResponse.json({ ok: false, error: "crm_cloud_not_configured" }, { status: 503 }) }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return { error: NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 }) }
  return { supabase, userId }
}

/**
 * Persist the owner's approval without attempting to queue or dispatch.
 * This matters when a message has no dialable phone yet: the approval and
 * reply must survive a device refresh even though no SMS can be queued.
 * Queue state and recipient snapshot remain server-owned by /api/crm/send.
 */
export async function POST(req: Request) {
  const session = await requireSession()
  if ("error" in session) return session.error

  let body: { messageId?: string; reply?: string } | null = null
  try { body = await req.json() as { messageId?: string; reply?: string } } catch {}
  const messageId = String(body?.messageId || "").trim()
  const reply = String(body?.reply || "").trim()
  if (!messageId) return NextResponse.json({ ok: false, error: "missing_message" }, { status: 400 })
  if (!reply) return NextResponse.json({ ok: false, error: "empty_reply" }, { status: 400 })
  if (reply.length > 1600) return NextResponse.json({ ok: false, error: "text_too_long" }, { status: 400 })

  const { data: row, error: readError } = await session.supabase
    .from("crm_messages")
    .select("id, send_state, approved_reply, client_id, to_phone, from_phone")
    .eq("user_id", session.userId)
    .eq("id", messageId)
    .maybeSingle()
  if (readError) {
    // PR #107 §B: log the real PostgREST/Postgres code server-side
    // (schema code only — never message content or credentials) and
    // return it so the UI can show the concrete reason instead of a
    // generic failure that revalidation then erases.
    console.error("[crm/messages/approve] row read failed", { op: "approve.select", code: readError.code || null })
    return NextResponse.json({ ok: false, error: "approval_unavailable", pgCode: readError.code || undefined }, { status: 502 })
  }
  if (!row) return NextResponse.json({ ok: false, error: "message_not_in_cloud" }, { status: 404 })

  let protectedRecipient = false
  const recipientPhone = normalizeProviderPhone(row.to_phone || row.from_phone)
  try {
    protectedRecipient = await isProtectedCrmRecipient(session.supabase, session.userId, row.client_id, recipientPhone)
  } catch {
    return NextResponse.json({ ok: false, error: "recipient_policy_lookup_failed" }, { status: 503 })
  }
  if (protectedRecipient) return NextResponse.json({ ok: false, error: "protected_recipient_requires_specific_approval" }, { status: 403 })
  if (recipientPhone && !isMessageRecipientAllowedInMode(recipientPhone)) {
    return NextResponse.json({ ok: false, error: "test_recipient_not_allowlisted" }, { status: 403 })
  }

  const state = String(row.send_state || "").toLowerCase()
  if (state === "sending" || state === "sent") {
    return NextResponse.json({ ok: false, error: "message_already_dispatched" }, { status: 409 })
  }
  if (state === "queued") {
    if (String(row.approved_reply || "") === reply) {
      return NextResponse.json({ ok: true, approved: true, alreadyApproved: true })
    }
    return NextResponse.json({ ok: false, error: "message_already_queued" }, { status: 409 })
  }

  const now = new Date().toISOString()
  const { data: updated, error: updateError } = await session.supabase
    .from("crm_messages")
    .update({ status: "approved", approved_at: now, approved_reply: reply })
    .eq("user_id", session.userId)
    .eq("id", messageId)
    .or(APPROVABLE_SEND_STATE_FILTER)
    .select("id")
    .maybeSingle()
  if (updateError) {
    console.error("[crm/messages/approve] approval update failed", { op: "approve.update", code: updateError.code || null })
    return NextResponse.json({ ok: false, error: "approval_unavailable", pgCode: updateError.code || undefined }, { status: 502 })
  }
  if (updated) return NextResponse.json({ ok: true, approved: true })
  if (canApproveSendState(row.send_state)) {
    const retry = await session.supabase
      .from("crm_messages")
      .update({ status: "approved", approved_at: now, approved_reply: reply })
      .eq("user_id", session.userId)
      .eq("id", messageId)
      .select("id")
      .maybeSingle()
    if (retry.error) {
      // Log and fall through to the final re-read, as before: it may
      // still recognize an identical queue winner instead of failing.
      console.error("[crm/messages/approve] approval retry failed", { op: "approve.update_retry", code: retry.error.code || null })
    }
    if (!retry.error && retry.data) return NextResponse.json({ ok: true, approved: true })
  }

  const { data: latest, error: latestError } = await session.supabase
    .from("crm_messages")
    .select("send_state, approved_reply")
    .eq("user_id", session.userId)
    .eq("id", messageId)
    .maybeSingle()
  if (latestError) {
    console.error("[crm/messages/approve] final re-read failed", { op: "approve.reread", code: latestError.code || null })
    return NextResponse.json({ ok: false, error: "approval_unavailable", pgCode: latestError.code || undefined }, { status: 502 })
  }
  if (String(latest?.send_state || "").toLowerCase() === "queued" && String(latest?.approved_reply || "") === reply) {
    return NextResponse.json({ ok: true, approved: true, alreadyApproved: true })
  }
  return NextResponse.json({ ok: false, error: "message_not_approvable" }, { status: 409 })
}
