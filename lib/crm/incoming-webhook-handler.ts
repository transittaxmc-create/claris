import { parseMessageForReservation } from "./parse-message.ts"
import {
  normalizeCrmIncomingChannel,
  resolveCrmWebhookAccount,
  verifyCrmIncomingWebhookSignature,
} from "./incoming-webhook-security.ts"

export type IncomingWebhookResult = { status: number; body: Record<string, unknown> }
export type IncomingWebhookDeps = {
  secret?: string
  accountMap?: string
  createAdminClient: () => any
  nowMs?: number
}

const MAX_BODY_BYTES = 64 * 1024

/** Framework-independent handler so the complete security/write path is testable without a live database. */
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
  const from = typeof body.from === "string" ? body.from.replace(/\\D/g, "").slice(0, 20) : ""
  const fromName = typeof body.fromName === "string" ? body.fromName.trim().slice(0, 120) : ""
  if (!messageText || !from) return { status: 400, body: { error: "missing_fields" } }

  const channel = normalizeCrmIncomingChannel(body.channel ?? "WhatsApp")
  if (!channel) return { status: 400, body: { error: "unsupported_channel" } }

  const supabase = deps.createAdminClient()
  if (!supabase) return { status: 503, body: { error: "crm_server_writer_not_configured" } }

  const schema = await supabase.from("crm_messages")
    .select("id,lane,fn,direction,provider_account_id,external_message_id")
    .eq("user_id", account.userId).limit(1)
  if (schema.error) {
    return { status: 409, body: {
      error: "secure_webhook_schema_not_ready",
      detail: "The secure provider-account and idempotency schema is not applied. No message was written.",
    } }
  }

  const existing = await supabase.from("crm_messages").select("id")
    .eq("user_id", account.userId)
    .eq("provider_account_id", String(providerAccountId))
    .eq("external_message_id", externalMessageId)
    .maybeSingle()
  if (existing.error) return { status: 502, body: { error: "webhook_idempotency_check_failed" } }
  if (existing.data) return { status: 200, body: { ok: true, duplicate: true } }

  const parsed = parseMessageForReservation(messageText)
  const isOrder = !!(parsed.pickupAddress || parsed.dropoffAddress || parsed.serviceDate)
  const inserted = await supabase.from("crm_messages").insert({
    user_id: account.userId,
    lane: account.lane,
    fn: account.fn,
    direction: "inbound",
    provider_account_id: String(providerAccountId),
    external_message_id: externalMessageId,
    channel,
    from_phone: from,
    from_name: fromName || from,
    body: messageText,
    status: "pending",
    needs_follow_up: isOrder,
  }).select("id").single()

  if (inserted.error) {
    if (inserted.error.code === "23505") return { status: 200, body: { ok: true, duplicate: true } }
    return { status: 502, body: { error: "webhook_message_write_failed" } }
  }
  return { status: 200, body: { ok: true, duplicate: false, isOrder } }
}
