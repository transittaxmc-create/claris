import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { parseMessageForReservation } from "@/lib/crm/parse-message"
import {
  normalizeCrmIncomingChannel,
  resolveCrmWebhookAccount,
  verifyCrmIncomingWebhookSignature,
} from "@/lib/crm/incoming-webhook-security"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const MAX_BODY_BYTES = 64 * 1024

/**
 * Secure inbound CRM webhook.
 *
 * Required server-only configuration:
 * - CRM_WEBHOOK_SIGNING_SECRET (32+ characters)
 * - CRM_WEBHOOK_ACCOUNT_MAP (JSON keyed by exact provider account ID)
 * - CRM_SUPABASE_SERVICE_ROLE_KEY (CRM project only)
 *
 * Headers: x-webhook-timestamp (Unix seconds), x-webhook-signature
 * (sha256=<HMAC-SHA256(timestamp + "." + exact raw body)>).
 *
 * The database write is deliberately fail-closed until the separately
 * approved CRM schema change provides lane/provider identity and the
 * owner-scoped unique idempotency key. This route never uses anon INSERT.
 */
export async function POST(request: Request) {
  const rawBody = await request.text().catch(() => "")
  if (!rawBody || Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "invalid_or_oversized_body" }, { status: 400 })
  }

  const secret = process.env.CRM_WEBHOOK_SIGNING_SECRET || ""
  const timestamp = request.headers.get("x-webhook-timestamp")
  const signature = request.headers.get("x-webhook-signature")
  if (!verifyCrmIncomingWebhookSignature(rawBody, signature, timestamp, secret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  let body: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse(rawBody)
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "invalid_json" }, { status: 400 })
    }
    body = parsed as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 })
  }

  const providerAccountId = body.providerAccountId ?? body.phoneNumberId
  const account = resolveCrmWebhookAccount(providerAccountId, process.env.CRM_WEBHOOK_ACCOUNT_MAP)
  if (!account) {
    return NextResponse.json({ error: "provider_account_not_configured" }, { status: 403 })
  }

  const externalMessageId = body.externalMessageId ?? body.messageId ?? body.message_id
  if (typeof externalMessageId !== "string" || !externalMessageId.trim() || externalMessageId.length > 240) {
    return NextResponse.json({ error: "missing_provider_message_id" }, { status: 400 })
  }
  const text = typeof body.body === "string" ? body.body.trim().slice(0, 10000) : ""
  const from = typeof body.from === "string" ? body.from.replace(/\D/g, "").slice(0, 20) : ""
  const fromName = typeof body.fromName === "string" ? body.fromName.trim().slice(0, 120) : ""
  if (!text || !from) return NextResponse.json({ error: "missing_fields" }, { status: 400 })

  const channel = normalizeCrmIncomingChannel(body.channel ?? "WhatsApp")
  if (!channel) return NextResponse.json({ error: "unsupported_channel" }, { status: 400 })

  const supabase = crmSupabaseAdmin()
  if (!supabase) return NextResponse.json({ error: "crm_server_writer_not_configured" }, { status: 503 })

  // Fail closed until the independent, reviewed CRM schema change is applied.
  // It supplies the lane, provider-account identity and durable unique event key.
  const schema = await supabase.from("crm_messages")
    .select("id,lane,fn,direction,provider_account_id,external_message_id")
    .eq("user_id", account.userId).limit(1)
  if (schema.error) {
    return NextResponse.json({
      error: "secure_webhook_schema_not_ready",
      detail: "The secure provider-account and idempotency schema is not applied. No message was written.",
    }, { status: 409 })
  }

  const existing = await supabase.from("crm_messages").select("id")
    .eq("user_id", account.userId)
    .eq("provider_account_id", String(providerAccountId))
    .eq("external_message_id", externalMessageId)
    .maybeSingle()
  if (existing.error) return NextResponse.json({ error: "webhook_idempotency_check_failed" }, { status: 502 })
  if (existing.data) return NextResponse.json({ ok: true, duplicate: true })

  const parsed = parseMessageForReservation(text)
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
    body: text,
    status: "pending",
    needs_follow_up: isOrder,
  }).select("id").single()

  if (inserted.error) {
    if (inserted.error.code === "23505") {
      return NextResponse.json({ ok: true, duplicate: true })
    }
    return NextResponse.json({ error: "webhook_message_write_failed" }, { status: 502 })
  }

  return NextResponse.json({ ok: true, duplicate: false, isOrder })
}
