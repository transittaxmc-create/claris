import { createHmac, timingSafeEqual } from "node:crypto"

export type PhoneDispatchSignatureInput = {
  secret: string
  timestamp: string
  signature: string
  rawBody: string
  nowMs?: number
  maxSkewMs?: number
}

/**
 * Muse/Amani request authentication contract:
 * X-CRM-Dispatch-Timestamp = Unix seconds
 * X-CRM-Dispatch-Signature = hex(HMAC-SHA256(secret, timestamp + "." + rawBody))
 */
export function createPhoneDispatchSignature(secret: string, timestamp: string, rawBody: string): string {
  return createHmac("sha256", secret).update(timestamp + "." + rawBody, "utf8").digest("hex")
}

export function verifyPhoneDispatchSignature(input: PhoneDispatchSignatureInput): boolean {
  const { secret, timestamp, signature, rawBody } = input
  if (!secret || secret.length < 32 || !/^\d{10,13}$/.test(timestamp) || !/^[a-f0-9]{64}$/i.test(signature)) return false
  const parsed = Number(timestamp)
  const timestampMs = timestamp.length === 13 ? parsed : parsed * 1000
  const nowMs = input.nowMs ?? Date.now()
  const maxSkewMs = input.maxSkewMs ?? 5 * 60 * 1000
  if (!Number.isFinite(timestampMs) || Math.abs(nowMs - timestampMs) > maxSkewMs) return false
  const expected = Buffer.from(createPhoneDispatchSignature(secret, timestamp, rawBody), "hex")
  const supplied = Buffer.from(signature, "hex")
  return expected.length === supplied.length && timingSafeEqual(expected, supplied)
}
