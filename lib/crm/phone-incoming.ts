import { normalizeProviderPhone, parseProviderTimestamp } from "./message-providers.ts"

const EXTERNAL_ID = /^[A-Za-z0-9._:-]{1,200}$/
const ALLOWED_FIELDS = new Set(["messageId", "from", "fromName", "body", "receivedAt", "deviceId"])

export type MusePhoneInboundMessage = {
  messageId: string
  fromPhone: string
  fromName: string
  body: string
  receivedAt: string | null
  deviceId: string
}

/**
 * Strictly validates one SMS captured by the paired Samsung/Muse device.
 * Owner, direction, channel and lane are deliberately not accepted from the
 * phone payload; the server supplies those values.
 */
export function parseMusePhoneInbound(value: unknown): MusePhoneInboundMessage | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const input = value as Record<string, unknown>
  if (Object.keys(input).some((key) => !ALLOWED_FIELDS.has(key))) return null

  const messageId = String(input.messageId || "").trim()
  const fromPhone = normalizeProviderPhone(input.from)
  const body = typeof input.body === "string" ? input.body.trim() : ""
  const fromName = typeof input.fromName === "string"
    ? input.fromName.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 120)
    : ""
  const deviceId = typeof input.deviceId === "string"
    ? input.deviceId.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 100)
    : ""
  const receivedAt = input.receivedAt == null || input.receivedAt === ""
    ? null
    : parseProviderTimestamp(input.receivedAt)

  if (!EXTERNAL_ID.test(messageId) || !fromPhone || !body || body.length > 4096) return null
  if (input.receivedAt != null && input.receivedAt !== "" && !receivedAt) return null

  return { messageId, fromPhone, fromName, body, receivedAt, deviceId }
}
