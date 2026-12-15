/** Merge a server snapshot into the visible thread without deleting
 * messages already present locally. A stale poll is additive, never
 * authoritative for removal; stable message IDs prevent duplicates. */
export function mergeThreadMessages<T extends { id: string }>(current: T[], remote: T[]): T[] {
  const merged = new Map<string, T>()
  for (const message of current) {
    if (message && typeof message.id === "string") merged.set(message.id, message)
  }
  for (const message of remote) {
    if (!message || typeof message.id !== "string") continue
    const existing = merged.get(message.id)
    merged.set(message.id, existing ? { ...existing, ...message } : message)
  }
  // §273 (Miguel, 2026-12-15): la conversación se guarda como WhatsApp
  // mientras Miguel no borre el chat — ningún corte por cantidad hace
  // desaparecer mensajes viejos al reabrir.
  return Array.from(merged.values())
}
