// §274 (Miguel, 2026-12-15, foto Agents Chat Room): el main se
// blanquea tras 24 horas sin tocar el tema, pero la conversación no
// se borra: queda en Historical, se toca, se reabre completa y se
// sigue el tema hasta que Miguel la borre él.
export const MAIN_IDLE_MS = 24 * 60 * 60 * 1000

export type HistoricalMessage = { role?: string; content?: string; time?: string; at?: number; agentName?: string }

export function lastActivityMs(messages: HistoricalMessage[], updatedAt?: string): number {
  let last = updatedAt ? Date.parse(updatedAt) : NaN
  for (const m of messages || []) {
    const t = typeof m.at === "number" ? m.at : m.time ? Date.parse(m.time) : NaN
    if (Number.isFinite(t) && (!Number.isFinite(last) || t > last)) last = t
  }
  return Number.isFinite(last) ? last : 0
}

export function shouldBlankMain(messages: HistoricalMessage[], updatedAt: string, nowMs: number): boolean {
  if (!messages?.length) return false
  const last = lastActivityMs(messages, updatedAt)
  return last > 0 && nowMs - last >= MAIN_IDLE_MS
}

export type HistoricalRow = {
  id: string; title: string; agents: string[]; dateMs: number
  lastMessage: string; stale: boolean; localOnly: boolean
}

export function historicalRow(
  input: { id: string; title: string; messages: HistoricalMessage[]; updatedAt?: string; participantNames?: string[]; localOnly?: boolean },
  nowMs: number,
): HistoricalRow {
  const agents = [...new Set([
    ...(input.participantNames || []),
    ...(input.messages || []).map((m) => m.agentName || "").filter(Boolean),
  ])]
  const visible = [...(input.messages || [])].reverse().find((m) => m.role === "user" || m.role === "assistant")
  const who = visible?.role === "assistant" && visible.agentName ? visible.agentName + ": " : ""
  return {
    id: input.id,
    title: input.title || "Conversation",
    agents,
    dateMs: lastActivityMs(input.messages || [], input.updatedAt),
    lastMessage: visible ? who + String(visible.content || "").slice(0, 120) : "",
    stale: shouldBlankMain(input.messages || [], input.updatedAt || "", nowMs),
    localOnly: Boolean(input.localOnly),
  }
}

export function filterHistorical(rows: HistoricalRow[], query: string): HistoricalRow[] {
  const q = query.trim().toLowerCase()
  if (!q) return rows
  return rows.filter((r) => [r.title, r.agents.join(" "), r.lastMessage].join(" ").toLowerCase().includes(q))
}
