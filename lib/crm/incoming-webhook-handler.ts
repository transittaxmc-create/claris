import { parseMessageForReservation } from "./parse-message.ts"
import { uniqueClientIdForPhone } from "./message-providers.ts"
import {
  normalizeCrmIncomingChannel,
  resolveCrmWebhookAccount,
  verifyCrmIncomingWebhookSignature,
} from "./incoming-webhook-security.ts"

export type IncomingWebhookResult = { status: number; body: Record<string, unknown> }
export type IncomingWebhookNotification = {
  userId: string
  messageId: string
  channel: "SMS" | "WhatsApp" | "Other"
  fromName: string
  fromPhone: string
  body: string
  isOrder: boolean
}
export type IncomingWebhookDeps = {
  secret?: string
  accountMap?: string
  createAdminClient: () => any
  nowMs?: number
  /**
   * Instant owner alert, fired by the server right after the row is written.
   * Best-effort: a failed alert never fails the webhook — the message is
   * already filed in the CRM. Returns how many devices were reached.
   */
  notify?: (notification: IncomingWebhookNotification) => Promise<{ sent: number } | void>
}

const MAX_BODY_BYTES = 64 * 1024
/** Idempotency identity for this route, stored in crm_messages.ext_source. */
export const CRM_WEBHOOK_EXT_SOURCE = "crm_webhook"

/**
 * The lane the CRM screens file a message under, in the app's own
 * vocabulary (crm_messages.lane): taxes live in the personal lane,
 * WhatsApp Business in its own, everything else is the SMS lane.
 */
function laneFor(fn: "transport" | "taxes", channel: "SMS" | "WhatsApp" | "Other"): string {
  if (fn === "taxes") return "wa_personal"
  if (channel === "WhatsApp") return "wa_business_transport"
  return "sms_transport"
}

/** Framework-independent handler; the dependency seam keeps all webhook tests fully offline. */
export async function handleCrmIncomingWebhook(request: Request, deps: IncomingWebhookDeps): Promise<IncomingWebhookResult> {
  const rawBody = await request.text().catch(() => "")
  if (!rawBody || Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
    return { status: 400, body: { error: "invalid_or_oversized_body" } }
  }
  if (!verifyCrmIncomingWebhookSignature(
    rawBody,
    request.headers.get("x-webhook-signature"),
    request.headers.get("x-webhook-timestamp"),
    deps.secret,
    deps.nowMs ?? Date.now(),
  )) return { status: 401, body: { error: "unauthorized" } }

  let body: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse(rawBody)
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { status: 400, body: { error: "invalid_json" } }
    }
    body = parsed as Record<string, unknown>
  } catch {
    return { status: 400, body: { error: "invalid_json" } }
  }

  const providerAccountId = body.providerAccountId ?? body.phoneNumberId
  const account = resolveCrmWebhookAccount(providerAccountId, deps.accountMap)
  if (!account) return { status: 403, body: { error: "provider_account_not_configured" } }

  const externalMessageId = body.externalMessageId ?? body.messageId ?? body.message_id
  if (typeof externalMessageId !== "string" || !externalMessageId.trim() || externalMessageId.length > 240) {
    return { status: 400, body: { error: "missing_provider_message_id" } }
  }
  const messageText = typeof body.body === "string" ? body.body.trim().slice(0, 10000) : ""
  const from = typeof body.from === "string" ? body.from.replace(/\D/g, "").slice(0, 20) : ""
  const fromName = typeof body.fromName === "string" ? body.fromName.trim().slice(0, 120) : ""
  const to = typeof body.to === "string" ? body.to.replace(/\D/g, "").slice(0, 20) : ""
  if (!messageText || !from) return { status: 400, body: { error: "missing_fields" } }

  const channel = normalizeCrmIncomingChannel(body.channel ?? "WhatsApp")
  if (!channel) return { status: 400, body: { error: "unsupported_channel" } }

  const supabase = deps.createAdminClient()
  if (!supabase) return { status: 503, body: { error: "crm_server_writer_not_configured" } }

  // Preflight on the columns this route actually writes. The live table
  // carries ext_source/ext_id (the app's own provider identity pair); the
  // provider_account_id/external_message_id columns an earlier design
  // waited for were never applied, which is why this route used to fail
  // closed at 409 and write nothing.
  const schema = await supabase.from("crm_messages")
    .select("id,ext_source,ext_id")
    .eq("user_id", account.userId).limit(1)
  if (schema.error) {
    return { status: 409, body: {
      error: "secure_webhook_schema_not_ready",
      detail: "The crm_messages columns this route writes are not readable. No message was written.",
    } }
  }

  const existing = await supabase.from("crm_messages").select("id")
    .eq("user_id", account.userId)
    .eq("ext_source", CRM_WEBHOOK_EXT_SOURCE)
    .eq("ext_id", externalMessageId)
    .maybeSingle()
  if (existing.error) return { status: 502, body: { error: "webhook_idempotency_check_failed" } }
  if (existing.data) return { status: 200, body: { ok: true, duplicate: true } }

  // Link the message to the client's file when the phone matches exactly
  // one client — the same rule the ZapClaw route applies. A lookup failure
  // never blocks the message itself.
  let clientId: string | null = null
  try {
    const clients = await supabase.from("crm_clients")
      .select("id,phone").eq("user_id", account.userId).not("phone", "is", null).limit(5000)
    if (!clients.error) clientId = uniqueClientIdForPhone(clients.data || [], from)
  } catch { clientId = null }

  const parsed = parseMessageForReservation(messageText)
  const isOrder = !!(parsed.pickupAddress || parsed.dropoffAddress || parsed.serviceDate)
  const nowIso = new Date(deps.nowMs ?? Date.now()).toISOString()
  const inserted = await supabase.from("crm_messages").insert({
    user_id: account.userId,
    client_id: clientId,
    reservation_id: null,
    lane: laneFor(account.fn, channel),
    fn: account.fn,
    direction: "inbound",
    channel,
    ext_source: CRM_WEBHOOK_EXT_SOURCE,
    ext_id: externalMessageId,
    from_phone: from,
    from_name: fromName || from,
    to_phone: to,
    body: messageText,
    draft_reply: "",
    approved_reply: "",
    status: "pending",
    send_state: "",
    send_error: "",
    send_via: "",
    needs_follow_up: isOrder,
    provider_status: "received",
    provider_status_at: nowIso,
    media: [],
    created_at: nowIso,
    updated_at: nowIso,
  }).select("id").single()

  if (inserted.error) {
    if (inserted.error.code === "23505") return { status: 200, body: { ok: true, duplicate: true } }
    return { status: 502, body: { error: "webhook_message_write_failed" } }
  }

  // The row is filed. Fire the instant alert from the server — no agent
  // pass, no phone bridge. A failed alert is reported, never hidden, and
  // never unmakes the filed message.
  let alert: "sent" | "failed" | "not_configured" = "not_configured"
  if (deps.notify) {
    try {
      const result = await deps.notify({
        userId: account.userId,
        messageId: String(inserted.data?.id || ""),
        channel,
        fromName: fromName || from,
        fromPhone: from,
        body: messageText,
        isOrder,
      })
      alert = !result || result.sent > 0 ? "sent" : "failed"
    } catch { alert = "failed" }
  }
  return { status: 200, body: { ok: true, duplicate: false, isOrder, alert } }
}
