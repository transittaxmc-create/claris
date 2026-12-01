import { createHmac, timingSafeEqual } from "node:crypto"

export function verifyPhoneDispatchSignature(
  raw: string,
  timestamp: string,
  requestId: string,
  signature: string,
  secret: string,
  nowMs = Date.now(),
): boolean {
  if (secret.length < 32 || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) return false
  const seconds = Number(timestamp)
  if (!Number.isFinite(seconds) || Math.abs(nowMs / 1000 - seconds) > 300) return false
  const expected = createHmac("sha256", secret).update(timestamp + "." + requestId + "." + raw).digest()
  const suppliedHex = signature.replace(/^sha256=/i, "")
  if (!/^[a-f0-9]{64}$/i.test(suppliedHex)) return false
  const supplied = Buffer.from(suppliedHex, "hex")
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}
