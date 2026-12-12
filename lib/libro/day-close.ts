/**
 * §144 — Libro real flow, day close (Miguel, 2026-12-10 «Copiloto V7
 * termina todo pendiente»).
 *
 * TODAY consolidates the day's platform trips → this module turns them
 * into the Tray proposal (one total per platform, exact cents: gross,
 * platform fee/deductions, tolls) → Miguel confirms the close →
 * Accounts Receivable per platform → the Ledger ONLY when the bank
 * deposit matches (see matchReceivable in ledger.ts).
 *
 * Pure logic, no storage: the caller maps real Trips (grossOf /
 * tripDateOf from components/copiloto/types.ts) into DayTripInput.
 * Cash trips never become a receivable — that money is already in
 * Miguel's hand, no platform owes it. Canceled trips ($0 record)
 * never enter. Nothing here invents an amount: every cent comes from
 * a trip Miguel recorded in Earnings/TODAY.
 */
import type { Unit } from "./ledger"

export interface DayTripInput {
  platform: string
  dateISO: string
  /** Gross in dollars, exactly as Earnings defines it (grossOf). */
  gross: number
  /** Platform fee / deductions in dollars (Trip.platformFee). */
  fee: number
  /** Tolls in dollars (Trip.toll) — tracked, rides inside the gross. */
  toll: number
  outcome?: "noshow" | "canceled"
}

export interface DayPlatformTotal {
  platform: string
  unit: Unit
  grossCents: number
  feeCents: number
  tollsCents: number
  trips: number
}

/** NEMT/medical companies (the seed's Medical line: Classic Ryde +
 *  EcoRide pay weekly as medical). Everything else is Transport. */
const MEDICAL_PLATFORMS = new Set(["classic ryde", "eco ride", "ecoride", "aventus ride", "aventus"]) // §223 A7: Aventus Ride = Médico (Miguel rule)

export function unitForPlatform(platform: string): Unit {
  return MEDICAL_PLATFORMS.has(platform.trim().toLowerCase()) ? "medical" : "transport"
}

const cents = (dollars: number) => Math.round((Number(dollars) || 0) * 100)

/**
 * Consolidate one day's real trips into per-platform totals — the
 * Tray proposal Miguel reviews before closing the day. Platforms
 * with no money that day produce no receivable.
 */
export function consolidateDayTrips(trips: DayTripInput[], dateISO: string): DayPlatformTotal[] {
  const byPlatform = new Map<string, DayPlatformTotal>()
  for (const t of trips) {
    if (t.dateISO !== dateISO) continue
    if (t.outcome === "canceled") continue
    const platform = String(t.platform || "").trim()
    if (!platform || platform.toLowerCase() === "cash") continue
    const grossCents = cents(t.gross)
    if (grossCents <= 0) continue
    const cur = byPlatform.get(platform) ?? {
      platform, unit: unitForPlatform(platform),
      grossCents: 0, feeCents: 0, tollsCents: 0, trips: 0,
    }
    cur.grossCents += grossCents
    cur.feeCents += Math.max(0, cents(t.fee))
    cur.tollsCents += Math.max(0, cents(t.toll))
    cur.trips += 1
    byPlatform.set(platform, cur)
  }
  return [...byPlatform.values()].sort((a, b) => b.grossCents - a.grossCents)
}

/** What the bank deposit must be for this receivable to match: net. */
export function expectedDepositCents(r: { grossCents: number; feeCents: number }): number {
  return r.grossCents - r.feeCents
}
