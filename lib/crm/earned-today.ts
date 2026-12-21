/** §290 (Miguel 2026-12-21 13:24 EST, foto TRIPS $335): Earned today
 *  debe cuadrar al centavo con lo realmente cobrado y mostrar el
 *  desglose que suma el total, sin abrir otro sitio.
 *  - Cash pagado: ganado = recibido − cambio devuelto. El tip guardado
 *    como KEEP AS TIP ya vive dentro de lo recibido (cambio $0): cuenta
 *    UNA vez. El cambio nunca es ingreso.
 *  - Sin cobrar o tarjeta: ganado = total del recibo (fare + líneas
 *    INCLUDE ON + tip), con la espera ya congelada al completar (§290
 *    en trip-timing: el reloj no sigue sumando tras el cierre).
 *  - Toll incluido en el precio (switch OFF) no suma otra vez.
 *  Las líneas devueltas SIEMPRE suman exactamente `earned`: si lo
 *  cobrado difiere de los componentes, la diferencia sale como línea
 *  visible, nunca escondida. */
import { includedFees, round2, tipOfLike, tollsIncludedInTotal, waitIncludedInTotal, type ReceiptLike } from "./receipt-lines.ts"

export type EarnedLine = { label: string; amount: number }
export type EarnedBreakdown = { earned: number; lines: EarnedLine[]; received: number; changeBack: number }

export function earnedBreakdown(r: ReceiptLike, waitFee = 0): EarnedBreakdown {
  const lines: EarnedLine[] = [{ label: "Fare", amount: round2(Number(r.fare) || 0) }]
  if (tollsIncludedInTotal(r) && (Number(r.tolls) || 0) > 0) lines.push({ label: "Tolls", amount: round2(Number(r.tolls) || 0) })
  if (waitIncludedInTotal(r) && waitFee > 0) lines.push({ label: "Waiting", amount: round2(waitFee) })
  for (const f of includedFees(r)) lines.push({ label: f.label, amount: f.amount })
  if (tipOfLike(r) > 0) lines.push({ label: "Tip", amount: round2(tipOfLike(r)) })
  const componentSum = round2(lines.reduce((s, l) => s + l.amount, 0))
  const received = round2(Number(r.cashTendered) || 0)
  const changeBack = r.cashOverageChoice === "tip" ? 0 : round2(Number(r.cashChange) || 0)
  const cashCollected = r.paid && r.paymentMethod === "Efectivo" && received > 0 ? round2(received - changeBack) : null
  const earned = cashCollected !== null ? cashCollected : componentSum
  const diff = round2(earned - componentSum)
  if (diff !== 0) lines.push({ label: diff > 0 ? "Extra collected" : "Less collected", amount: diff })
  return { earned, lines, received, changeBack }
}
