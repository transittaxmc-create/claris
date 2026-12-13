// §233 — switches ACTIVATE/FULL de la Sala (Miguel 2026-12-13).
// ACTIVATE es el roster que Miguel encendió en ESTE tema: se guarda
// en topic_memory.activeAgentIds y se restaura al reabrir. Nunca se
// deriva de quién respondió antes ni de quién tiene llave.
export function activeRosterFromTopicMemory(topicMemory: unknown, allowed: readonly string[]): string[] {
  if (!topicMemory || typeof topicMemory !== "object") return []
  const raw = (topicMemory as Record<string, unknown>).activeAgentIds
  if (!Array.isArray(raw)) return []
  return [...new Set(raw.filter((id): id is string => typeof id === "string" && allowed.includes(id)))]
}

export function toggleRoster(roster: readonly string[], agentId: string): string[] {
  return roster.includes(agentId) ? roster.filter((id) => id !== agentId) : [...roster, agentId]
}

/** Amani (muse) entra por Agent Gateway: no tiene llave que cargar,
 *  así que su ACTIVATE nunca depende de /api/agents/status. Un agente
 *  ya encendido siempre puede apagarse, tenga llave o no. */
export function agentCanToggleActivate(_agentId: string, _configured: boolean, _selected: boolean): boolean {
  // §239 (Vera/Miguel): ACTIVATE es intención de Miguel para TODOS,
  // independiente de llave/proveedor. Sin llave se avisa en su línea.
  return true
}
