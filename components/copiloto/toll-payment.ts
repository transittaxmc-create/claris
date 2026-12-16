/**
 * §280 (Miguel, 2026-12-16): modo de pago del toll.
 * - "ezpass": su E-ZPass NY, tarifa con descuento 2026.
 * - "rental": rent-a-car / Enterprise TollPass — cada toll a la tarifa
 *   más alta entre video/cash/highest undiscounted + cargo diario
 *   TollPass $4.95 por día con toll, tope $34.65 por renta
 *   (enterprise.com TollPass terms, verificado 2026-12-16).
 * - "cash": cash/video donde aplique.
 * La NOTA de tolls lista hora, plaza, sentido, tarifa según modo y
 * total acumulado, para cruzar contra el cargo de Enterprise semanas
 * después SIN duplicar contra su statement E-ZPass.
 */
import type { TollPlaza } from "./toll-plazas-2026.ts"
import { rateFor } from "./toll-detect.ts"

export type TollPaymentMode = "ezpass" | "rental" | "cash"
export const TOLL_PAYMENT_KEY = "claris_toll_payment_mode_v1"
export const TOLLPASS_DAILY_FEE = 4.95
export const TOLLPASS_RENTAL_CAP = 34.65
/** §280 corrección Miguel 2026-12-16 12:13: el rent-a-car es DOLLAR.
 *  Programa genérico por compañía: fee diario/admin e ilimitado varían.
 *  Dollar PlatePass: fee NO inventado — null hasta verificar (Santi). */
export interface RentalTollProgram {
  company: string; program: string
  dailyFee: number | null; rentalCap: number | null
  unlimitedDaily: number | null // PlatePass All-Inclusive si lo acepta
}
export const RENTAL_PROGRAMS: Record<string, RentalTollProgram> = {
  enterprise: { company: "Enterprise", program: "TollPass", dailyFee: 4.95, rentalCap: 34.65, unlimitedDaily: null },
  dollar: { company: "Dollar", program: "PlatePass", dailyFee: null, rentalCap: null, unlimitedDaily: null },
  // Viaje de Miguel 2026-12-16: AVIS e-Toll $6.95/día de uso, tope $34.95
  // + tolls sin descuento; e-Toll Unlimited diario = monto no verificado.
  avis: { company: "Avis", program: "e-Toll", dailyFee: 6.95, rentalCap: 34.95, unlimitedDaily: 25.00 }, // Miguel 2026-12-16: pase $25/día elegido
}

export function loadTollPaymentMode(): TollPaymentMode {
  try {
    const v = localStorage.getItem(TOLL_PAYMENT_KEY)
    if (v === "rental" || v === "cash" || v === "ezpass") return v
  } catch {}
  return "ezpass"
}
export function saveTollPaymentMode(mode: TollPaymentMode): void {
  try { localStorage.setItem(TOLL_PAYMENT_KEY, mode) } catch {}
}

/** Tarifa de una plaza según modo. null = ticket/desconocida, nunca inventada. */
export function rateForMode(plaza: TollPlaza, date: Date, mode: TollPaymentMode): number | null {
  if (mode === "rental") return plaza.rental2026 ?? plaza.tollsByMail2026 ?? plaza.cash2026 ?? null
  if (mode === "cash") return plaza.cash2026 ?? plaza.tollsByMail2026 ?? plaza.rental2026 ?? null
  return rateFor(plaza, date)
}

/** NJ Turnpike ticket: pares verificados en NJTA 2026 Class 1 (njta.gov).
 *  Fuera de esta tabla devuelve null — no se inventa. */
const NJTP_RATES: Record<string, { ezpass: number; cash: number }> = {
  "13>1": { ezpass: 14.40, cash: 14.50 },
  "13A>1": { ezpass: 14.40, cash: 14.50 },
  "1>13": { ezpass: 14.40, cash: 14.50 },
  "1>13A": { ezpass: 14.40, cash: 14.50 },
  "14>1": { ezpass: 16.84, cash: 16.90 },
  "1>14": { ezpass: 16.84, cash: 16.90 },
  "15E>1": { ezpass: 17.76, cash: 17.90 },
  "1>15E": { ezpass: 17.76, cash: 17.90 },
  "18W>1": { ezpass: 21.88, cash: 22.00 },
  "1>18W": { ezpass: 21.88, cash: 22.00 },
}
export function njTurnpikeRate(entry: string, exit: string, mode: TollPaymentMode): number | null {
  const r = NJTP_RATES[`${entry}>${exit}`]
  if (!r) return null
  return mode === "ezpass" ? r.ezpass : r.cash // rental = cash/highest undiscounted
}

export interface TollNoteEntry {
  date: string; time: string; plaza: string
  direction?: string; amount: number | null; mode: TollPaymentMode
}

/** Nota completa de tolls del viaje/renta con total acumulado. */
export function buildTollNote(entries: TollNoteEntry[], program: RentalTollProgram = RENTAL_PROGRAMS.avis): { text: string; tollsTotal: number; tollPassFees: number; grandTotal: number; unknown: number } {
  const lines: string[] = []
  let total = 0, unknown = 0
  const rentalDays = new Set<string>()
  for (const e of entries) {
    if (e.mode === "rental") rentalDays.add(e.date)
    const dir = e.direction ? ` (${e.direction})` : ""
    if (e.amount == null) { unknown++; lines.push(`${e.date} ${e.time} — ${e.plaza}${dir} — check statement`) }
    else { total += e.amount; lines.push(`${e.date} ${e.time} — ${e.plaza}${dir} — $${e.amount.toFixed(2)}`) }
  }
  const fees = program.dailyFee == null ? 0 : Math.min(rentalDays.size * program.dailyFee, program.rentalCap ?? Infinity)
  if (fees > 0) lines.push(`${program.company} ${program.program} daily fee: ${rentalDays.size} day(s) x $${program.dailyFee!.toFixed(2)} = $${fees.toFixed(2)}${program.rentalCap ? ` (cap $${program.rentalCap.toFixed(2)}/rental)` : ""}`)
  else if (rentalDays.size) lines.push(`${program.company} ${program.program} admin/daily fee: check rental agreement (not verified yet — not invented)`)
  if (program.unlimitedDaily != null && rentalDays.size) lines.push(`All-Inclusive scenario: ${rentalDays.size} day(s) x $${program.unlimitedDaily.toFixed(2)} = $${(rentalDays.size * program.unlimitedDaily).toFixed(2)} (tolls included)`)
  const tollsTotal = Math.round(total * 100) / 100
  const grandTotal = Math.round((tollsTotal + fees) * 100) / 100
  lines.push(`TOTAL TOLLS: $${tollsTotal.toFixed(2)}${fees ? ` + TollPass $${fees.toFixed(2)} = $${grandTotal.toFixed(2)}` : ""}${unknown ? ` (+${unknown} check statement)` : ""}`)
  return { text: lines.join("\n"), tollsTotal, tollPassFees: fees, grandTotal, unknown }
}
