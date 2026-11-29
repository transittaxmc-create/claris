import { createHmac, timingSafeEqual } from "node:crypto"

type ReservationScanTokenPayload = {
  userId: string
  issuedAt: number
  bookings: unknown[]
}

function signingKey(secret: string): Buffer {
  return createHmac("sha256", secret).update("copiloto-v7:reservation-scan-token:v1").digest()
}

export function signReservationScanResult(
  userId: string,
  bookings: unknown[],
  secret: string,
  issuedAt = Date.now(),
): string {
  const payload: ReservationScanTokenPayload = { userId, issuedAt, bookings }
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")
  const signature = createHmac("sha256", signingKey(secret)).update(encoded).digest("base64url")
  return encoded + "." + signature
}

/** Verifies the immutable extraction snapshot against a short-lived,
 * user-bound HMAC token before the owner-reviewed values are persisted. */
export function verifyReservationScanToken(
  token: string,
  userId: string,
  secret: string,
  bookingIndex: number,
  now = Date.now(),
  maxAgeMs = 30 * 60 * 1000,
): Record<string, unknown> | null {
  if (!token || token.length > 512_000 || !userId || !secret || !Number.isInteger(bookingIndex) || bookingIndex < 0) return null
  const parts = token.split(".")
  if (parts.length !== 2) return null
  const [encoded, supplied] = parts
  if (!/^[A-Za-z0-9_-]+$/.test(encoded) || !/^[A-Za-z0-9_-]{43}$/.test(supplied)) return null
  const expected = createHmac("sha256", signingKey(secret)).update(encoded).digest()
  let actual: Buffer
  try { actual = Buffer.from(supplied, "base64url") } catch { return null }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null
  let payload: ReservationScanTokenPayload
  try { payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as ReservationScanTokenPayload } catch { return null }
  if (payload.userId !== userId || !Number.isFinite(payload.issuedAt) || payload.issuedAt > now || now - payload.issuedAt > maxAgeMs) return null
  if (!Array.isArray(payload.bookings) || bookingIndex >= payload.bookings.length) return null
  const booking = payload.bookings[bookingIndex]
  return booking && typeof booking === "object" && !Array.isArray(booking) ? booking as Record<string, unknown> : null
}
