/**
 * Keep the Sala transcript focused on the owner's conversation with
 * agents. Operational events remain in the Live Activity panel; only
 * owner-requested closing records are also rendered in the transcript.
 */
export type SalaVisibilityMessage = {
  role: "user" | "assistant" | "event"
  eventSource?: string
  eventStatus?: "started" | "completed" | "failed" | "info"
}

const DURABLE_EVENT_SOURCES = new Set([
  "closing summary",
  "finalizar proyecto",
  "resumen automático",
])

export function isSalaConversationMessage(message: SalaVisibilityMessage): boolean {
  if (message.role !== "event") return true
  if (DURABLE_EVENT_SOURCES.has((message.eventSource || "").trim().toLowerCase())) return true
  // Keep meaningful notices and failures visible (including Amani Gateway
  // queue notices); hide routine "started"/"completed" progress noise.
  return message.eventStatus === "failed" || message.eventStatus === "info"
}
