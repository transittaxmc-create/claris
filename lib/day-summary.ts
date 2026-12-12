// Day summary (auditoría integral 2026-12-12, Vera): GROSS/NET/
// TRIPS/TIPS/TOLLS/BY PLATFORM son SOLO de hoy. PENDING
// COLLECTION es deuda: suma todo lo pendiente, de cualquier día.
// El TODAY principal no pasa por aquí y no se toca.
export interface DaySummaryTrip {
  platform: string
  status: string
  platformFee?: number
  tips?: number
  toll?: number
}
export function computeDaySummary<T extends DaySummaryTrip>(
  trips: T[],
  expenses: { date: string; amount?: number }[],
  today: string,
  fns: { dateOf: (t: T) => string; grossOf: (t: T) => number; netOf: (t: T) => number },
) {
  const tripsToday = trips.filter((t) => fns.dateOf(t) === today)
  const gross = tripsToday.reduce((s, t) => s + fns.grossOf(t), 0)
  const fee = tripsToday.reduce((s, t) => s + (Number(t.platformFee) || 0), 0)
  const pending = trips.filter((t) => t.status === "pending")
  const byPlatform = new Map<string, { gross: number; count: number }>()
  for (const t of tripsToday) {
    const g = byPlatform.get(t.platform) ?? { gross: 0, count: 0 }
    g.gross += fns.grossOf(t)
    g.count += 1
    byPlatform.set(t.platform, g)
  }
  return {
    gross,
    net: gross - fee,
    tips: tripsToday.reduce((s, t) => s + (Number(t.tips) || 0), 0),
    tolls: tripsToday.reduce((s, t) => s + (Number(t.toll) || 0), 0),
    pending,
    pendingAmount: pending.reduce((s, t) => s + fns.netOf(t), 0),
    platforms: [...byPlatform.entries()]
      .map(([platform, v]) => ({ platform, ...v }))
      .sort((a, b) => b.gross - a.gross),
    expensesTotal: expenses
      .filter((e) => e.date === today)
      .reduce((s, e) => s + (Number(e.amount) || 0), 0),
    count: tripsToday.length,
  }
}
