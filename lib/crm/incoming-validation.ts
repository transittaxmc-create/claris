export const MAX_INCOMING_BODY_BYTES = 16 * 1024
export const MAX_INCOMING_MESSAGE_CHARS = 4000
export const MAX_INCOMING_NAME_CHARS = 120

export type IncomingSmsPayload = {
  from: string
  fromName?: string
  body: string
}

export function parseIncomingSmsPayload(value: unknown): IncomingSmsPayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const input = value as Record<string, unknown>
  const allowed = new Set(["channel", "from", "fromName", "body"])
  if (Object.keys(input).some((key) => !allowed.has(key))) return null

  if (input.channel !== undefined &&
      (typeof input.channel !== "string" || input.channel.trim().toLowerCase() !== "sms")) return null
  if (typeof input.from !== "string" || typeof input.body !== "string") return null
  if (input.fromName !== undefined && typeof input.fromName !== "string") return null

  const digits = input.from.replace(/\D/g, "")
  if (!(digits.length === 10 || (digits.length === 11 && digits.startsWith("1")))) return null

  const body = input.body.trim()
  const fromName = typeof input.fromName === "string" ? input.fromName.trim() : ""
  if (!body || body.length > MAX_INCOMING_MESSAGE_CHARS) return null
  if (fromName.length > MAX_INCOMING_NAME_CHARS) return null

  return {
    from: digits,
    fromName: fromName || digits,
    body,
  }
}
