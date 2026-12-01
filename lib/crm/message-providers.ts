import { createHash, createHmac, timingSafeEqual } from "node:crypto"

export const CRM_PROVIDER_BODY_LIMIT = 1_000_000
const PHONE_DIGITS = /^\d{8,15}$/

export function normalizeProviderPhone(value: unknown): string {
  const digits = String(value || "").replace(/\D/g, "")
  return PHONE_DIGITS.test(digits) ? digits : ""
}

export function uniqueClientIdForPhone(rows: Array<{ id: string; phone?: string | null }>, phone: unknown): string | null {
  const digits = normalizeProviderPhone(phone)
  if (!digits) return null
  const keys = new Set([digits, ...(digits.length === 10 ? ["1" + digits] : digits.length === 11 && digits.startsWith("1") ? [digits.slice(1)] : [])])
  const matches = rows.filter(row => {
    const candidate = normalizeProviderPhone(row.phone)
    if (!candidate) return false
    const candidateKeys = [candidate, ...(candidate.length === 10 ? ["1" + candidate] : candidate.length === 11 && candidate.startsWith("1") ? [candidate.slice(1)] : [])]
    return candidateKeys.some(key => keys.has(key))
  })
  return matches.length === 1 ? matches[0].id : null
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
