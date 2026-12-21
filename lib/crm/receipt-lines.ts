/** §289 (Miguel 2026-12-21 10:56 EST): cada línea de cargo lleva su
 *  switch INCLUDE IN RECEIPT TOTAL. ON = sale en el recibo y suma al
 *  total. OFF = ya está incluido en el precio: no suma otra vez y no
 *  sale como línea separada en el recibo del cliente; queda registrado
 *  internamente (tolls/tollHits/Notes, fees) para Miguel/Earnings.
 *  Y si el cliente entrega de más, Miguel decide: KEEP AS TIP (no
 *  change back, la diferencia es Tip) o GIVE CHANGE BACK (la
 *  diferencia es cambio, nunca ingreso). Lógica pura, una sola fuente
 *  para chargeTotal, recibo blanco, texto y snapshot. */
export const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100

export type ReceiptFee = { label: string; amount: number; includeInReceiptTotal?: boolean }
export type CashOverageChoice = "tip" | "change" | ""

export type ReceiptLike = {
  fare?: number | null
  tolls?: number | null
  fareAllIn?: boolean | null
  tip?: number | null
  tipAmount?: number | null
  fees?: ReceiptFee[] | null
  tollsIncludeInReceiptTotal?: boolean | null
  waitIncludeInReceiptTotal?: boolean | null
  cashTendered?: number | null
  cashChange?: number | null
  cashOverageChoice?: string | null
  paid?: boolean | null
  paymentMethod?: string | null
}

/** Default histórico: todo-incluido (fareAllIn) = tolls/espera OFF;
 *  estándar = ON. El switch explícito de Miguel manda sobre el default. */
export const tollsIncludedInTotal = (r: ReceiptLike): boolean =>
  typeof r.tollsIncludeInReceiptTotal === "boolean" ? r.tollsIncludeInReceiptTotal : !r.fareAllIn
export const waitIncludedInTotal = (r: ReceiptLike): boolean =>
  typeof r.waitIncludeInReceiptTotal === "boolean" ? r.waitIncludeInReceiptTotal : !r.fareAllIn
export const feeIncludedInTotal = (f: ReceiptFee): boolean => f.includeInReceiptTotal !== false

export const tipOfLike = (r: ReceiptLike): number =>
  Math.max(0, Number(r.tip) || 0, Number(r.tipAmount) || 0)

export const includedFees = (r: ReceiptLike): ReceiptFee[] =>
  (Array.isArray(r.fees) ? r.fees : [])
    .map((f) => ({ label: String(f?.label || "").trim(), amount: round2(Number(f?.amount) || 0), includeInReceiptTotal: f?.includeInReceiptTotal }))
    .filter((f) => f.label && f.amount > 0 && feeIncludedInTotal(f))

export function receiptTotal(r: ReceiptLike, waitFee = 0): number {
  return round2(
    (Number(r.fare) || 0) +
    (tollsIncludedInTotal(r) ? Number(r.tolls) || 0 : 0) +
    (waitIncludedInTotal(r) ? waitFee : 0) +
    tipOfLike(r) +
    includedFees(r).reduce((s, f) => s + f.amount, 0),
  )
}

/** amount null = línea informativa sin cargo (Tolls included). */
export type ReceiptLine = { label: string; amount: number | null }

/** Líneas VISIBLES del recibo del cliente, en orden. Lo OFF no sale.
 *  Cash: Amount received siempre exacto; Change back solo si la
 *  decisión fue devolver (o registro viejo con cambio); si fue tip,
 *  la diferencia ya vive en la línea Tip y el total = recibido. */
export function receiptLines(r: ReceiptLike, waitFee = 0): ReceiptLine[] {
  const lines: ReceiptLine[] = [{ label: "Fare", amount: round2(Number(r.fare) || 0) }]
  if ((Number(r.tolls) || 0) > 0) {
    // §289 precisión Shah: el cliente ve que los tolls estaban
    // INCLUIDOS en el precio cobrado, nunca «plus toll» aparte ni
    // el neto de Miguel. Sin monto: no es un cargo extra.
    lines.push(tollsIncludedInTotal(r)
      ? { label: "Tolls", amount: round2(Number(r.tolls) || 0) }
      : { label: "Tolls included", amount: null })
  }
  for (const f of includedFees(r)) lines.push({ label: f.label, amount: f.amount })
  if (waitIncludedInTotal(r) && waitFee > 0) lines.push({ label: "Waiting", amount: round2(waitFee) })
  if (tipOfLike(r) > 0) lines.push({ label: "Tip", amount: round2(tipOfLike(r)) })
  const received = round2(Number(r.cashTendered) || 0)
  if (r.paid && r.paymentMethod === "Efectivo" && received > 0) {
    lines.push({ label: "Amount received", amount: received })
    const change = round2(Number(r.cashChange) || 0)
    if (r.cashOverageChoice !== "tip" && change > 0) lines.push({ label: "Change back", amount: change })
  }
  return lines
}

/** Decisión sobre el exceso al cobrar cash. Sin decisión no se cierra. */
export function cashOverage(total: number, received: number, choice: CashOverageChoice) {
  const t = round2(total), got = round2(received), diff = round2(got - t)
  return {
    overage: diff > 0 ? diff : 0,
    balanceDue: diff < 0 ? -diff : 0,
    needsChoice: diff > 0 && choice !== "tip" && choice !== "change",
    tipFromOverage: diff > 0 && choice === "tip" ? diff : 0,
    changeBack: diff > 0 && choice === "change" ? diff : 0,
    /** Total que queda en el recibo tras la decisión. */
    receiptTotalAfter: diff > 0 && choice === "tip" ? got : t,
  }
}

/** Vista INTERNA de Miguel (nunca cliente): toll registrado aunque
 *  incluido, tip, recibido y ganancia neta tras tolls al centavo.
 *  Caso Shah: recibido $200, tip $17, toll incluido T → neto 200 − T. */
export function internalNet(r: ReceiptLike, waitFee = 0) {
  const total = receiptTotal(r, waitFee)
  const received = round2(Number(r.cashTendered) || 0)
  const collected = r.paid && received > 0 ? round2(received - (r.cashOverageChoice === "tip" ? 0 : Number(r.cashChange) || 0)) : total
  const tollsRecorded = round2(Number(r.tolls) || 0)
  return {
    total, received, collected,
    tip: round2(tipOfLike(r)),
    tollsRecorded,
    tollsIncludedInPrice: tollsRecorded > 0 && !tollsIncludedInTotal(r),
    netAfterTolls: round2(collected - tollsRecorded),
  }
}
