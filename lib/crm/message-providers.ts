import { createHash, createHmac, timingSafeEqual } from "node:crypto"

export const CRM_PROVIDER_BODY_LIMIT = 1_000_000
const PHONE_DIGITS = /^\d{8,15}$/

export function normalizeProviderPhone(value: unknown): string {
  const digits = String(value || "").replace(/\D/g, "")
  return PHONE_DIGITS.test(digits) ? digits : ""
}

function constantTimeTextEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8")
  const right = Buffer.from(b, "utf8")
  return left.length === right.length && timingSafeEqual(left, right)
}

/** ZapClaw signs the exact raw JSON body with HMAC-SHA256, hex, prefixed sha256=. */
export function verifyZapClawSignature(rawBody: string, signature: string, secret: string): boolean {
  if (!secret || !signature || !signature.startsWith("sha256=")) return false
  const supplied = signature.slice("sha256=".length).toLowerCase()
  if (!/^[a-f0-9]{64}$/.test(supplied)) return false
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")
  return constantTimeTextEqual(expected, supplied)
}

/**
 * Twilio signs the exact configured public URL plus every form parameter,
 * sorted by parameter name. TWILIO_SMS_INBOUND_URL / TWILIO_SMS_STATUS_URL
 * must exactly match the URLs configured in Twilio Console.
 */
export function verifyTwilioFormSignature(input: {
  authToken: string
  signature: string
  configuredUrl: string
  rawBody: string
}): boolean {
  const { authToken, signature, configuredUrl, rawBody } = input
  if (!authToken || !signature || !configuredUrl) return false
  let params: URLSearchParams
  try { params = new URLSearchParams(rawBody) } catch { return false }
  const values = new Map<string, string>()
  for (const [key, value] of params.entries()) {
    if (values.has(key)) return false
    values.set(key, value)
  }
  const canonical = configuredUrl + [...values.keys()].sort().map(key => key + values.get(key)).join("")
  const expected = createHmac("sha1", authToken).update(canonical, "utf8").digest("base64")
  return constantTimeTextEqual(expected, signature)
}

export function providerEventKey(parts: Array<string | number | null | undefined>): string {
  return createHash("sha256").update(parts.map(x => String(x ?? "")).join("|")).digest("hex")
}

export function parseProviderTimestamp(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null
  const n = Number(value)
  const date = typeof value === "number" || /^\d{10,13}$/.test(String(value))
    ? new Date(String(value).length === 13 ? n : n * 1000)
    : new Date(String(value))
  return Number.isFinite(date.getTime()) ? date.toISOString() : null
}
