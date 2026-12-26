/**
 * §300 — LENTE, agente dedicado al escáner (orden de Miguel
 * 2026-12-26 09:54 EST, foto de cierre del viaje Mark/Lyft):
 * «El gross sale más alto de lo que es porque el passenger fare es
 * lo que Uber/Lyft cobra al pasajero y yo nunca veo eso. Las
 * deducciones son las que Lyft toma; puedes tomarlas en cuenta
 * para cuestión de cálculo de récord, pero yo lo que quiero ver es
 * el net earning más el tips. Eso es lo que se calcula para mí
 * como gross; el resto es el passenger y Lyft calculation.»
 *
 * Foto: Passenger payment $69.20 − Est. Lyft fee $12.23 − Est.
 * insurance, taxes, gov't fees $10.48 + Tips $11.40 = Your
 * earnings $57.89. Net sin tip $46.49.
 *
 * Regla general (Lyft, Uber y toda plataforma con esta estructura):
 * - El GROSS de Miguel = net earning + tips = «Your earnings»
 *   impreso. Eso se ve en TODAY/Earnings y cuenta UNA vez.
 * - Passenger payment/fare es lo que la plataforma cobró al
 *   pasajero: Miguel nunca lo ve, NUNCA es su gross ni su ingreso.
 *   Queda solo como línea secundaria de récord en el detalle,
 *   para la reconciliación Libro/1099 (ingreso bruto de récord y
 *   fee como gasto, juntos y cuadrados, nunca mezclados con el
 *   gross visible).
 * - Las deducciones de la plataforma se guardan como récord con
 *   su nombre, pero NO se restan otra vez: ya vienen restadas en
 *   el documento. Ni ingreso por passenger payment ni gasto
 *   duplicado contra un earnings ya neto de fees.
 * - Sin «Your earnings» impreso pero con todos los componentes,
 *   se calcula passenger − deducciones + tips y se marca
 *   calculado. Si falta un componente: POR CONFIRMAR, nunca
 *   adivinado. Si la suma no cuadra con el total impreso, se
 *   marca discrepancia y no se fuerza.
 */

export type PlatformDeduction = { label: string; amount: number }

export type PlatformEarningsInput = {
  passengerPayment?: number | null
  deductions?: PlatformDeduction[] | null
  tips?: number | null
  yourEarnings?: number | null
}

export type PlatformEarningsResult = {
  /** balanced = impreso y cuadra; calculated = sin total impreso,
   *  calculado de componentes completos; discrepancy = impreso pero
   *  la suma no cuadra (no se fuerza); needs_review = falta un
   *  componente para cerrar. */
  status: "balanced" | "calculated" | "discrepancy" | "needs_review"
  /** El gross de Miguel: Your earnings. null si no se puede cerrar. */
  gross: number | null
  /** Net earning sin tip (gross − tips). */
  netBeforeTip: number | null
  passengerPayment: number | null
  deductions: PlatformDeduction[]
  deductionsTotal: number
  tips: number | null
  /** Suma de componentes − Your earnings impreso; 0 cuando cuadra. */
  difference: number | null
  requiresReview: boolean
}

const r2 = (n: number): number => {
  const v = Number(n)
  if (!Number.isFinite(v)) return 0
  const abs = Math.round((Math.abs(v) + Number.EPSILON) * 100) / 100
  return v < 0 ? -abs : abs
}

const moneyOrNull = (v: unknown): number | null => {
  if (v == null || v === "") return null
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? r2(n) : null
}

/** Etiqueta de lo que la plataforma cobró al pasajero. Esa línea
 *  nunca es fare/gross de Miguel. */
export function isPassengerPaymentLabel(label: unknown): boolean {
  return /\bpassenger\s+(payment|fare|paid|charge|total)\b|\brider\s+(payment|fare|paid|charge)\b/i.test(
    String(label || ""),
  )
}

export function resolvePlatformEarnings(
  input: PlatformEarningsInput,
): PlatformEarningsResult {
  const passengerPayment = moneyOrNull(input.passengerPayment)
  const tips = moneyOrNull(input.tips)
  const yourEarnings = moneyOrNull(input.yourEarnings)
  const deductions = (Array.isArray(input.deductions) ? input.deductions : [])
    .filter((d) => d && Number.isFinite(Number(d.amount)) && Number(d.amount) !== 0)
    .map((d) => ({
      label: String(d.label || "Deduction").trim() || "Deduction",
      amount: r2(Math.abs(Number(d.amount))),
    }))
  const deductionsTotal = r2(deductions.reduce((s, d) => s + d.amount, 0))

  const componentsComplete =
    passengerPayment != null && tips != null && deductions.length > 0
  const componentSum = componentsComplete
    ? r2((passengerPayment as number) - deductionsTotal + (tips as number))
    : null

  if (yourEarnings != null) {
    const difference = componentSum != null ? r2(componentSum - yourEarnings) : null
    const discrepancy = difference != null && difference !== 0
    return {
      status: discrepancy ? "discrepancy" : "balanced",
      gross: yourEarnings,
      netBeforeTip: tips != null ? r2(yourEarnings - tips) : null,
      passengerPayment,
      deductions,
      deductionsTotal,
      tips,
      difference,
      // Impreso manda como gross, pero si los componentes no
      // cuadran o faltan, queda marcado: no se fuerza la suma.
      requiresReview: discrepancy || !componentsComplete,
    }
  }

  if (componentSum != null) {
    return {
      status: "calculated",
      gross: componentSum,
      netBeforeTip: r2(componentSum - (tips as number)),
      passengerPayment,
      deductions,
      deductionsTotal,
      tips,
      difference: null,
      requiresReview: false,
    }
  }

  return {
    status: "needs_review",
    gross: null,
    netBeforeTip: null,
    passengerPayment,
    deductions,
    deductionsTotal,
    tips,
    difference: null,
    requiresReview: true,
  }
}

const fmt = (n: number): string => `$${r2(n).toFixed(2)}`

/** Línea estructurada de récord para el detalle/notas del record:
 *  componentes separados y cuadrados para Libro/1099, con la regla
 *  escrita para que nadie los vuelva a sumar al gross visible. */
export function platformEarningsRecordNote(
  result: PlatformEarningsResult,
  platformLabel = "Platform",
): string {
  const parts: string[] = []
  if (result.passengerPayment != null) {
    parts.push(`Passenger payment ${fmt(result.passengerPayment)}`)
  }
  for (const d of result.deductions) parts.push(`${d.label} -${fmt(d.amount)}`)
  if (result.tips != null) parts.push(`Tips ${fmt(result.tips)}`)
  if (result.gross != null) parts.push(`Your earnings ${fmt(result.gross)} (gross)`)
  if (!parts.length) return ""
  const flag =
    result.status === "calculated"
      ? " Calculated from printed components (no printed Your earnings)."
      : result.status === "discrepancy"
        ? ` NEEDS REVIEW — components differ from printed Your earnings by ${fmt(Math.abs(result.difference ?? 0))}; not forced.`
        : result.status === "needs_review"
          ? " NEEDS REVIEW — a component is missing; nothing guessed."
          : ""
  return (
    `${platformLabel} earnings record (§300): ${parts.join("; ")}. ` +
    `Passenger payment and platform deductions are record only — never Miguel's gross, never subtracted twice.${flag}`
  )
}
