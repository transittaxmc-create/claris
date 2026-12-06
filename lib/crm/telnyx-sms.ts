import { createPublicKey, verify } from "node:crypto"

const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex")

function loadTelnyxPublicKey(value: string) {
  const key = value.trim()
  if (key.includes("BEGIN PUBLIC KEY")) return createPublicKey(key)
  const decoded = Buffer.from(key, "base64")
  const der = decoded.length === 32 ? Buffer.concat([ED25519_SPKI_PREFIX, decoded]) : decoded
  return createPublicKey({ key: der, format: "der", type: "spki" })
}

export function verifyTelnyxWebhook(rawBody: string, signature: string, timestamp: string, publicKey: string, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  if (!rawBody || !signature || !timestamp || !publicKey || !/^\d{10}$/.test(timestamp)) return false
  if (Math.abs(nowSeconds - Number(timestamp)) > 300) return false
  try {
    const bytes = Buffer.from(signature, "base64")
    return bytes.length === 64 && verify(null, Buffer.from(timestamp + "|" + rawBody, "utf8"), loadTelnyxPublicKey(publicKey), bytes)
  } catch { return false }
}
export function normalizeTelnyxPhone(value: unknown): string {
  let digits = String(value || "").replace(/\D/g, "")
  // CRM phone inputs may be stored as 10-digit US national numbers.
  // Telnyx requires E.164; canonicalize those to the NANP country code.
  if (digits.length === 10) digits = "1" + digits
  return /^\d{8,15}$/.test(digits) && !digits.startsWith("0") ? digits : ""
}

export function telnyxE164(value: unknown): string {
  const digits = normalizeTelnyxPhone(value)
  return digits ? "+" + digits : ""
}
export function telnyxEventKey(eventId: unknown): string {
  const id = String(eventId || "").trim()
  return id && id.length <= 200 ? "telnyx:" + id : ""
}
export function telnyxStatus(value: unknown): string {
  return String(value || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 60)
}
