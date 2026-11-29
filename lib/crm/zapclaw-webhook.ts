import { createHmac, timingSafeEqual } from "node:crypto"

export type ZapClawMessageEvent = {
  event: "message.received" | "message.echo"
  direction: "inbound" | "outbound"
  messageId: string
  contactId: string | null
  contactPhone: string | null
  contactName: string | null
  messageType: string
  text: string | null
  mediaUrl: string | null
  providerTimestamp: string | null
  sequence: number | null
  phoneNumberId: string | null
  businessPhone: string | null
  chatId: string | null
  chatName: string | null
  chatType: string | null
}

export type ZapClawStatusEvent = {
  event: "message.status"
  messageId: string
  status: string
  recipientId: string | null
  providerTimestamp: string | null
  errors: unknown[]
  phoneNumberId: string | null
}

export type ZapClawAccountEvent = {
  event: string
  timestamp: string | null
  phoneNumberId: string | null
  data: Record<string, unknown>
}

export type ZapClawParsedEvent =
  | { kind: "message"; value: ZapClawMessageEvent }
  | { kind: "status"; value: ZapClawStatusEvent }
  | { kind: "account"; value: ZapClawAccountEvent }
  | { kind: "unsupported"; event: string | null }

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

function text(value: unknown, max = 4096): string | null {
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, max)
    : null
}

function mediaUrl(data: Record<string, unknown>): string | null {
  for (const key of ["image", "video", "audio", "document", "sticker"]) {
    const media = asRecord(data[key])
    const url = text(media?.media_url, 2000)
    if (url) return url
  }
  return null
}

/** Verify ZapClaw's HMAC-SHA256 over the exact raw HTTP body. */
export function verifyZapClawSignature(
  rawBody: string | Uint8Array,
  signature: string | null | undefined,
  secret: string | null | undefined,
): boolean {
  if (!secret || secret.length < 16 || !signature || !signature.startsWith("sha256=")) return false
  const expected = Buffer.from(
    "sha256=" + createHmac("sha256", secret).update(rawBody).digest("hex"),
    "utf8",
  )
  const received = Buffer.from(signature, "utf8")
  return received.length === expected.length && timingSafeEqual(received, expected)
}

/**
 * Parse only the event fields Copiloto needs. Provider payloads are untrusted
 * input; this helper never creates CRM rows or triggers outbound messages.
 */
export function parseZapClawWebhook(rawBody: string): ZapClawParsedEvent | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawBody)
  } catch {
    return null
  }
  const root = asRecord(parsed)
  if (!root) return null
  const event = text(root.event, 120)
  const data = asRecord(root.data)
  const account = asRecord(root.account)
  if (!event || !data) return null

  if (event === "message.received" || event === "message.echo") {
    const messageId = text(data.message_id, 240)
    if (!messageId) return null
    const direction = event === "message.received" ? "inbound" : "outbound"
    const contactPhone = text(direction === "inbound" ? data.from : data.to, 80)
    const textObject = asRecord(data.text)
    const image = asRecord(data.image)
    const video = asRecord(data.video)
    const document = asRecord(data.document)
    const caption = text(image?.caption ?? video?.caption ?? document?.caption, 4096)
    const sequence = root.sequence
    return {
      kind: "message",
      value: {
        event,
        direction,
        messageId,
        contactId: text(data.user_id, 180),
        contactPhone,
        contactName: text(data.contact_name, 120),
        messageType: text(data.type, 80) || "unknown",
        text: text(textObject?.body, 4096) || caption,
        mediaUrl: mediaUrl(data),
        providerTimestamp: text(data.timestamp, 40) || text(root.timestamp, 40),
        sequence: typeof sequence === "number" && Number.isSafeInteger(sequence) && sequence >= 0 ? sequence : null,
        phoneNumberId: text(account?.phone_number_id, 120),
        businessPhone: text(account?.display_phone_number, 80),
        chatId: text(data.chat_id ?? data.conversation_id ?? data.thread_id, 240),
        chatName: text(data.chat_name ?? data.conversation_name, 160),
        chatType: text(data.chat_type ?? (data.is_group === true ? "group" : data.is_group === false ? "direct" : null), 40),
      },
    }
  }

  if (event === "message.status") {
    const messageId = text(data.message_id, 240)
    const status = text(data.status, 80)
    if (!messageId || !status) return null
    return {
      kind: "status",
      value: {
        event,
        messageId,
        status,
        recipientId: text(data.recipient_id, 180),
        providerTimestamp: text(data.timestamp, 40) || text(root.timestamp, 40),
        errors: Array.isArray(data.errors) ? data.errors.slice(0, 10) : [],
        phoneNumberId: text(account?.phone_number_id, 120),
      },
    }
  }

  if (event.startsWith("account.")) {
    return {
      kind: "account",
      value: {
        event,
        timestamp: text(root.timestamp, 40),
        phoneNumberId: text(account?.phone_number_id, 120),
        data,
      },
    }
  }

  return { kind: "unsupported", event }
}
