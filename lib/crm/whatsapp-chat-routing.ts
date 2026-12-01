export type TransportWhatsAppChatPurpose = "job_broadcast" | "customer_inbox"

export type TransportWhatsAppChatMapping = {
  chatId: string
  purpose: TransportWhatsAppChatPurpose
  enabled?: boolean
}

export type TransportWhatsAppChatResolution =
  | { status: "mapped"; chatId: string; purpose: TransportWhatsAppChatPurpose }
  | { status: "needs_review"; chatId: string | null; reason: "missing_chat_id" | "unconfigured_chat" | "disabled_chat" | "duplicate_chat_mapping" }

/**
 * Resolve a Transport conversation by its provider conversation ID.
 * Only explicitly configured broadcast/group chats become job sources.
 * Unknown chats are never silently treated as customer chats or job feeds.
 */
export function resolveTransportWhatsAppChat(
  rawChatId: unknown,
  mappings: readonly TransportWhatsAppChatMapping[],
): TransportWhatsAppChatResolution {
  const chatId = typeof rawChatId === "string" && rawChatId.trim()
    ? rawChatId.trim().slice(0, 240)
    : null
  if (!chatId) return { status: "needs_review", chatId: null, reason: "missing_chat_id" }

  const matches = mappings.filter((mapping) =>
    mapping && typeof mapping.chatId === "string" &&
    mapping.chatId.trim() === chatId &&
    (mapping.purpose === "job_broadcast" || mapping.purpose === "customer_inbox"),
  )
  if (matches.length > 1) return { status: "needs_review", chatId, reason: "duplicate_chat_mapping" }
  if (matches.length === 0) return { status: "needs_review", chatId, reason: "unconfigured_chat" }
  if (matches[0].enabled === false) return { status: "needs_review", chatId, reason: "disabled_chat" }
  return { status: "mapped", chatId, purpose: matches[0].purpose }
}

export type TransportJobOfferDraft = {
  sourceChatId: string
  sourceMessageId: string
  status: "detected_needs_review"
  extractedText: string
  checklist: readonly string[]
}

/** Creates a review checklist only; it never accepts a job or creates a reservation. */
export function createTransportJobOfferDraft(input: {
  chatId: string
  messageId: string
  text: string
}): TransportJobOfferDraft {
  const extractedText = input.text.trim().slice(0, 6000)
  return {
    sourceChatId: input.chatId,
    sourceMessageId: input.messageId,
    status: "detected_needs_review",
    extractedText,
    checklist: [
      "Identify requesting company or dispatcher",
      "Confirm pickup date and pickup time",
      "Confirm pickup address and destination / stops",
      "Confirm passenger count and service requirements",
      "Confirm fare, tolls, waiting time and other compensation",
      "Confirm vehicle requirements and whether the driver is eligible",
      "Check conflicts, travel time and availability",
      "Review source message and attachments",
      "Owner decision: accept, decline or ask for clarification",
    ],
  }
}
