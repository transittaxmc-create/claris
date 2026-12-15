/**
 * Keep the Sala transcript focused on the owner's conversation with
 * agents. All operational events (including notices and failures) belong
 * in Live Activity; only owner-requested closing records remain in chat.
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
  "automatic summary",
])

export function isSalaConversationMessage(message: SalaVisibilityMessage): boolean {
  if (message.role !== "event") return true
  const source = (message.eventSource || "").trim().toLowerCase()
  if (DURABLE_EVENT_SOURCES.has(source)) return true
  // §275 (Miguel, 2026-12-15 12:02 EST): chat limpio como la foto —
  // solo lo que dice Miguel y lo que dice cada agente. Empezó /
  // terminó / RESULTADO salen del hilo (viven en la cajita de quién
  // trabaja y en Live Activity). El error exacto sí se queda, en
  // una línea pequeña: nunca silencio ante un fallo.
  if (message.eventStatus === "failed") return true
  return false
}

/**
 * Restore the owner's last selected cloud thread even when it is empty.
 * If that id is no longer in the cloud, prefer an empty room; never jump
 * into an unrelated old conversation just because it has messages.
 */
export function chooseInitialSalaThread<T extends { id: string; messages?: unknown[] }>(
  threads: T[],
  preferredId: string | null,
): T | null {
  const preferred = preferredId ? threads.find((thread) => thread.id === preferredId) : undefined
  if (preferred && Array.isArray(preferred.messages) && preferred.messages.length === 0) return preferred
  const preferredHasOwnerConversation = Boolean(preferred && Array.isArray(preferred.messages) && preferred.messages.some((entry) => {
    if (!entry || typeof entry !== "object") return false
    const message = entry as { role?: unknown; content?: unknown }
    return message.role === "user" && typeof message.content === "string" && salaUserMessageOrigin(message.content) === "owner"
  }))
  if (preferred && preferredHasOwnerConversation) return preferred
  return threads.find((thread) => Array.isArray(thread.messages) && thread.messages.length === 0) || null
}

export type SalaUserMessageOrigin = "owner" | "amani" | "system"

/** Older test/debate prompts were stored as role=user; identify their real source. */
export function salaUserMessageOrigin(content: string): SalaUserMessageOrigin {
  const text = content.trimStart()
  if (/^(?:PRUEBA|ORDEN) DE MIGUEL\s*[—-]\s*pasada por Amani\b/i.test(text)) return "amani"
  if (/^\[(?:INICIAR DEBATE|SLASH \/ideas)\b/i.test(text)) return "system"
  return "owner"
}
