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
