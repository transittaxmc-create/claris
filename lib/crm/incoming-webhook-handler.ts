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

  const keyword = messageText.trim().toUpperCase()
  if (["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"].includes(keyword) && channel !== "Other") {
    const now = new Date(deps.nowMs ?? Date.now()).toISOString()
    const { error: preferenceError } = await supabase.from("crm_message_contact_preferences").upsert({
      user_id: account.userId,
      phone: from,
      ...(channel === "SMS"
        ? { sms_consent_status: "opted_out", sms_opted_out_at: now, sms_consent_source: "crm_webhook_keyword", sms_consent_evidence: keyword }
        : { whatsapp_consent_status: "opted_out", whatsapp_opted_out_at: now, whatsapp_consent_source: "crm_webhook_keyword", whatsapp_consent_evidence: keyword }),
      updated_at: now,
    }, { onConflict: "user_id,phone" })
    if (preferenceError) return { status: 503, body: { error: "inbound_opt_out_persist_failed" } }
  }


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

  const nowIso = new Date(deps.nowMs ?? Date.now()).toISOString()
  const inserted = await supabase.from("crm_messages").insert({
    user_id: account.userId,
    client_id: null,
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
    needs_follow_up: false,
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

  return { status: 200, body: { ok: true, quarantined: true, duplicate: false } }
}
