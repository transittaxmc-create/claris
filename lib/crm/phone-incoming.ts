import { normalizeProviderPhone, parseProviderTimestamp } from "./message-providers.ts"

const EXTERNAL_ID = /^[A-Za-z0-9._:-]{1,200}$/
const ALLOWED_FIELDS = new Set([
  "action", "deviceId", "externalMessageId", "messageId",
  "fromPhone", "from", "toPhone", "to", "fromName",
  "text", "body", "receivedAt", "media",
])

export type MusePhoneInboundMessage = {
  messageId: string
  fromPhone: string
  toPhone: string
  fromName: string
  body: string
  receivedAt: string | null
  deviceId: string
  hasMedia: boolean
}

/**
 * Strictly validates the established Samsung/Muse action=inbound contract.
 * The phone cannot choose an owner, CRM client, lane, channel, direction or
 * delivery state; those are assigned by the server-side dispatch route.
 */
export function parseMusePhoneInbound(value: unknown): MusePhoneInboundMessage | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const input = value as Record<string, unknown>
  if (Object.keys(input).some((key) => !ALLOWED_FIELDS.has(key))) return null
  if (input.action !== "inbound") return null

  const messageId = String(input.externalMessageId || input.messageId || "").trim()
  const fromPhone = normalizeProviderPhone(input.fromPhone ?? input.from)
  const toPhone = normalizeProviderPhone(input.toPhone ?? input.to)
  const body = typeof (input.text ?? input.body) === "string"
    ? String(input.text ?? input.body).trim()
    : ""
  const fromName = typeof input.fromName === "string"
    ? input.fromName.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 120)
    : ""
  const deviceId = typeof input.deviceId === "string"
    ? input.deviceId.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 100)
    : ""
  const receivedAt = input.receivedAt == null || input.receivedAt === ""
    ? null
    : parseProviderTimestamp(input.receivedAt)
  const hasMedia = Array.isArray(input.media) && input.media.length > 0

  if (!EXTERNAL_ID.test(messageId) || !fromPhone || !toPhone || !body || body.length > 4096 || !deviceId) return null
  if (input.receivedAt != null && input.receivedAt !== "" && !receivedAt) return null
  if (input.media != null && !Array.isArray(input.media)) return null

  return { messageId, fromPhone, toPhone, fromName, body, receivedAt, deviceId, hasMedia }
}
