import { createHmac, timingSafeEqual } from "node:crypto"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const SIGNATURE = /^sha256=[0-9a-f]{64}$/i
export const CRM_WEBHOOK_MAX_CLOCK_SKEW_MS = 5 * 60 * 1000

export type CrmWebhookAccount = {
  userId: string
  lane: "transport_reservations" | "taxes"
  fn: "transport" | "tax_preparation"
}

/**
 * Verify a timestamp-bound HMAC over the exact raw request body.
 * Header format: x-webhook-timestamp (Unix seconds) and
 * x-webhook-signature: sha256=<hex HMAC-SHA256(timestamp + "." + rawBody)>.
 */
export function verifyCrmIncomingWebhookSignature(
  rawBody: string | Uint8Array,
  signature: string | null | undefined,
  timestamp: string | null | undefined,
  secret: string | null | undefined,
  nowMs = Date.now(),
  maxClockSkewMs = CRM_WEBHOOK_MAX_CLOCK_SKEW_MS,
): boolean {
  if (!secret || secret.length < 32 || !signature || !SIGNATURE.test(signature)) return false
  if (!timestamp || !/^\d{10}$/.test(timestamp)) return false
  const timestampMs = Number(timestamp) * 1000
  if (!Number.isSafeInteger(timestampMs) || Math.abs(nowMs - timestampMs) > maxClockSkewMs) return false
  const expected = Buffer.from(
    "sha256=" + createHmac("sha256", secret).update(timestamp + ".").update(rawBody).digest("hex"),
    "utf8",
  )
  const received = Buffer.from(signature, "utf8")
  return received.length === expected.length && timingSafeEqual(received, expected)
}

/**
 * Resolve a provider account to one explicit CRM owner and business lane.
 * Configuration is server-only JSON keyed by the exact provider account ID
 * (WhatsApp phone_number_id for WhatsApp). No owner is inferred from payload.
 */
export function resolveCrmWebhookAccount(
  providerAccountId: unknown,
  rawConfiguration: string | null | undefined,
): CrmWebhookAccount | null {
  if (typeof providerAccountId !== "string" || !providerAccountId.trim() || providerAccountId.length > 200) return null
  if (!rawConfiguration) return null
  let configuration: unknown
  try { configuration = JSON.parse(rawConfiguration) } catch { return null }
  if (!configuration || typeof configuration !== "object" || Array.isArray(configuration)) return null
  const entry = (configuration as Record<string, unknown>)[providerAccountId]
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null
  const value = entry as Record<string, unknown>
  if (typeof value.userId !== "string" || !UUID.test(value.userId)) return null
  if (value.lane === "transport") return { userId: value.userId, lane: "transport_reservations", fn: "transport" }
  if (value.lane === "tax") return { userId: value.userId, lane: "taxes", fn: "tax_preparation" }
  return null
}

/** Stable allow-list for inbound message channels; unknown values fail closed. */
export function normalizeCrmIncomingChannel(value: unknown): "SMS" | "WhatsApp" | "Other" | null {
  if (typeof value !== "string") return "SMS"
  const channel = value.trim()
  if (["sms", "SMS"].includes(channel)) return "SMS"
  if (["wa1", "wa2", "WhatsApp", "whatsapp"].includes(channel)) return "WhatsApp"
  if (channel === "Other") return "Other"
  return null
}
