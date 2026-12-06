import { resolveWhatsAppBusinessLane, type WhatsAppSenderLaneMapping } from "./whatsapp-lane-routing.ts"
import { resolveTransportWhatsAppChat, type TransportWhatsAppChatMapping } from "./whatsapp-chat-routing.ts"

export type ZapClawMessageRouting = {
  status: "mapped" | "needs_review"
  reason: string
  business: "taxes" | "transport" | "unknown"
  lane: "wa_business_transport" | "wa_personal"
  fn: "transport" | "taxes" | "work_groups" | ""
  transportCustomerInbox: boolean
  storeMediaInTransport: boolean
  parseReservation: boolean
}

/** Return true only for an exact provider sender ID explicitly configured by the owner. */
export function isConfiguredZapClawSender(phoneNumberId: unknown, mappings: readonly WhatsAppSenderLaneMapping[]): boolean {
  const id = typeof phoneNumberId === "string" ? phoneNumberId.trim() : ""
  return !!id && mappings.some((mapping) => mapping.phoneNumberId === id)
}

/** Parse exact WhatsApp Business phone_number_id -> business-lane mappings from server-only JSON. */
export function parseZapClawSenderMappings(raw: string | undefined, legacyTransportPhoneId?: string): WhatsAppSenderLaneMapping[] {
  if (raw?.trim()) {
    try {
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return parsed.flatMap((item): WhatsAppSenderLaneMapping[] => {
        if (!item || typeof item !== "object") return []
        const value = item as Record<string, unknown>
        if (typeof value.phoneNumberId !== "string" || !value.phoneNumberId.trim()) return []
        if (value.lane !== "taxes" && value.lane !== "transport_reservations") return []
        return [{ phoneNumberId: value.phoneNumberId.trim().slice(0, 120), lane: value.lane }]
      })
    } catch { return [] }
  }
  const legacy = String(legacyTransportPhoneId || "").trim()
  return legacy ? [{ phoneNumberId: legacy.slice(0, 120), lane: "transport_reservations" }] : []
}

/** Parse exact Transport chat IDs; unknown chats are deliberately quarantined. */
export function parseZapClawTransportChatMappings(raw: string | undefined): TransportWhatsAppChatMapping[] {
  if (!raw?.trim()) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap((item): TransportWhatsAppChatMapping[] => {
      if (!item || typeof item !== "object") return []
      const value = item as Record<string, unknown>
      if (typeof value.chatId !== "string" || !value.chatId.trim()) return []
      if (value.purpose !== "job_broadcast" && value.purpose !== "customer_inbox") return []
      return [{
        chatId: value.chatId.trim().slice(0, 240),
        purpose: value.purpose,
        enabled: value.enabled !== false,
      }]
    })
  } catch { return [] }
}

/**
 * Route only from trusted server-side sender/chat registries.
 * Tax never receives a Transport client/reservation link. Unknown sender/chat
 * identities go to the existing quarantine view (wa_personal + empty fn).
 */
export function resolveZapClawMessageRouting(
  phoneNumberId: unknown,
  chatId: unknown,
  senderMappings: readonly WhatsAppSenderLaneMapping[],
  chatMappings: readonly TransportWhatsAppChatMapping[],
): ZapClawMessageRouting {
  const sender = resolveWhatsAppBusinessLane(phoneNumberId, senderMappings)
  if (sender.status !== "mapped") {
    return {
      status: "needs_review", reason: sender.reason, business: "unknown",
      lane: "wa_personal", fn: "", transportCustomerInbox: false,
      storeMediaInTransport: false, parseReservation: false,
    }
  }
  if (sender.lane === "taxes") {
    return {
      status: "mapped", reason: "", business: "taxes",
      lane: "wa_personal", fn: "taxes", transportCustomerInbox: false,
      storeMediaInTransport: false, parseReservation: false,
    }
  }
  const chat = resolveTransportWhatsAppChat(chatId, chatMappings)
  if (chat.status !== "mapped") {
    return {
      status: "needs_review", reason: chat.reason, business: "unknown",
      lane: "wa_personal", fn: "", transportCustomerInbox: false,
      storeMediaInTransport: false, parseReservation: false,
    }
  }
  if (chat.purpose === "job_broadcast") {
    return {
      status: "mapped", reason: "", business: "transport",
      lane: "wa_personal", fn: "work_groups", transportCustomerInbox: false,
      storeMediaInTransport: true, parseReservation: false,
    }
  }
  return {
    status: "mapped", reason: "", business: "transport",
    lane: "wa_business_transport", fn: "transport", transportCustomerInbox: true,
    storeMediaInTransport: true, parseReservation: true,
  }
}
