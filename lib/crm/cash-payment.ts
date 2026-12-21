/** §194 (Miguel, 2026-12-11): cash se registra EN COPILOTO, nunca en
 *  Square (desconectado §160). Lógica pura del cierre cash: total
 *  efectivo, cambio y si se puede confirmar. Total $0 nunca cierra
 *  PAID $0: Miguel pone el total en la misma pantalla cash (o usa el
 *  cash recibido como total, tocando el botón que lo dice claro). */
export const roundCash = (n: number) => Math.round((Number(n) || 0) * 100) / 100

export interface CashClose {
  effectiveTotal: number
  change: number
  missing: number
  canConfirm: boolean
  needsTotal: boolean
}

export function cashClose(tripTotal: number, editedTotal: number, tendered: number): CashClose {
  const base = roundCash(tripTotal)
  const effectiveTotal = base > 0 ? base : roundCash(editedTotal)
  const received = roundCash(tendered)
  const diff = roundCash(received - effectiveTotal)
  return {
    effectiveTotal,
    change: effectiveTotal > 0 && diff > 0 ? diff : 0,
    missing: effectiveTotal > 0 && diff < 0 ? -diff : 0,
    canConfirm: effectiveTotal > 0 && received >= effectiveTotal,
    needsTotal: effectiveTotal <= 0,
  }
}

/** §289: exceso sobre el total — Miguel decide KEEP AS TIP o GIVE
 *  CHANGE BACK. Sin decisión, canConfirm=false: nunca se inventa tip
 *  ni cambio. Recibido < total = balance due, tampoco cierra. */
export interface CashClose289 extends CashClose {
  overage: number
  balanceDue: number
  needsChoice: boolean
  tipFromOverage: number
  changeBack: number
}
export function cashClose289(tripTotal: number, editedTotal: number, tendered: number, choice: "tip" | "change" | ""): CashClose289 {
  const base = cashClose(tripTotal, editedTotal, tendered)
  const diff = roundCash(roundCash(tendered) - base.effectiveTotal)
  const overage = base.effectiveTotal > 0 && diff > 0 ? diff : 0
  const needsChoice = overage > 0 && choice !== "tip" && choice !== "change"
  return {
    ...base,
    change: choice === "change" ? overage : 0,
    canConfirm: base.canConfirm && !needsChoice,
    overage,
    balanceDue: base.missing,
    needsChoice,
    tipFromOverage: choice === "tip" ? overage : 0,
    changeBack: choice === "change" ? overage : 0,
  }
}
