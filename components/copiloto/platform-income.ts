/**
 * Versioned, platform-specific income scan contract.
 *
 * Keep this separate from Expense / ReceiptMeta: platform earnings are
 * income records, not expenses, and their line-item semantics must survive
 * the trip from AI extraction to the ledger.
 */
import type { Platform, Trip } from "./types"
import {
  isPassengerPaymentLabel,
  platformEarningsRecordNote,
  resolvePlatformEarnings,
  type PlatformEarningsResult,
} from "../../lib/crm/platform-earnings"

export type IncomePlatform = "uber" | "lyft" | "doordash" | "instacart" | "classic_ryde" | "limosys" | "eco_ride" | "throo" | "aki_technology" | "aventus_ride" | "jurny" | "curb" | "coop_drive" | "other" | "unknown"

/**
 * §136 (Miguel, 2026-12-09): la lista ÚNICA de plataformas que el escáner
 * de ingresos puede nombrar — la usan el lector (ruta), el escáner y las
 * pruebas para que nunca vuelvan a divergir. Hasta §135 la lista estaba
 * cerrada en 7 valores y la mayoría de las plataformas reales de Miguel
 * (Eco Ride, Aventus Ride, Limosys…) NO existían para el escáner: un
 * documento que IMPRIME su plataforma arriba no podía nacer con ella y
 * el lector lo encajaba en otra. Toda plataforma del REGISTER tiene su
 * valor aquí.
 */
export const INCOME_PLATFORM_VALUES: IncomePlatform[] = [
  "uber", "lyft", "doordash", "instacart", "classic_ryde", "limosys",
  "eco_ride", "throo", "aki_technology", "aventus_ride", "jurny", "curb",
  "coop_drive", "other", "unknown",
]
export type IncomeDocumentType =
  | "trip_receipt"
  | "trip_summary"
  | "earnings_summary"
  | "weekly_statement"
  | "adjustment"
  | "voucher"
  | "trip_list"
  | "unknown"

export const INCOME_CATEGORIES = [
  "Rideshare Earnings",
  "Delivery Earnings",
  "Medical Transportation Revenue",
  "Platform Earnings",
  "Toll Reimbursement",
  "Adjustments",
  "Other Income",
] as const

export type IncomeCategory = (typeof INCOME_CATEGORIES)[number] | (string & {})

export function suggestIncomeCategory(input: { platform?: IncomePlatform; documentType?: IncomeDocumentType; lineItems?: PlatformIncomeLine[] }): IncomeCategory {
  // §131: Classic Ryde es transporte médico (vouchers de una base) — su
  // ingreso va a Medical Transportation Revenue en cualquier documento.
  // §136: las demás bases médicas/voucher comparten la misma categoría.
  if (input.platform === "classic_ryde" || input.platform === "eco_ride" || input.platform === "aventus_ride" || input.platform === "limosys") return "Medical Transportation Revenue"
  if (input.documentType === "voucher") return "Medical Transportation Revenue"
  if (input.documentType === "adjustment") return "Adjustments"
  if (input.lineItems?.length && input.lineItems.every((line) => line.kind === "toll")) return "Toll Reimbursement"
  if (input.platform === "uber" || input.platform === "lyft") return "Rideshare Earnings"
  if (input.platform === "doordash" || input.platform === "instacart") return "Delivery Earnings"
  if (input.documentType === "earnings_summary" || input.documentType === "weekly_statement") return "Platform Earnings"
  return "Other Income"
}

export type IncomeLineKind =
  | "base_fare"
  | "tip"
  | "bonus"
  | "incentive"
  | "surge"
  | "toll"
  | "fee"
  | "deduction"
  | "adjustment"
  | "tax"
  | "other"
  | "unknown"

export interface PlatformIncomeLine {
  id: string
  label: string
  kind: IncomeLineKind
  /** Signed amount in the source currency; never silently reclassified. */
  amount: number
  currency?: string
  note?: string
  confidence?: number
}

export interface PlatformIncomeDraft {
  duplicateKey?: string
  detectedPlatform?: IncomePlatform
  userCorrectedPlatform?: IncomePlatform
  reviewedByUser?: boolean
  reviewedAt?: string
  reviewNote?: string
  /** §262 (Miguel, 2026-12-14): notas del registro — desglose de tolls plaza por plaza. */
  notes?: string
  evidence?: {
    bucket: "crm-client-photos"
    path: string
    sha256: string
    mimeType: string
    byteSize: number
    savedAt: string
  }
  /**
   * §130 (Miguel, 2026-12-08): la captura ORIGINAL vive primero en ESTE
   * teléfono (income-evidence-store.ts) — el registro nunca depende de
   * la subida para existir. onDevice dice que el original quedó en el
   * aparato; cloudUploaded dice que la copia de la nube (la legible más
   * grande que cabe por la puerta, §129) ya subió — al guardar o en la
   * subida diferida de fin del día. El indicador del REGISTER sale de
   * aquí y de `evidence`.
   */
  localEvidence?: {
    onDevice: boolean
    cloudUploaded: boolean
    originalMimeType?: string
    originalByteSize?: number
  }
  schemaVersion: 1
  platform: IncomePlatform
  incomeCategory?: IncomeCategory
  platformIdentified: boolean
  platformEvidence?: string
  documentType: IncomeDocumentType
  date?: string
  time?: string
  requestTime?: string
  timeToPickup?: string
  pickupTime?: string
  dropoffTime?: string
  startTime?: string
  endTime?: string
  voucherNo?: string
  confirmationNo?: string
  referenceId?: string
  /** §260: número de invoice impreso en el documento, en su propio campo. */
  invoiceNo?: string
  /** Pasajero impreso en el documento (pantallas de despacho), tal cual. */
  passengerName?: string
  amountDerivedFromLineItems?: boolean
  pickup?: string
  /** §296: paradas intermedias impresas (líneas "Stop"), en orden de ruta. Round trip = pickup → stops → dropoff (que puede ser el mismo pickup). */
  stops?: string[]
  dropoff?: string
  durationMinutes?: number
  distance?: number
  distanceUnit?: "mi" | "km" | "unknown"
  tripId?: string
  lineItems: PlatformIncomeLine[]
  grossAmount?: number
  deductionsTotal?: number
  netAmount?: number
  /** §300: lo que la plataforma cobró al pasajero (récord, nunca gross). */
  passengerPayment?: number
  /** §300: «Your earnings» impreso = net + tips = el gross de Miguel. */
  yourEarnings?: number
  displayedTotal?: number
  currency?: string
  /** Only reconcile when the source explicitly says what the line items total. */
  reconcileBasis?: "gross" | "net" | "displayed" | null
  unrecognizedFields: string[]
  uncertainFields: string[]
  confidence?: number
  sourceText?: string
}

export interface IncomeReconciliation {
  status: "not_comparable" | "balanced" | "discrepancy"
  lineItemsCents: number
  expectedCents: number | null
  differenceCents: number | null
  requiresReview: boolean
}

export function toCents(value: unknown): number | null {
  const n = Number(value)
  if (!Number.isFinite(n)) return null
  return Math.round((n + Number.EPSILON) * 100)
}

/** §296: sanea paradas impresas — texto limpio, en orden, sin vacíos ni duplicados consecutivos. */
export function cleanRouteStops(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const out: string[] = []
  for (const item of value.slice(0, 12)) {
    const raw = typeof item === "string" ? item : (item && typeof item === "object" ? String((item as { address?: unknown }).address || "") : "")
    const s = raw.replace(/\s+/g, " ").trim().slice(0, 300)
    if (s && s.toLowerCase() !== "null" && out[out.length - 1] !== s) out.push(s)
  }
  return out
}

/** §296: ruta completa en orden — pickup → cada parada → drop-off. El regreso del round trip (dropoff = pickup) se conserva: solo se colapsan duplicados consecutivos. */
export function routeWaypoints(route: { pickup?: string; stops?: string[]; dropoff?: string }): string[] {
  const parts = [route.pickup || "", ...cleanRouteStops(route.stops), route.dropoff || ""]
    .map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean)
  return parts.filter((s, i) => i === 0 || s !== parts[i - 1])
}

export function reconcilePlatformIncome(draft: PlatformIncomeDraft): IncomeReconciliation {
  const lineItemsCents = draft.lineItems.reduce((sum, item) => {
    if (draft.reconcileBasis === "gross" && ["deduction", "fee", "tax"].includes(item.kind)) return sum
    return sum + (toCents(item.amount) ?? 0)
  }, 0)
  const expected =
    draft.reconcileBasis === "gross"
      ? draft.grossAmount
      : draft.reconcileBasis === "net"
        ? draft.netAmount
        : draft.reconcileBasis === "displayed"
          ? draft.displayedTotal
          : undefined
  const expectedCents = expected == null ? null : toCents(expected)
  if (expectedCents == null) {
    return { status: "not_comparable", lineItemsCents, expectedCents: null, differenceCents: null, requiresReview: draft.uncertainFields.length > 0 || draft.lineItems.length > 0 }
  }
  const differenceCents = lineItemsCents - expectedCents
  return {
    status: differenceCents === 0 ? "balanced" : "discrepancy",
    lineItemsCents,
    expectedCents,
    differenceCents,
    requiresReview: differenceCents !== 0 || draft.uncertainFields.length > 0,
  }
}

export function platformIncomeDuplicateKey(input: {
  platform: IncomePlatform
  documentType: IncomeDocumentType
  date?: string
  tripId?: string
  displayedTotal?: number
  imageHash?: string
  scanId?: string
}): string {
  const platform = input.platform || "unknown"
  const imageHash = String(input.imageHash || "").trim().toLowerCase()
  if (imageHash) return `image:${imageHash}`
  const tripId = String(input.tripId || "").trim().toLowerCase()
  if (tripId) return `trip:${platform}:${tripId}`
  // §132 (Miguel, 2026-12-08, llamada): EL NÚMERO MANDA. De las fotos
  // que él mandó, DOS se veían iguales — misma base (Classic Ryde),
  // misma fecha, montos parecidos — y eran DOS VIAJES DIFERENTES: el
  // número del viaje es lo único que decide si dos documentos son el
  // mismo viaje. Sin número NO se fusiona por parecido: cada escaneo
  // sin número es su propio documento (clave del escaneo, nunca la
  // semántica de plataforma+fecha+total). La clave semántica queda SOLO
  // para los registros que NO son un viaje — el marcador de grupo
  // colapsado de una lista (§131) y los documentos de período/ajuste,
  // cuyo dinero jamás nace como viaje: re-escanear el mismo statement
  // sigue sin duplicar su marcador, pero ningún viaje se junta con otro
  // por parecerse.
  if (
    input.documentType === "trip_list" ||
    input.documentType === "earnings_summary" ||
    input.documentType === "weekly_statement" ||
    input.documentType === "adjustment"
  ) {
    const cents = toCents(input.displayedTotal)
    return [
      "semantic",
      platform,
      input.documentType,
      String(input.date || "").slice(0, 10),
      cents == null ? "no-total" : String(cents),
    ].join(":")
  }
  const scanId = String(input.scanId || "").trim().toLowerCase()
  if (scanId) return `scan:${scanId}`
  return `unique:${typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`}`
}

export function isPlatformIncomeDuplicate(
  existing: Array<{ duplicateKey?: string }>,
  candidate: Parameters<typeof platformIncomeDuplicateKey>[0],
): boolean {
  const key = platformIncomeDuplicateKey(candidate)
  return existing.some((item) => item?.duplicateKey === key)
}

// ---------------------------------------------------------------------------
// §126 (Miguel, 2026-12-08): un escaneo de ingreso que ES un viaje también
// nace como Trip del REGISTER. Hasta hoy el escaneo solo caía en el inbox
// de revisión y NO sumaba en ningún total — el header del día y la tarjeta
// de la plataforma salen SOLO de los viajes. Ahora el viaje nace en el
// mismo guardado, con el monto y su desglose poblados en los campos del
// registro (FARE / TIPS / TOLL / PLATFORM FEE), enlazado al ítem del inbox
// por raw.platformIncomeId. El inbox sigue siendo la evidencia en revisión;
// el viaje es la única fuente de los totales (el ingreso se cuenta UNA vez,
// en su origen). Los documentos de PERÍODO (resumen de ganancias, estado
// semanal, ajustes) NO son un viaje: quedan solo en el inbox, porque su
// dinero llega viaje a viaje — crearles un viaje contaría dos veces.
// ---------------------------------------------------------------------------

const round2cents = (n: number): number => {
  const value = Number(n)
  if (!Number.isFinite(value)) return 0
  const abs = Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100
  return value < 0 ? -abs : abs
}

/** Plataforma del REGISTER (con su logo y su grupo) de una plataforma de ingreso. */
/**
 * §134 (Miguel, 2026-12-09 09:05 EST — tras subir un screenshot, la
 * página de EARNINGS/REGISTER no abría: «This page couldn't load»): la
 * moneda del borrador viaja CRUDA desde el lector de IA — su prompt pide
 * «code/symbol», así que puede devolver «$», «US Dollar» o cualquier
 * texto — y REGISTER la metía tal cual en
 * `new Intl.NumberFormat(..., { style: "currency", currency })`, que
 * LANZA RangeError con todo código que no sea ISO 4217. Sin frontera de
 * error en la app, esa excepción en el render tumba la página entera, y
 * como el ítem vive en el inbox (localStorage), tumba CADA apertura
 * hasta que alguien lo borre a mano. Esta es la única puerta por la que
 * una moneda puede llegar a un formateador: solo pasa un código de 3
 * letras que Intl acepte de verdad; todo lo demás es «sin moneda» y el
 * render cae a USD. Un ítem ya guardado con la moneda mala se cura solo
 * al pintar — no hay que tocar el dato de Miguel.
 */
export function normalizeIncomeCurrency(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined
  const code = value.trim().toUpperCase()
  if (!/^[A-Z]{3}$/.test(code)) return undefined
  try {
    new Intl.NumberFormat("en-US", { style: "currency", currency: code })
    return code
  } catch {
    return undefined
  }
}

export function registerPlatformForIncome(platform: IncomePlatform): Platform {
  switch (platform) {
    case "uber":
      return "Uber"
    case "lyft":
      return "Lyft"
    case "doordash":
      return "Dasher"
    case "instacart":
      return "Spark Driver"
    case "classic_ryde":
      return "Classic Ryde"
    case "limosys":
      return "Limosys"
    case "eco_ride":
      return "Eco Ride"
    case "throo":
      return "Throo"
    case "aki_technology":
      return "AKI Technology"
    case "aventus_ride":
      return "Aventus Ride"
    case "jurny":
      return "Jurny"
    case "curb":
      return "Curb"
    case "coop_drive":
      return "CO-OP Drive"
    default:
      return "Other"
  }
}

/**
 * ¿El documento escaneado ES un solo viaje? Solo esos nacen como Trip.
 * Un "unknown" con evidencia de viaje (recogida / dejada / id de viaje /
 * voucher) también cuenta: la foto es de un viaje aunque la IA no haya
 * sabido clasificar el documento.
 */
export function isTripLikeIncomeDraft(draft: PlatformIncomeDraft): boolean {
  if (!draft) return false
  if (draft.documentType === "trip_receipt" || draft.documentType === "trip_summary" || draft.documentType === "voucher") return true
  if (draft.documentType === "unknown") return Boolean(draft.pickup || draft.dropoff || draft.tripId || draft.voucherNo)
  return false
}

export type IncomeTripAmounts = {
  /** FARE del registro: la base del bruto, sin tips ni peaje. */
  earnings: number
  tips: number
  toll: number
  /** §277: porción del toll impresa como reembolso; el resto lo pagó Miguel y se descuenta. */
  tollReimbursed: number
  /** Lo retenido por la plataforma (fees / deducciones / impuestos), positivo. */
  platformFee: number
}

/**
 * Reparte el dinero del documento en los campos del viaje de modo que las
 * fórmulas del REGISTER reproduzcan el documento: grossOf = earnings +
 * extraCash(0) + tips + toll (el peaje NO suma en Uber/Lyft, regla de
 * Miguel 2026-10-19) y netOf = bruto − platformFee.
 *
 * Prioridad de fuentes, sin inventar: bruto = grossAmount del documento o
 * la suma de las líneas positivas; retención = deductionsTotal o la suma
 * de las líneas negativas. Si falta una de las dos, se deriva de la otra
 * con el monto que Miguel revisó y guardó (fallbackAmount = el total del
 * ítem del inbox). Si no hay ninguna, todo el monto es FARE.
 */

/**
 * §300 (Miguel, 2026-12-26 09:54 EST): estructura «passenger
 * payment» de Lyft/Uber — la plataforma cobra al pasajero, retiene
 * sus fees y paga «Your earnings» (net + tips). Ese Your earnings
 * ES el gross de Miguel; el passenger payment y las deducciones
 * quedan como récord separado (Libro/1099), nunca como ingreso ni
 * restados otra vez. Devuelve null si el documento no trae esa
 * estructura (Classic Ryde Charges/Amount Earned sigue como está:
 * ahí el cargo ES lo que la base le debe, no lo que pagó el
 * pasajero).
 */
export function platformEarningsFromDraft(
  draft: PlatformIncomeDraft,
): PlatformEarningsResult | null {
  const lines = Array.isArray(draft?.lineItems) ? draft.lineItems : []
  const passengerLine = lines.find(
    (l) => isPassengerPaymentLabel(l.label) && Number(l.amount) > 0,
  )
  const passengerPayment =
    draft.passengerPayment != null && Number.isFinite(Number(draft.passengerPayment))
      ? Number(draft.passengerPayment)
      : passengerLine
        ? Number(passengerLine.amount)
        : null
  if (passengerPayment == null) return null
  const deductions = lines
    .filter((l) => Number(l.amount) < 0)
    .map((l) => ({ label: String(l.label || "Deduction"), amount: Math.abs(Number(l.amount)) }))
  const tipsLine = lines
    .filter((l) => l.kind === "tip" && Number(l.amount) > 0)
    .reduce((sum, l) => sum + Number(l.amount), 0)
  const yourEarnings =
    draft.yourEarnings != null && Number.isFinite(Number(draft.yourEarnings))
      ? Number(draft.yourEarnings)
      : draft.netAmount != null && Number.isFinite(Number(draft.netAmount))
        ? Number(draft.netAmount)
        : null
  return resolvePlatformEarnings({
    passengerPayment,
    deductions,
    // Sin línea de tip visible el tip no se inventa: si tampoco hay
    // Your earnings impreso, el cierre queda POR CONFIRMAR.
    tips: tipsLine > 0 ? tipsLine : yourEarnings != null ? 0 : null,
    yourEarnings,
  })
}

/** Nota de récord §300 para el detalle del viaje, o "" si el
 *  documento no trae estructura passenger payment. */
export function platformEarningsNoteFromDraft(draft: PlatformIncomeDraft): string {
  const result = platformEarningsFromDraft(draft)
  if (!result) return ""
  const label = registerPlatformForIncome(draft.platform)
  return platformEarningsRecordNote(result, label === "Other" ? "Platform" : label)
}

function mergeRecordNote(existing: string | undefined, recordNote: string): string {
  const base = String(existing || "").trim()
  if (!recordNote) return base
  if (base.includes("earnings record (§300)")) return base
  return [base, recordNote].filter(Boolean).join(" | ")
}

export function incomeTripAmounts(draft: PlatformIncomeDraft, fallbackAmount: number): IncomeTripAmounts {
  const lines = Array.isArray(draft?.lineItems) ? draft.lineItems : []
  // §300: passenger payment NUNCA es el gross. Gross = Your
  // earnings (net + tips); earnings del viaje = net sin tip, tips
  // aparte, y platformFee = 0 porque los fees ya vienen restados
  // en el documento — ponerlos en platformFee los restaría otra
  // vez en netOf/day-summary/Libro. Los componentes quedan de
  // récord en el draft (raw.platformIncome) y en la nota §300.
  const platformEarnings = platformEarningsFromDraft(draft)
  if (platformEarnings && platformEarnings.gross != null) {
    const tips300 = Math.max(0, platformEarnings.tips ?? 0)
    const toll300 = Math.max(0, round2cents(lines.filter((l) => l.kind === "toll").reduce((sum, l) => sum + (Number(l.amount) || 0), 0)))
    return {
      earnings: round2cents(platformEarnings.gross - tips300),
      tips: tips300,
      toll: toll300,
      tollReimbursed: toll300,
      platformFee: 0,
    }
  }
  const sumKind = (kind: IncomeLineKind) =>
    round2cents(lines.filter((l) => l.kind === kind).reduce((s, l) => s + (Number(l.amount) || 0), 0))
  const tips = Math.max(0, sumKind("tip"))
  const toll = Math.max(0, sumKind("toll"))
  // §277: toll impreso en el documento = reembolso que suma; toll
  // detectado por ruta o añadido por Miguel (no impreso) lo pagó él y
  // se descuenta en grossOf. La nota de la línea lleva la procedencia.
  // §291: fuera de Uber/Lyft todo toll de línea vive en el amount
  // due (impreso ya incluido, detectado añadido encima). En
  // Uber/Lyft el toll ya viene dentro del fare: solo el impreso
  // cuenta como reembolsado dentro de earnings, sin duplicar.
  const tollReimbursed = draft.platform === "uber" || draft.platform === "lyft"
    ? Math.max(0, round2cents(lines.filter((l) => l.kind === "toll" && !/^(Detected from route|Added by)/.test(String(l.note || ""))).reduce((s, l) => s + (Number(l.amount) || 0), 0)))
    : toll
  const positive = round2cents(lines.filter((l) => (Number(l.amount) || 0) > 0).reduce((s, l) => s + (Number(l.amount) || 0), 0))
  const negativeAbs = round2cents(Math.abs(lines.filter((l) => (Number(l.amount) || 0) < 0).reduce((s, l) => s + (Number(l.amount) || 0), 0)))
  const netTarget = round2cents(Number(fallbackAmount) || 0)

  let gross: number | null = null
  let fee: number | null = null
  if (draft.grossAmount != null && Number.isFinite(Number(draft.grossAmount))) gross = round2cents(Number(draft.grossAmount))
  else if (lines.length) gross = positive
  if (draft.deductionsTotal != null && Number.isFinite(Number(draft.deductionsTotal))) fee = round2cents(Math.abs(Number(draft.deductionsTotal)))
  else if (lines.length) fee = negativeAbs
  if (gross == null && fee == null) {
    gross = netTarget
    fee = 0
  } else if (gross == null) {
    gross = round2cents(netTarget + (fee ?? 0))
  } else if (fee == null) {
    fee = round2cents(Math.max(0, gross - netTarget))
  }

  // §131 (Miguel, 2026-12-08): EL NETO IMPRESO MANDA. Cuando el documento
  // trae su Amount Earned impreso (netAmount) pero NO trae ni bruto ni
  // total de deducciones — el caso del despacho de Classic Ryde enriquecido
  // con la fila de la lista «Ready to Pay»: la foto aporta el cargo base
  // (Charges $59.00 como línea) y la lista aporta el neto ($63.51), sin
  // desglose — el bruto se cierra como neto + retenciones de las líneas,
  // para que el REGISTER reproduzca el neto impreso en vez del cargo pelado.
  // Solo actúa cuando ningún total del documento contradice: si el lector
  // trajo grossAmount o deductionsTotal, esos mandan como siempre.
  if (
    draft.netAmount != null &&
    Number.isFinite(Number(draft.netAmount)) &&
    draft.grossAmount == null &&
    draft.deductionsTotal == null &&
    lines.length > 0 &&
    gross != null
  ) {
    const printedNet = round2cents(Number(draft.netAmount))
    if (round2cents(gross - (fee ?? 0)) !== printedNet) {
      gross = round2cents(printedNet + (fee ?? 0))
    }
  }

  const grossFinal: number = gross ?? netTarget
  const feeFinal: number = fee ?? 0
  const platform = registerPlatformForIncome(draft.platform)
  // §277: earnings es Charges/Fare sin toll ni tips. En Uber/Lyft el
  // toll ya vive dentro del total pagado (earnings lo incluye); fuera,
  // ninguna línea de toll entra en earnings: el reembolsado suma y el
  // pagado resta en grossOf, sin doble conteo.
  // Con líneas visibles, earnings sale de las líneas que no son toll ni
  // tip (Charges/Fare exacto del documento), así el Gross del formulario
  // —que ya descuenta el toll pagado— nunca descuenta dos veces.
  const fareLines = round2cents(lines.filter((l) => (Number(l.amount) || 0) > 0 && l.kind !== "toll" && l.kind !== "tip").reduce((s, l) => s + (Number(l.amount) || 0), 0))
  const earnings = toll > 0 && fareLines > 0
    ? round2cents(fareLines + (platform === "Uber" || platform === "Lyft" ? tollReimbursed : 0))
    : platform === "Uber" || platform === "Lyft"
      ? round2cents(grossFinal - tips)
      : round2cents(grossFinal - tips - toll)
  return { earnings, tips, toll, tollReimbursed, platformFee: feeFinal }
}

/**
 * §129 (Miguel, 2026-12-08, en vivo ~14:36 EST): CIERRE DEL DESGLOSE.
 * El lector de IA a veces devuelve solo el total exhibido y deja
 * grossAmount / deductionsTotal / netAmount en null AUNQUE el documento
 * trae cada línea visible (caso real: Trip Details de Uber — Fare $18.80
 * + Toll $14.79 = Trip balance $33.59 — y el formulario abrió con Gross,
 * Deductions y Net VACÍOS). Esta función completa el desglose con la
 * MISMA aritmética que incomeTripAmounts usa al nacer el viaje, sin
 * inventar ni una línea: bruto = suma de las líneas positivas;
 * deducciones = suma de las retenciones (líneas negativas, 0 si el
 * documento no muestra ninguna); neto = bruto − deducciones. Y fija la
 * base de reconciliación cuando la suma firmada de las líneas ES
 * exactamente un total que el documento exhibe (centavo a centavo) —
 * eso es verificación, no adivinanza. Nunca pisa un valor que el lector
 * sí trajo. Sin líneas visibles no hay nada que derivar: se devuelve el
 * borrador intacto y manda el camino de siempre (el total exhibido).
 */
export function completeIncomeTotals(draft: PlatformIncomeDraft): PlatformIncomeDraft {
  const lines = Array.isArray(draft?.lineItems) ? draft.lineItems : []
  // §300: con estructura passenger payment, el Gross del
  // formulario es Your earnings (net + tips), nunca passenger +
  // tips; deductionsTotal queda como récord de lo retenido y
  // netAmount = Your earnings. La suma de componentes se verifica
  // contra el impreso y una discrepancia se marca, no se fuerza.
  const platformEarnings = platformEarningsFromDraft(draft)
  if (platformEarnings) {
    const gross300 = platformEarnings.gross ?? undefined
    const uncertain = [...(draft.uncertainFields || [])]
    if (platformEarnings.requiresReview && !uncertain.some((f) => /earnings/i.test(f))) {
      uncertain.push("yourEarnings")
    }
    return {
      ...draft,
      passengerPayment: platformEarnings.passengerPayment ?? draft.passengerPayment,
      yourEarnings: gross300,
      grossAmount: gross300,
      deductionsTotal: platformEarnings.deductionsTotal,
      netAmount: gross300,
      displayedTotal: draft.displayedTotal ?? gross300,
      reconcileBasis: platformEarnings.status === "balanced" ? "net" : draft.reconcileBasis,
      uncertainFields: uncertain,
      notes: mergeRecordNote(draft.notes, platformEarningsNoteFromDraft(draft)) || draft.notes,
    }
  }
  if (!lines.length) return draft
  const positive = round2cents(lines.filter((l) => (Number(l.amount) || 0) > 0).reduce((s, l) => s + (Number(l.amount) || 0), 0))
  const negativeAbs = round2cents(Math.abs(lines.filter((l) => (Number(l.amount) || 0) < 0).reduce((s, l) => s + (Number(l.amount) || 0), 0)))
  let grossAmount = draft.grossAmount
  let deductionsTotal = draft.deductionsTotal
  let netAmount = draft.netAmount
  let reconcileBasis = draft.reconcileBasis
  let changed = false
  if (grossAmount == null && positive > 0) {
    grossAmount = positive
    changed = true
  }
  if (deductionsTotal == null) {
    deductionsTotal = negativeAbs
    changed = true
  }
  if (netAmount == null && grossAmount != null) {
    netAmount = round2cents(grossAmount - (deductionsTotal ?? 0))
    changed = true
  }
  if (reconcileBasis == null) {
    const signed = round2cents(positive - negativeAbs)
    if (draft.displayedTotal != null && signed === round2cents(draft.displayedTotal)) reconcileBasis = "displayed"
    else if (netAmount != null && signed === round2cents(netAmount)) reconcileBasis = "net"
    else if (grossAmount != null && positive === round2cents(grossAmount)) reconcileBasis = "gross"
    if (reconcileBasis != null) changed = true
  }
  if (!changed) return draft
  return { ...draft, grossAmount, deductionsTotal, netAmount, reconcileBasis }
}

/**
 * §261 (Miguel, 2026-12-14 09:45 EST, foto en vivo): el formulario abrió
 * con Gross 52.21, Net/Displayed 59.67 y «REVIEW: line items differ by
 * -59.67» — el lector trajo los totales y la transcripción, pero
 * lineItems llegó VACÍO, así que el chequeo sumaba cero contra el total
 * y no había casilla para el toll/refund de $7.46 que la foto sí
 * detectó. Regla: ninguna línea detectada puede quedar sin casilla.
 * Esta función garantiza las líneas del desglose antes de pintar el
 * formulario, en este orden, sin inventar dinero:
 *  1. Las líneas que el lector sí trajo mandan.
 *  2. Si faltan (o falta una para cuadrar), se rescatan de la
 *     transcripción visible (sourceText): «Fare $52.21», «Refunds
 *     $7.46», «Tip $…», «Toll $…» — cada fila impresa con su etiqueta.
 *  3. Si ni así hay líneas, se derivan de los totales impresos:
 *     Fare = Gross, Deductions negativa, y la diferencia hasta el
 *     total exhibido como su propia línea editable («Refunds» si la
 *     transcripción la nombra; si no, «Other earnings»).
 * Gross/Deductions/Net se recalculan desde las líneas cuando la suma
 * ES el total exhibido/neto (Fare 52.21 + Refunds 7.46 = Gross/Net/
 * Displayed 59.67): el formulario cuadra consigo mismo y guardar no
 * depende de que el lector haya clasificado el bruto como el fare.
 */

// ---------------------------------------------------------------------------
// §262 (Miguel, 2026-12-14 10:13 EST): TODOS LOS TOLLS EN LAS NOTAS.
// Cuánto se pagó y qué plaza se pasó; si son varios, la casilla de Tolls
// lleva la SUMA y la nota desglosa cada plaza con su monto:
// «Tolls: RFK Bridge $6.94 + Whitestone $6.94 = $13.88». Si la foto trae
// un solo toll/refund SIN nombre de plaza (su caso de hoy: Refunds $7.46,
// Massapequa → 3rd Ave), la nota dice el monto y que la plaza no sale en
// la foto — JAMÁS se inventa una plaza ni se adivina por la ruta.
// ---------------------------------------------------------------------------

const GENERIC_TOLL_LABEL = /^(refunds?|tolls?|tolls?\s*(&|and)\s*parking|parking|toll reimbursement|reimbursement)$/i

function moneyText(n: number): string {
  return `$${Math.abs(round2cents(n)).toFixed(2)}`
}

/** Plazas nombradas en la transcripción: «RFK Bridge $6.94», «Whitestone Bridge: 6.94». */
export function namedTollsFromSourceText(sourceText: string | undefined): Array<{ plaza: string; amount: number }> {
  const text = String(sourceText || "")
  const out: Array<{ plaza: string; amount: number }> = []
  const re = /([A-Z][A-Za-z.'-]*(?:\s+[A-Z][A-Za-z.'-]*){0,3}\s+(?:Bridge|Tunnel|Plaza|Turnpike|Expressway|Parkway|Crossing|Causeway))\s*[:\-–]?\s*\$?\s*([\d,]+\.\d{2})/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    const plaza = m[1].replace(/\s+/g, " ").trim()
    const amount = round2cents(Number(m[2].replaceAll(",", "")))
    if (!plaza || !amount) continue
    if (/^(toll|refunds?)\b/i.test(plaza)) continue
    if (out.some((t) => t.plaza.toLowerCase() === plaza.toLowerCase() && t.amount === amount)) continue
    out.push({ plaza, amount })
  }
  return out
}

/** La línea de nota de tolls, o "" si el documento no trae toll. */
export function tollNotesText(
  lineItems: PlatformIncomeLine[] | undefined,
  sourceText?: string,
): string {
  const tolls = (lineItems ?? []).filter((l) => l && l.kind === "toll" && Number(l.amount) !== 0)
  if (!tolls.length) return ""
  const total = round2cents(tolls.reduce((sum, l) => sum + Number(l.amount || 0), 0))
  // Plazas nombradas en la transcripción que cuadran con el total de
  // tolls: ese es el desglose plaza por plaza, aunque la línea venga
  // colapsada en un solo «Refunds».
  const named = namedTollsFromSourceText(sourceText)
  const namedSum = round2cents(named.reduce((sum, t) => sum + t.amount, 0))
  if (named.length && namedSum === Math.abs(total)) {
    const parts = named.map((t) => `${t.plaza} ${moneyText(t.amount)}`)
    return named.length > 1
      ? `Tolls: ${parts.join(" + ")} = ${moneyText(total)}`
      : `Tolls: ${parts[0]}`
  }
  const parts = tolls.map((l) => {
    const label = String(l.label || "").trim()
    if (label && !GENERIC_TOLL_LABEL.test(label)) return `${label} ${moneyText(Number(l.amount))}`
    return `${moneyText(Number(l.amount))} (toll plaza not shown in screenshot)`
  })
  if (parts.length > 1) return `Tolls: ${parts.join(" + ")} = ${moneyText(total)}`
  return `Tolls: ${parts[0]}`
}

/**
 * Funde la línea de tolls en unas notas existentes sin duplicarla: el
 * segmento «Tolls: …» anterior se reemplaza por el vigente y el resto de
 * lo que Miguel escribió se conserva tal cual.
 */
export function mergeTollNote(existingNotes: string | undefined, lineItems: PlatformIncomeLine[] | undefined, sourceText?: string): string {
  const tollNote = tollNotesText(lineItems, sourceText)
  const segments = String(existingNotes || "")
    .split(/\s*\|\s*|\n+/)
    .map((seg) => seg.trim())
    .filter(Boolean)
    .filter((seg) => !/^tolls?:/i.test(seg))
  if (tollNote) segments.unshift(tollNote)
  return segments.join(" | ")
}

/** El borrador con su nota de tolls puesta (idempotente, sin duplicar). */
export function withTollNotes(draft: PlatformIncomeDraft): PlatformIncomeDraft {
  if (!draft) return draft
  const notes = mergeTollNote(draft.notes, draft.lineItems, draft.sourceText)
  if ((draft.notes || "") === notes) return draft
  return { ...draft, notes: notes || undefined }
}

const SOURCE_MONEY_ROWS: Array<{ label: string; kind: IncomeLineKind; sign: 1 | -1; pattern: RegExp }> = [
  { label: "Passenger payment", kind: "other", sign: 1, pattern: /\bpassenger\s+(?:payment|fare)\b[^$0-9]{0,24}\$?\s*([\d,]+\.\d{2})/i },
  { label: "Est. Lyft fee", kind: "fee", sign: -1, pattern: /\b(?:est\.?\s*)?lyft fee\b[^$0-9]{0,24}\$?\s*([\d,]+\.\d{2})/i },
  { label: "Est. insurance, taxes, gov't fees", kind: "tax", sign: -1, pattern: /\binsurance,?\s*taxes,?\s*gov'?t fees\b[^$0-9]{0,24}\$?\s*([\d,]+\.\d{2})/i },
  { label: "Tips", kind: "tip", sign: 1, pattern: /\btips\b[^$0-9]{0,24}\$?\s*([\d,]+\.\d{2})/i },
  { label: "Base Fare", kind: "base_fare", sign: 1, pattern: /\bbase fare\b[^$0-9]{0,24}\$?\s*([\d,]+\.\d{2})/i },
  { label: "Fare", kind: "base_fare", sign: 1, pattern: /\bfare\b[^$0-9]{0,24}\$?\s*([\d,]+\.\d{2})/i },
  { label: "Charges", kind: "base_fare", sign: 1, pattern: /\bcharges\b[^$0-9]{0,24}\$?\s*([\d,]+\.\d{2})/i },
  { label: "Tip", kind: "tip", sign: 1, pattern: /\b(?:tip|gratuity)\b[^$0-9]{0,24}\$?\s*([\d,]+\.\d{2})/i },
  { label: "Refunds", kind: "toll", sign: 1, pattern: /\brefunds?\b[^$0-9]{0,24}\$?\s*([\d,]+\.\d{2})/i },
  { label: "Tolls & Parking", kind: "toll", sign: 1, pattern: /\btolls?\s*(?:&|and)\s*parking\b[^$0-9]{0,24}\$?\s*([\d,]+\.\d{2})/i },
  { label: "Toll", kind: "toll", sign: 1, pattern: /\btolls?\b[^$0-9]{0,24}\$?\s*([\d,]+\.\d{2})/i },
  { label: "Surge", kind: "surge", sign: 1, pattern: /\bsurge\b[^$0-9]{0,24}\$?\s*([\d,]+\.\d{2})/i },
  { label: "Bonus", kind: "bonus", sign: 1, pattern: /\bbonus\b[^$0-9]{0,24}\$?\s*([\d,]+\.\d{2})/i },
  { label: "Incentive", kind: "incentive", sign: 1, pattern: /\bincentive\b[^$0-9]{0,24}\$?\s*([\d,]+\.\d{2})/i },
  { label: "Owed to Base", kind: "fee", sign: -1, pattern: /\bowed to base\b[^$0-9]{0,24}\$?\s*([\d,]+\.\d{2})/i },
  { label: "Platform fee", kind: "fee", sign: -1, pattern: /\b(?:platform|service) fee\b[^$0-9]{0,24}\$?\s*([\d,]+\.\d{2})/i },
  { label: "Fee", kind: "fee", sign: -1, pattern: /\bfee\b[^$0-9]{0,24}\$?\s*([\d,]+\.\d{2})/i },
  { label: "Deductions", kind: "deduction", sign: -1, pattern: /\bdeductions?\b[^$0-9]{0,24}\$?\s*([\d,]+\.\d{2})/i },
  { label: "Tax", kind: "tax", sign: -1, pattern: /\btax(?:es)?\b[^$0-9]{0,24}\$?\s*([\d,]+\.\d{2})/i },
]

export function ensureIncomeLineItems(draft: PlatformIncomeDraft): PlatformIncomeDraft {
  if (!draft || draft.documentType === "trip_list") return draft
  const target = draft.displayedTotal ?? draft.netAmount ?? draft.grossAmount
  let lines: PlatformIncomeLine[] = (Array.isArray(draft.lineItems) ? draft.lineItems : [])
    .filter((l) => l && Number.isFinite(Number(l.amount)))
    .map((l, i) => ({ ...l, id: l.id || `line-${i + 1}`, amount: round2cents(Number(l.amount)) }))
  const sum = () => round2cents(lines.reduce((s, l) => s + Number(l.amount || 0), 0))
  const source = String(draft.sourceText || "")
  // Filas impresas en la transcripción, sin subtotales (Your earnings /
  // Trip balance / Grand Total / Amount Earned no son líneas).
  const parsed: PlatformIncomeLine[] = []
  for (const row of SOURCE_MONEY_ROWS) {
    const m = source.match(row.pattern)
    if (!m) continue
    const amount = round2cents(row.sign * Number(m[1].replaceAll(",", "")))
    if (!amount) continue
    if (parsed.some((p) => p.kind === row.kind && p.amount === amount)) continue
    parsed.push({ id: `source-${parsed.length + 1}`, label: row.label, kind: row.kind, amount, note: "Recovered from the screenshot transcription — the reader returned totals without line items." })
  }
  // «Refunds» colapsado y su hijo «Toll» con el mismo monto son el mismo
  // dinero: se queda una sola línea.
  const tollChild = parsed.find((p) => p.kind === "toll" && p.label !== "Refunds")
  const parsedRows = tollChild ? parsed.filter((p) => !(p.label === "Refunds" && p.amount === tollChild.amount)) : parsed

  if (!lines.length && parsedRows.length) {
    // Solo se adopta el rescate si cuadra con un total impreso o si no
    // hay total contra el que contrastarlo: nunca se pinta un desglose
    // que contradiga el papel sin decirlo.
    const parsedSum = round2cents(parsedRows.reduce((s, l) => s + l.amount, 0))
    if (target == null || parsedSum === round2cents(target) || parsedSum === round2cents(draft.grossAmount ?? NaN)) {
      lines = parsedRows
    }
  }
  if (lines.length && target != null && sum() !== round2cents(target)) {
    const gap = round2cents(round2cents(target) - sum())
    const rescue = parsedRows.find(
      (p) => p.amount === gap && !lines.some((l) => l.kind === p.kind && round2cents(Number(l.amount)) === p.amount),
    )
    if (rescue) lines = [...lines, { ...rescue, id: `line-${lines.length + 1}` }]
  }
  if (!lines.length) {
    const gross = draft.grossAmount != null && Number(draft.grossAmount) > 0 ? round2cents(Number(draft.grossAmount)) : null
    const deductions = draft.deductionsTotal != null && Number(draft.deductionsTotal) > 0 ? round2cents(Number(draft.deductionsTotal)) : 0
    if (gross != null) {
      lines = [{ id: "line-1", label: draft.documentType === "voucher" ? "Base Fare" : "Fare", kind: "base_fare", amount: gross, note: "From the printed gross — the reader returned totals without line items." }]
      if (deductions > 0) lines.push({ id: "line-2", label: "Deductions", kind: "deduction", amount: -deductions })
      if (target != null) {
        const gap = round2cents(round2cents(target) - sum())
        if (gap !== 0) {
          const named = /\brefunds?\b/i.test(source)
            ? { label: "Refunds", kind: "toll" as IncomeLineKind }
            : /\btolls?\b/i.test(source)
              ? { label: "Toll", kind: "toll" as IncomeLineKind }
              : /\b(?:tip|gratuity)\b/i.test(source)
                ? { label: "Tip", kind: "tip" as IncomeLineKind }
                : { label: gap > 0 ? "Other earnings" : "Deductions", kind: (gap > 0 ? "other" : "deduction") as IncomeLineKind }
          lines.push({ id: `line-${lines.length + 1}`, ...named, amount: gap, note: "Difference between the printed gross and the printed total — its own editable line, never hidden." })
        }
      }
    } else if (target != null && Number(target) !== 0) {
      lines = [{ id: "line-1", label: "Earnings", kind: "other", amount: round2cents(Number(target)), note: "Printed total — the reader returned no breakdown; split it in the form if the screenshot shows one." }]
    }
  }
  if (!lines.length) return withTollNotes(draft)
  const signed = sum()
  const positive = round2cents(lines.filter((l) => l.amount > 0).reduce((s, l) => s + l.amount, 0))
  const negativeAbs = round2cents(Math.abs(lines.filter((l) => l.amount < 0).reduce((s, l) => s + l.amount, 0)))
  const matchesDisplayed = draft.displayedTotal != null && signed === round2cents(draft.displayedTotal)
  const matchesNet = draft.netAmount != null && signed === round2cents(draft.netAmount)
  const next: PlatformIncomeDraft = { ...draft, lineItems: lines }
  // §300: passenger payment + tips NO es el gross (69.20 + 11.40 =
  // 80.60 era el gross inflado que Miguel vio). Con esa estructura
  // manda completeIncomeTotals §300: Gross = Your earnings.
  if (platformEarningsFromDraft(next)) {
    return withTollNotes(completeIncomeTotals(next))
  }
  if (matchesDisplayed || matchesNet) {
    // El desglose ES el total: Gross/Deductions/Net salen de las líneas
    // (Fare 52.21 + Refunds 7.46 → Gross 59.67, Deductions 0, Net 59.67).
    next.grossAmount = positive
    next.deductionsTotal = negativeAbs
    next.netAmount = signed
    next.reconcileBasis = matchesDisplayed ? "displayed" : "net"
  } else {
    const completed = completeIncomeTotals(next)
    next.grossAmount = completed.grossAmount
    next.deductionsTotal = completed.deductionsTotal
    next.netAmount = completed.netAmount
    next.reconcileBasis = completed.reconcileBasis ?? next.reconcileBasis
  }
  return withTollNotes(next)
}

/**
 * §129 — LA PUERTA DE LA PLATAFORMA PARA EL ARCHIVO DE EVIDENCIA.
 * La ruta /api/crm/platform-income/evidence corre como función de
 * Vercel, y Vercel rechaza en la puerta cualquier cuerpo de petición
 * mayor de ~4.5 MB — con una respuesta SIN JSON, antes de que la ruta
 * se ejecute. El escáner enviaba la foto ORIGINAL como data URL en el
 * JSON: una foto de iPhone a resolución completa (3–6 MB → 4–9 MB en
 * base64) moría en esa puerta y el cliente solo podía enseñar el
 * mensaje genérico «Private screenshot archive failed» (la respuesta
 * no traía el error de la ruta porque la ruta nunca corrió). Por eso
 * el MISMO fallo del 2026-12-07: no era el bucket — las demás subidas
 * al mismo bucket (fotos del CRM reducidas a 1024px) siempre cupieron.
 * Regla: el original se archiva tal cual SOLO si cabe con margen; si
 * no, se archiva la copia legible más grande que sí cabe — la captura
 * queda guardada siempre, nunca se pierde en la puerta.
 */
export const EVIDENCE_ARCHIVE_MAX_DATA_URL = 4_000_000

export function evidenceArchiveTooLarge(dataUrl: unknown): boolean {
  return typeof dataUrl === "string" && dataUrl.length > EVIDENCE_ARCHIVE_MAX_DATA_URL
}

/**
 * §128 (Miguel, 2026-12-08, llamada 13:39–13:42 EST): el escaneo hecho al
 * TERMINAR el viaje de TODAY se añade a ESE MISMO viaje — el que ya tiene
 * las capturas de pickup y dropoff — en vez de crear otra transacción.
 * Esta función funde el recibo en el viaje abierto: los montos del
 * documento (FARE / TIPS / TOLL / PLATFORM FEE, con el mismo reparto de
 * incomeTripAmounts) entran en los campos del viaje abierto; pickup y
 * dropoff del viaje abierto MANDAN (solo se rellenan desde el recibo si
 * están vacíos); la plataforma del recibo se aplica SOLO si el documento
 * la evidencia (la misma puerta única del flujo de despacho, 2026-11-25:
 * sin evidencia, el borrador conserva la plataforma que Miguel tocó).
 * El viaje queda enlazado al ítem del inbox por raw.platformIncomeId —
 * el mismo enlace de §126 — así el ingreso se cuenta UNA vez y re-escanear
 * el mismo recibo nunca lo duplica: si el viaje ya lleva un enlace, la
 * función no toca nada.
 */
export function applyIncomeScanToOpenTrip(
  openTrip: Trip,
  input: { entryId: string; amount: number; draft: PlatformIncomeDraft },
): Trip {
  const existingRaw = (openTrip.raw ?? {}) as { platformIncomeId?: unknown }
  if (existingRaw.platformIncomeId) return openTrip
  const draft = input.draft
  const amounts = incomeTripAmounts(draft, input.amount)
  const identified = draft.platformIdentified && draft.platform !== "unknown"
  const next: Trip = {
    ...openTrip,
    earnings: amounts.earnings,
    tips: amounts.tips,
    toll: amounts.toll,
    tollReimbursed: amounts.tollReimbursed,
    platformFee: amounts.platformFee,
    isVoucher: openTrip.isVoucher || draft.documentType === "voucher",
  }
  if (identified) next.platform = registerPlatformForIncome(draft.platform)
  if (!next.pickup && draft.pickup) next.pickup = draft.pickup
  if (!cleanRouteStops(next.stops).length && cleanRouteStops(draft.stops).length) next.stops = cleanRouteStops(draft.stops)
  if (!next.dropoff && draft.dropoff) next.dropoff = draft.dropoff
  if (!next.ref) next.ref = draft.tripId || draft.voucherNo || draft.confirmationNo || draft.referenceId || ""
  // §262: la nota de tolls entra al viaje abierto sin duplicar la suya.
  const tollNote = mergeTollNote(next.notes, draft.lineItems, draft.sourceText)
  const draftNotes = String(draft.notes || "").trim()
  next.notes = draftNotes && !tollNote.includes(draftNotes) && !/^tolls?:/i.test(draftNotes)
    ? [tollNote, draftNotes].filter(Boolean).join(" | ")
    : tollNote || draftNotes || next.notes
  next.notes = mergeRecordNote(next.notes, platformEarningsNoteFromDraft(draft)) || next.notes
  next.raw = {
    ...(openTrip.raw ?? {}),
    source: "today-open-trip+platform-income-scan",
    platformIncomeId: input.entryId,
    platformIncomeEntryIds: [input.entryId],
    // §286: la evidencia/transcripción vive EN el viaje, no en un cuadro
    // inferior permanente. Edit trip la muestra desde aquí.
    platformIncome: draft,
    ...(draft.duplicateKey ? { incomeDuplicateKey: draft.duplicateKey } : {}),
    // §131: los números del voucher y el pasajero también son datos de
    // ESTE registro cuando el documento los trae.
    ...(draft.voucherNo ? { voucherNo: draft.voucherNo } : {}),
    ...(draft.confirmationNo ? { confirmationNo: draft.confirmationNo } : {}),
    ...(draft.referenceId ? { referenceId: draft.referenceId } : {}),
    ...(draft.invoiceNo ? { invoiceNo: draft.invoiceNo } : {}),
    ...(draft.passengerName ? { passengerName: draft.passengerName } : {}),
  }
  return next
}

// ---------------------------------------------------------------------------
// §128 — APRENDIZAJE DE HUELLAS (regla permanente de Miguel para el
// escáner): cada escaneo de ingreso que Miguel guarda con su plataforma
// confirmada enseña la huella de esa plataforma — las palabras distintivas
// de su evidencia y de su texto fuente. Cuando un escaneo nuevo llega sin
// plataforma identificada, la huella aprendida la reconoce y el formulario
// abre ya poblado con esa plataforma (y su logo), con más certeza en cada
// escaneo. La huella vive SOLO en este aparato (localStorage), igual que
// lo aprendido de la autocategorización (auto-categorize.ts). El acierto
// exige al menos 2 palabras distintivas compartidas y un ganador único:
// ante la duda, no se adivina ninguna plataforma.
// ---------------------------------------------------------------------------

export interface LearnedIncomeFingerprint {
  platform: IncomePlatform
  tokens: string[]
  /** §128 — el FORMATO aprendido: etiqueta normalizada → campo del formulario. */
  labels: Record<string, IncomeLineKind>
  /** Escaneos confirmados/guardados que alimentan esta huella. */
  scans: number
  savedAt: string
}

export const LEARNED_INCOME_FINGERPRINTS_KEY = "claris_income_fingerprints_v1"

const FINGERPRINT_STOPWORDS = new Set([
  "trip", "fare", "total", "amount", "receipt", "earnings", "payment", "driver",
  "with", "from", "your", "this", "that", "have", "been", "will", "just",
  "completed", "pickup", "dropoff", "airport", "street", "avenue", "minutes",
  "miles", "time", "date", "card", "cash", "paid", "price", "charge",
  "charges", "service", "services", "the", "and", "for", "you", "are",
  "per", "via", "inc", "llc", "help", "support", "rider", "rides",
])

/** Palabras distintivas de la evidencia/texto de un documento escaneado. */
export function incomeFingerprintTokens(draft: PlatformIncomeDraft): string[] {
  const text = `${draft?.platformEvidence || ""} ${draft?.sourceText || ""}`.toLowerCase()
  const seen = new Set<string>()
  const tokens: string[] = []
  for (const raw of text.split(/[^a-z0-9]+/)) {
    if (raw.length < 4 || FINGERPRINT_STOPWORDS.has(raw) || seen.has(raw)) continue
    seen.add(raw)
    tokens.push(raw)
    if (tokens.length >= 24) break
  }
  return tokens
}

/** Clave comparable de una etiqueta de línea ("Trip fare:" → "trip fare"). */
export function incomeLabelKey(label: string): string {
  return (label || "").toLowerCase().replace(/\s+/g, " ").replace(/:$/, "").trim()
}

/**
 * Enseña (o refuerza) la huella de una plataforma con un documento
 * confirmado por Miguel: palabras distintivas (identidad) Y el mapa de
 * etiquetas del formato (qué etiqueta de ESA plataforma es el fare, el
 * tip, el toll, el fee). Cada guardado confirmado suma un escaneo a la
 * huella — la barra de Miguel: a la tercera vez el formulario se puebla
 * solo, sin corregir ni buscar campos.
 */
export function learnIncomeFingerprint(
  list: LearnedIncomeFingerprint[],
  draft: PlatformIncomeDraft,
  platform: IncomePlatform,
  nowIso: string,
): LearnedIncomeFingerprint[] {
  if (!platform || platform === "unknown") return list
  const tokens = incomeFingerprintTokens(draft)
  const labels: Record<string, IncomeLineKind> = {}
  for (const li of draft?.lineItems ?? []) {
    const key = incomeLabelKey(li?.label ?? "")
    if (key.length < 2 || !li?.kind || li.kind === "unknown" || li.kind === "other") continue
    labels[key] = li.kind
  }
  if (tokens.length === 0 && Object.keys(labels).length === 0) return list
  const existing = list.find((f) => f.platform === platform)
  const merged = Array.from(new Set([...(existing?.tokens ?? []), ...tokens])).slice(0, 40)
  const entry: LearnedIncomeFingerprint = {
    platform,
    tokens: merged,
    labels: { ...(existing?.labels ?? {}), ...labels },
    scans: (existing?.scans ?? 0) + 1,
    savedAt: nowIso,
  }
  return [...list.filter((f) => f.platform !== platform), entry]
}

/**
 * Reconoce la plataforma de un documento SIN identificar por su huella
 * aprendida. Devuelve null si ninguna huella acierta con claridad.
 */
export function matchLearnedIncomePlatform(
  list: LearnedIncomeFingerprint[],
  draft: PlatformIncomeDraft,
): IncomePlatform | null {
  if (!list.length) return null
  const tokens = new Set(incomeFingerprintTokens(draft))
  const labelKeys = new Set((draft?.lineItems ?? []).map((li) => incomeLabelKey(li?.label ?? "")).filter((k) => k.length >= 2))
  if (tokens.size === 0 && labelKeys.size === 0) return null
  let best: { platform: IncomePlatform; score: number; viaLabels: boolean } | null = null
  let second = 0
  for (const entry of list) {
    const tokenScore = entry.tokens.reduce((s, t) => s + (tokens.has(t) ? 1 : 0), 0)
    const labelScore = Object.keys(entry.labels ?? {}).reduce((s, k) => s + (labelKeys.has(k) ? 1 : 0), 0)
    const score = tokenScore + labelScore
    if (best && score > best.score) {
      second = best.score
      best = { platform: entry.platform, score, viaLabels: labelScore >= 2 }
    } else if (!best) {
      best = { platform: entry.platform, score, viaLabels: labelScore >= 2 }
    } else if (score > second) {
      second = score
    }
  }
  if (!best || best.score <= second) return null
  // Identidad por palabras: 2+ distintivas. Identidad por FORMATO (las
  // etiquetas aprendidas de esa plataforma): 2+ etiquetas y total 3+.
  if (best.score >= 2 && !best.viaLabels) return best.platform
  if (best.viaLabels && best.score >= 3) return best.platform
  return null
}

/**
 * §128 — Aplica lo aprendido a un escaneo nuevo ANTES de abrir el
 * formulario: (1) si la plataforma no vino identificada, la huella la
 * reconoce; (2) las líneas que el lector dejó sin campo (unknown/other)
 * se clasifican con el mapa de etiquetas aprendido de esa plataforma —
 * así el fare/tip/toll/fee caen en SU campo sin que Miguel los busque.
 * Nunca pisa una clasificación que el lector sí hizo.
 */
export function applyLearnedIncomeFormat(
  list: LearnedIncomeFingerprint[],
  draft: PlatformIncomeDraft,
): PlatformIncomeDraft {
  let out = draft
  if (!out.platformIdentified || out.platform === "unknown") {
    const matched = matchLearnedIncomePlatform(list, out)
    if (matched) {
      out = {
        ...out,
        platform: matched,
        platformIdentified: true,
        platformEvidence: out.platformEvidence || "Recognized from this phone's learned scanner fingerprint.",
      }
    }
  }
  const entry = list.find((f) => f.platform === out.platform)
  if (entry && Object.keys(entry.labels ?? {}).length > 0) {
    let changed = false
    const lineItems = (out.lineItems ?? []).map((li) => {
      if (li.kind && li.kind !== "unknown" && li.kind !== "other") return li
      const learned = entry.labels[incomeLabelKey(li.label ?? "")]
      if (!learned) return li
      changed = true
      return { ...li, kind: learned }
    })
    if (changed) out = { ...out, lineItems }
  }
  return out
}

export function loadLearnedIncomeFingerprints(): LearnedIncomeFingerprint[] {
  try {
    if (typeof localStorage === "undefined") return []
    const raw = localStorage.getItem(LEARNED_INCOME_FINGERPRINTS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((f) => Boolean(f) && typeof f.platform === "string" && Array.isArray(f.tokens))
      .map((f) => ({
        platform: f.platform as IncomePlatform,
        tokens: f.tokens as string[],
        labels: f.labels && typeof f.labels === "object" ? (f.labels as Record<string, IncomeLineKind>) : {},
        scans: typeof f.scans === "number" && f.scans > 0 ? f.scans : 1,
        savedAt: typeof f.savedAt === "string" ? f.savedAt : "",
      }))
  } catch {
    return []
  }
}

export function saveLearnedIncomeFingerprints(list: LearnedIncomeFingerprint[]): void {
  try {
    if (typeof localStorage === "undefined") return
    localStorage.setItem(LEARNED_INCOME_FINGERPRINTS_KEY, JSON.stringify(list))
  } catch {}
}

/** "08:08 AM" / "8:08 pm" / "12:40" → "HH:MM" 24h; null si no se reconoce. */
function incomeTimeTo24h(value: string | undefined): string | null {
  const m = String(value || "").trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i)
  if (!m) return null
  let h = Number(m[1])
  const min = m[2]
  const ap = m[3]?.toUpperCase()
  if (ap === "PM" && h < 12) h += 12
  if (ap === "AM" && h === 12) h = 0
  if (h > 23) return null
  return `${String(h).padStart(2, "0")}:${min}`
}

/**
 * Construye el Trip del REGISTER para un escaneo de ingreso viaje-like.
 * Puro y determinista: el llamador aporta id, hora de respaldo y el sello
 * de creación. El viaje nace "pending" (PENDING en el REGISTER) y lleva en
 * raw el enlace al ítem del inbox y la duplicateKey del documento, para
 * que re-guardar el mismo escaneo nunca cree un segundo viaje.
 */
export function buildTripFromPlatformIncome(input: {
  id: string
  entryId: string
  amount: number
  date: string
  draft: PlatformIncomeDraft
  nowIso: string
  fallbackTime: string
}): Trip {
  const draft = input.draft
  const platform = registerPlatformForIncome(draft.platform)
  const amounts = incomeTripAmounts(draft, input.amount)
  const dateOk = (v: string | undefined): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)
  const date = dateOk(input.date) ? input.date : dateOk(draft.date) ? draft.date : null
  const time = incomeTimeTo24h(draft.pickupTime || draft.time || draft.startTime) || input.fallbackTime
  return {
    id: input.id,
    platform,
    isVoucher: draft.documentType === "voucher",
    earnings: amounts.earnings,
    extraCash: 0,
    tips: amounts.tips,
    toll: amounts.toll,
    tollReimbursed: amounts.tollReimbursed,
    platformFee: amounts.platformFee,
    pickup: draft.pickup || "",
    stops: cleanRouteStops(draft.stops).length ? cleanRouteStops(draft.stops) : undefined,
    dropoff: draft.dropoff || "",
    time,
    ref: draft.tripId || draft.voucherNo || draft.confirmationNo || draft.referenceId || "",
    // §262: la nota de tolls (plaza por plaza) nace con el viaje.
    notes: mergeRecordNote(mergeTollNote(draft.notes, draft.lineItems, draft.sourceText), platformEarningsNoteFromDraft(draft)) || undefined,
    status: "pending",
    createdAt: input.nowIso,
    raw: {
      source: "platform-income-scan",
      platformIncomeId: input.entryId,
      platformIncomeEntryIds: [input.entryId],
      // §286: evidencia/transcripción enlazada al viaje (sin inbox visible).
      platformIncome: draft,
      ...(draft.duplicateKey ? { incomeDuplicateKey: draft.duplicateKey } : {}),
      ...(date ? { datetime: `${date}T${time}` } : {}),
      // §131 (añadido de Miguel, 2026-12-08 16:06 EST): los números de
      // invoice/referencia del voucher son DATOS del registro, no solo
      // la clave anti-duplicado — el viaje los guarda todos.
      ...(draft.voucherNo ? { voucherNo: draft.voucherNo } : {}),
      ...(draft.confirmationNo ? { confirmationNo: draft.confirmationNo } : {}),
      ...(draft.referenceId ? { referenceId: draft.referenceId } : {}),
      ...(draft.invoiceNo ? { invoiceNo: draft.invoiceNo } : {}),
      ...(draft.passengerName ? { passengerName: draft.passengerName } : {}),
      // §136 (precisión de Miguel, 2026-12-09): la hora de recogida y la
      // de dejada son DATOS del registro del viaje, como los números del
      // voucher — quedan guardadas en el viaje tal cual las imprime el
      // documento (la hora del viaje, `time`, ya sale de pickupTime).
      ...(cleanRouteStops(draft.stops).length ? { stops: cleanRouteStops(draft.stops) } : {}),
      ...(draft.pickupTime ? { pickupTime: draft.pickupTime } : {}),
      ...(draft.dropoffTime ? { dropoffTime: draft.dropoffTime } : {}),
    },
  }
}

// ---------------------------------------------------------------------------
// §131 (Miguel, 2026-12-08, con sus 3 ejemplos de Classic Ryde): los
// vouchers / ganancias de una base también se escanean en el mismo sitio,
// y el escáner aprende su formato según Miguel los va subiendo. Tres
// pantallas de la misma base: (1) el popup de detalle de ganancias de UN
// job (Base Fare / Tolls & Parking / Grand Total / Owed to Base / Amount
// Earned — la guía de layout vive en el prompt del lector, como la de
// Uber/Lyft de §129); (2) la lista «Ready to Pay», con VARIOS jobs bajo
// encabezados de día — cada fila visible es un viaje individual con su
// job # y su Amount Earned (neto, sin desglose), NUNCA un total de
// período a repartir; (3) la foto de despacho (Conf# / RefId / Voucher /
// Charges), que trae el cargo base, la ruta y el pasajero del MISMO job.
// El mismo viaje puede llegar por las tres vías (el job 2460822 viene en
// la lista Y en la foto de despacho): la identidad por job #/Conf# lo
// reconoce y ENRIQUECE el registro existente — el ingreso se cuenta UNA
// vez, en su origen, como siempre.
// ---------------------------------------------------------------------------

/** Una fila visible de una lista de jobs («Ready to Pay»): un viaje. */
export interface IncomeListTripRow {
  /** Job # / Conf# — la identidad del viaje dentro de su plataforma. */
  tripId: string
  date?: string
  time?: string
  pickup?: string
  stops?: string[]
  dropoff?: string
  /** El Amount Earned de la fila: el neto del conductor, sin desglose. */
  netAmount: number
  /**
   * §132: cuando la foto SÍ enseña el desglose de ESTE viaje (bruto,
   * retenciones, total exhibido) o sus demás números (voucher,
   * confirmación, referencia, pasajero, horas de recogida/dejada), la
   * fila los trae y el viaje nace COMPLETO — no solo con el neto pelado.
   * Lo que la foto no enseña queda vacío: no se inventa nada.
   */
  grossAmount?: number
  deductionsTotal?: number
  displayedTotal?: number
  voucherNo?: string
  confirmationNo?: string
  referenceId?: string
  passengerName?: string
  pickupTime?: string
  dropoffTime?: string
  lineItems?: PlatformIncomeLine[]
}

/**
 * El borrador de ingreso de UNA fila de la lista: un voucher de viaje
 * individual (nace como Trip, §126) con el neto impreso de la fila y su
 * job # como identidad. §131: la fila «Ready to Pay» no trae desglose y
 * no se inventa ninguno. §132: si la foto enseña el desglose de la fila
 * (otra plataforma, otra pantalla), el borrador lo conserva entero.
 */
export function incomeDraftFromListRow(input: {
  platform: IncomePlatform
  platformIdentified?: boolean
  platformEvidence?: string
  row: IncomeListTripRow
}): PlatformIncomeDraft {
  const row = input.row
  return {
    schemaVersion: 1,
    platform: input.platform,
    platformIdentified: input.platformIdentified === true,
    platformEvidence: input.platformEvidence,
    documentType: "voucher",
    date: row.date,
    time: row.time,
    pickupTime: row.pickupTime || row.time,
    dropoffTime: row.dropoffTime,
    pickup: row.pickup,
    stops: cleanRouteStops(row.stops).length ? cleanRouteStops(row.stops) : undefined,
    dropoff: row.dropoff,
    tripId: row.tripId,
    voucherNo: row.voucherNo,
    confirmationNo: row.confirmationNo,
    referenceId: row.referenceId,
    passengerName: row.passengerName,
    lineItems: Array.isArray(row.lineItems) ? row.lineItems : [],
    grossAmount: row.grossAmount,
    deductionsTotal: row.deductionsTotal,
    netAmount: row.netAmount,
    displayedTotal: row.displayedTotal ?? row.netAmount,
    reconcileBasis: null,
    unrecognizedFields: [],
    uncertainFields: [],
  }
}

/** Un grupo de día COLAPSADO de la lista: su total se ve, sus jobs no. */
export interface IncomeCollapsedGroup {
  date?: string
  trips?: number
  total: number
}

/**
 * §131 — principio de extracción máxima (Miguel, 2026-12-08 16:09 EST:
 * «Tiene que tratar de popular lo más que se pueda. Toda la información,
 * extraerla.»): un grupo de día colapsado de la lista («11/23/26 · 1
 * Trip · $49.40») es información visible y NO se pierde — pero tampoco
 * se inventa un job # que la foto no muestra. Aterriza como registro del
 * inbox en revisión, con su total y su fecha, marcado sin referencia y
 * como grupo colapsado; NO nace viaje (trip_list no es viaje-like), así
 * que nunca suma en los totales del registro. Si Miguel expande el día
 * y lo vuelve a escanear, las filas reales nacen con su job # y este
 * marcador se borra editando, como todo antes del Libro.
 */
export function incomeDraftFromCollapsedGroup(input: {
  platform: IncomePlatform
  platformIdentified?: boolean
  platformEvidence?: string
  group: IncomeCollapsedGroup
}): PlatformIncomeDraft {
  return {
    schemaVersion: 1,
    platform: input.platform,
    platformIdentified: input.platformIdentified === true,
    platformEvidence: input.platformEvidence,
    documentType: "trip_list",
    date: input.group.date,
    lineItems: [],
    netAmount: input.group.total,
    displayedTotal: input.group.total,
    reconcileBasis: null,
    unrecognizedFields: [],
    uncertainFields: ["collapsed_day_group_jobs_not_visible", NO_REFERENCE_MARK],
  }
}

/**
 * §132 (Miguel, 2026-12-08, llamada ~16:49 EST): LA BAJADA DEL INBOX.
 * Su reporte: un ítem del Platform Income Inbox llevaba TODO EL DÍA
 * arriba y nunca bajó a viaje. La causa, probada en el código: el
 * viaje de un escaneo nace SOLO en el acto de guardar (§126/§128/§131)
 * — un ítem guardado ANTES de §126 (el escáner de ese momento solo
 * archivaba en el inbox: el Uber de $42.41 de su foto del mediodía) no
 * tiene viaje y NINGUNA pasada volvía a mirar los ítems viejos; la
 * misma orfandad alcanza a una fusión §128 que nunca se asentó (app
 * cerrada a mitad) y a cualquier fallo silencioso del nacimiento.
 *
 * Esta función elige, entre los ítems del inbox y los viajes actuales,
 * los que deben bajar AHORA: el ítem ES un viaje (isTripLikeIncomeDraft),
 * trae dinero, y no existe ya su viaje. NUNCA duplica:
 *  - se salta si un viaje ya enlaza el ítem (raw.platformIncomeId);
 *  - se salta si un viaje ya lleva su duplicateKey;
 *  - se salta si es la fusión §128 viva (pendingFillEntryId);
 *  - entre los propios candidatos, dos ítems del MISMO viaje (mismo
 *    job #/Conf#, incomeDraftsSameTrip) bajan UNA sola vez;
 *  - se salta si el ítem ya bajó por esta vía antes (tripBackfilledAt):
 *    si Miguel borra ese viaje a propósito, la bajada NO lo resucita.
 * Los documentos de período y los marcadores de grupo colapsado no son
 * viajes (no son trip-like): se quedan en el inbox, como siempre.
 *
 * §133 (Miguel, 2026-12-08, foto 17:17 EST): EL SELLO NO BASTA. Tras
 * §132 el $42.41 SEGUÍA arriba con «No trips recorded yet» abajo: la
 * pasada corría solo al hidratar/en primer plano en la raíz, sellaba
 * TODOS los candidatos sin comprobar que el viaje hubiera quedado en
 * pie, y un ítem sellado no se volvía a mirar jamás — si la creación
 * se perdía por el camino (una sincronía que reemplaza los viajes
 * justo después, la enfermedad de la copia vieja de esta app), el
 * ítem quedaba sellado arriba y sin viaje para siempre. Desde §133 el
 * sello guarda el id del viaje creado (tripBackfilledTripId) y la
 * regla es de tres vías:
 *  - sello + su viaje VIVE (está en trips) → no baja (ya bajó);
 *  - sello + su viaje tiene TUMBA (deletedTripIds) → no baja JAMÁS
 *    (Miguel lo borró a propósito);
 *  - sello SIN viaje y SIN tumba → el viaje se PERDIÓ, no se borró:
 *    el ítem vuelve a ser candidato y baja de nuevo. Los sellos de la
 *    corrida §132 no guardaron id de viaje: sin viaje enlazado y sin
 *    forma de atarlo a una tumba, también vuelven a bajar — era el
 *    caso exacto del $42.41.
 */
export interface ScannedIncomeBackfillCandidate {
  entryId: string
  amount: number
  date: string
  draft: PlatformIncomeDraft
}

export function scannedIncomeBackfillCandidates(input: {
  entries: Array<{ id?: unknown; amount?: unknown; date?: unknown; platformIncome?: PlatformIncomeDraft; tripBackfilledAt?: unknown; tripBackfilledTripId?: unknown }>
  trips: Array<{ id?: unknown; raw?: { platformIncomeId?: unknown; incomeDuplicateKey?: unknown } | null }>
  pendingFillEntryId?: string
  /** §133: ids de viajes con tumba (borrados a propósito por Miguel). */
  deletedTripIds?: Iterable<string>
}): ScannedIncomeBackfillCandidate[] {
  const linkedIds = new Set<string>()
  const linkedKeys = new Set<string>()
  const tripIds = new Set<string>()
  for (const t of input.trips || []) {
    if (typeof t?.id === "string" && t.id) tripIds.add(t.id)
    const raw = (t?.raw ?? {}) as { platformIncomeId?: unknown; incomeDuplicateKey?: unknown }
    if (typeof raw.platformIncomeId === "string" && raw.platformIncomeId) linkedIds.add(raw.platformIncomeId)
    if (typeof raw.incomeDuplicateKey === "string" && raw.incomeDuplicateKey) linkedKeys.add(raw.incomeDuplicateKey)
  }
  const deletedTripIds = new Set<string>(input.deletedTripIds ?? [])
  const handled: PlatformIncomeDraft[] = []
  const out: ScannedIncomeBackfillCandidate[] = []
  for (const entry of input.entries || []) {
    const entryId = typeof entry?.id === "string" ? entry.id : ""
    const draft = entry?.platformIncome
    if (!entryId || !draft) continue
    if (entry.tripBackfilledAt) {
      // §133: el sello solo frena si su viaje vive o fue borrado a
      // propósito (tumba). Sellado pero sin viaje y sin tumba = el
      // viaje se perdió tras la bajada §132 → baja otra vez.
      const stampedTripId = typeof entry.tripBackfilledTripId === "string" ? entry.tripBackfilledTripId : ""
      if (stampedTripId && deletedTripIds.has(stampedTripId)) continue
      if (stampedTripId && tripIds.has(stampedTripId)) continue
      if (stampedTripId) {
        // Su viaje no está ni vivo ni enterrado: se perdió. Sigue.
      } else if (linkedIds.has(entryId)) {
        continue
      }
    }
    if (!isTripLikeIncomeDraft(draft)) continue
    if (linkedIds.has(entryId)) continue
    if (draft.duplicateKey && linkedKeys.has(draft.duplicateKey)) continue
    if (input.pendingFillEntryId && input.pendingFillEntryId === entryId) continue
    if (handled.some((d) => incomeDraftsSameTrip(d, draft))) continue
    const amount = Number(entry.amount) || 0
    // §138 (Miguel, 2026-12-09): el dinero también puede vivir SOLO en
    // las líneas (un ítem viejo con los totales en cero pero su desglose
    // legible) — ese ítem TAMBIÉN baja y cuenta; sin excepciones.
    const lineMoney = (draft.lineItems || []).reduce((sum, line) => sum + Math.max(0, Number(line?.amount) || 0), 0)
    const money = Math.max(amount, Number(draft.displayedTotal) || 0, Number(draft.netAmount) || 0, Number(draft.grossAmount) || 0, lineMoney)
    if (!(money > 0)) continue
    handled.push(draft)
    linkedIds.add(entryId)
    if (draft.duplicateKey) linkedKeys.add(draft.duplicateKey)
    out.push({ entryId, amount, date: String(entry.date || draft.date || ""), draft })
  }
  return out
}

/** La identidad de viaje de un borrador: su job # o su Conf#. */
function incomeTripIdentity(draft: PlatformIncomeDraft | undefined | null): string {
  if (!draft) return ""
  return String(draft.tripId || draft.confirmationNo || "").trim().toLowerCase()
}

/**
 * ¿Dos borradores son EL MISMO viaje? Misma identidad (job #/Conf#) y
 * plataformas compatibles: iguales, o una de las dos sin identificar —
 * el popup y la lista de Classic Ryde NO imprimen el nombre de la base,
 * así que su borrador puede llegar «unknown» y aun así es el mismo job
 * que la foto de despacho identificó.
 */
export function incomeDraftsSameTrip(
  a: PlatformIncomeDraft | undefined | null,
  b: PlatformIncomeDraft | undefined | null,
): boolean {
  const ia = incomeTripIdentity(a)
  const ib = incomeTripIdentity(b)
  if (!ia || !ib || ia !== ib) return false
  const pa = a?.platform || "unknown"
  const pb = b?.platform || "unknown"
  return pa === pb || pa === "unknown" || pb === "unknown"
}

/** ¿El borrador trae el desglose completo (línea de retención, o bruto ≠ neto impresos)? */
function incomeDraftHasBreakdown(draft: PlatformIncomeDraft): boolean {
  const lines = Array.isArray(draft?.lineItems) ? draft.lineItems : []
  if (lines.some((l) => (Number(l?.amount) || 0) < 0)) return true
  return (
    draft.grossAmount != null &&
    draft.netAmount != null &&
    round2cents(Number(draft.grossAmount)) !== round2cents(Number(draft.netAmount))
  )
}

/** ¿El borrador trae SOLO el neto impreso, sin líneas ni bruto? (la fila de la lista) */
function incomeDraftIsNetOnly(draft: PlatformIncomeDraft): boolean {
  const lines = Array.isArray(draft?.lineItems) ? draft.lineItems : []
  return lines.length === 0 && draft.netAmount != null && draft.grossAmount == null
}

const incomeBlank = (v: unknown): boolean => v == null || (typeof v === "string" && !v.trim())

/**
 * ENRIQUECIMIENTO anti-duplicado (§131): funde el borrador entrante en el
 * existente cuando ambos son el mismo viaje (incomeDraftsSameTrip). El
 * registro existente CONSERVA su identidad (su duplicateKey); el entrante
 * aporta lo que al existente le falta — ruta, pasajero (en sourceText),
 * voucher, RefId, horas — y el DINERO sigue una sola regla: el desglose
 * completo manda entero (el popup de ganancias pisa al cargo pelado del
 * despacho y al neto pelado de la lista); un neto impreso sin desglose
 * pisa el monto de un registro que solo traía el cargo base (la lista
 * enriquece al despacho: Charges $59.00 → Amount Earned $63.51, y el
 * bruto se cierra en incomeTripAmounts con el neto impreso); un registro
 * que ya trae desglose NUNCA se degrada por un neto pelado. Nada se
 * cuenta dos veces: es el mismo registro, enriquecido.
 */
export function mergeIncomeDraftEnrichment(
  existing: PlatformIncomeDraft,
  incoming: PlatformIncomeDraft,
): PlatformIncomeDraft {
  const merged: PlatformIncomeDraft = { ...existing }
  const fill = <K extends keyof PlatformIncomeDraft>(key: K) => {
    if (incomeBlank(merged[key]) && !incomeBlank(incoming[key])) merged[key] = incoming[key]
  }
  fill("tripId")
  fill("voucherNo")
  fill("confirmationNo")
  fill("referenceId")
  fill("invoiceNo")
  fill("passengerName")
  fill("date")
  fill("time")
  fill("requestTime")
  fill("timeToPickup")
  fill("pickupTime")
  fill("dropoffTime")
  fill("startTime")
  fill("endTime")
  fill("pickup")
  if (!cleanRouteStops(merged.stops).length && cleanRouteStops(incoming.stops).length) merged.stops = cleanRouteStops(incoming.stops)
  fill("dropoff")
  fill("durationMinutes")
  fill("distance")
  fill("currency")
  if (incomeBlank(merged.distanceUnit) || merged.distanceUnit === "unknown") {
    if (incoming.distanceUnit && incoming.distanceUnit !== "unknown") merged.distanceUnit = incoming.distanceUnit
  }
  // La plataforma identificada con evidencia manda sobre la no identificada.
  if (!existing.platformIdentified && incoming.platformIdentified) {
    merged.platform = incoming.platform
    merged.platformIdentified = true
    merged.platformEvidence = incoming.platformEvidence
  } else {
    fill("platformEvidence")
  }
  // El tipo de documento concreto (voucher) manda sobre «unknown».
  if (existing.documentType === "unknown" && incoming.documentType !== "unknown" && incoming.documentType !== "trip_list") {
    merged.documentType = incoming.documentType
  }
  // EL DINERO — una sola fuente manda, nunca una mezcla de dos documentos.
  const existingBreakdown = incomeDraftHasBreakdown(existing)
  const incomingBreakdown = incomeDraftHasBreakdown(incoming)
  const moneyOf = (d: PlatformIncomeDraft) => ({
    lineItems: d.lineItems,
    grossAmount: d.grossAmount,
    deductionsTotal: d.deductionsTotal,
    netAmount: d.netAmount,
    displayedTotal: d.displayedTotal,
    reconcileBasis: d.reconcileBasis,
  })
  if (incomingBreakdown && !existingBreakdown) {
    Object.assign(merged, moneyOf(incoming))
  } else if (existingBreakdown && !incomingBreakdown) {
    // El desglose existente manda entero: el entrante solo rellena identidad/ruta.
  } else if (!existingBreakdown && !incomingBreakdown && incomeDraftIsNetOnly(incoming) && !incomeDraftIsNetOnly(existing)) {
    // Neto impreso (la lista) sobre cargo pelado (el despacho): el neto
    // manda y el bruto queda por cerrar contra ese neto — las líneas del
    // existente (la evidencia del cargo) se conservan.
    merged.netAmount = incoming.netAmount
    merged.displayedTotal = incoming.displayedTotal ?? incoming.netAmount
    merged.grossAmount = undefined
    merged.deductionsTotal = undefined
    // Las líneas conservadas ya no suman a ningún total impreso único:
    // no hay base de reconciliación honesta para el registro fundido.
    merged.reconcileBasis = incoming.reconcileBasis ?? null
  } else if (!existingBreakdown && !incomingBreakdown && incomeDraftIsNetOnly(existing) && !incomeDraftIsNetOnly(incoming)) {
    // Cargo pelado (el despacho) sobre neto pelado (la lista): entran las
    // líneas del entrante como evidencia del cargo; el neto impreso del
    // existente sigue mandando.
    if (Array.isArray(incoming.lineItems) && incoming.lineItems.length) merged.lineItems = incoming.lineItems
    merged.grossAmount = undefined
    merged.deductionsTotal = undefined
  } else {
    // Mismo rango: se rellenan los huecos y las líneas se unen por etiqueta.
    if (merged.grossAmount == null) merged.grossAmount = incoming.grossAmount
    if (merged.deductionsTotal == null) merged.deductionsTotal = incoming.deductionsTotal
    if (merged.netAmount == null) merged.netAmount = incoming.netAmount
    if (merged.displayedTotal == null) merged.displayedTotal = incoming.displayedTotal
    if (merged.reconcileBasis == null) merged.reconcileBasis = incoming.reconcileBasis
    const seen = new Set((merged.lineItems ?? []).map((l) => `${incomeLabelKey(l?.label ?? "")}|${l?.kind ?? ""}`))
    const extra = (incoming.lineItems ?? []).filter((l) => !seen.has(`${incomeLabelKey(l?.label ?? "")}|${l?.kind ?? ""}`))
    if (extra.length) merged.lineItems = [...(merged.lineItems ?? []), ...extra]
  }
  // Los dos testimonios se conservan (el pasajero del despacho vive en su
  // sourceText; el del popup, en el suyo).
  const texts = [existing.sourceText, incoming.sourceText].filter(
    (s, i, arr): s is string => Boolean(s) && arr.indexOf(s) === i,
  )
  if (texts.length) merged.sourceText = texts.join("\n").slice(0, 6000)
  const unionStrings = (a: string[] | undefined, b: string[] | undefined): string[] =>
    Array.from(new Set([...(a ?? []), ...(b ?? [])]))
  merged.uncertainFields = unionStrings(existing.uncertainFields, incoming.uncertainFields)
  merged.unrecognizedFields = unionStrings(existing.unrecognizedFields, incoming.unrecognizedFields)
  // §286: la evidencia de la captura se conserva al fundir escaneos del
  // mismo viaje; la copia de nube más reciente manda y cloudUploaded es OR.
  if (incoming.evidence) merged.evidence = incoming.evidence
  if (existing.localEvidence || incoming.localEvidence) {
    merged.localEvidence = {
      onDevice: Boolean(existing.localEvidence?.onDevice || incoming.localEvidence?.onDevice),
      cloudUploaded: Boolean(existing.localEvidence?.cloudUploaded || incoming.localEvidence?.cloudUploaded || merged.evidence),
      originalMimeType: incoming.localEvidence?.originalMimeType || existing.localEvidence?.originalMimeType,
      originalByteSize: incoming.localEvidence?.originalByteSize || existing.localEvidence?.originalByteSize,
    }
  }
  // La identidad guardada del registro existente manda.
  merged.duplicateKey = existing.duplicateKey || incoming.duplicateKey
  // §262: las notas de ambos escaneos se conservan y el segmento de
  // tolls se recalcula UNA vez desde las líneas fundidas — re-escanear
  // el mismo viaje nunca duplica la nota.
  const noteSegments: string[] = []
  for (const seg of [existing.notes, incoming.notes].flatMap((n) => String(n || "").split(/\s*\|\s*|\n+/))) {
    const clean = seg.trim()
    if (!clean || /^tolls?:/i.test(clean)) continue
    if (!noteSegments.some((x) => x.toLowerCase() === clean.toLowerCase())) noteSegments.push(clean)
  }
  merged.notes = mergeTollNote(noteSegments.join(" | "), merged.lineItems, merged.sourceText) || undefined
  return merged
}

// ---------------------------------------------------------------------------
// §131 — añadido de Miguel (2026-12-08 16:06 EST, textual): «Invoice
// number o reference number tiene que incluirlo. Para los vouchers.»
// En TODO escaneo de voucher los números se extraen y se GUARDAN con el
// registro, siempre — en Classic Ryde: Voucher #, RefId y Conf#/Job #;
// en cualquier plataforma, el número de voucher/confirmación/referencia
// que el documento traiga (es la regla vigente del Libro: el escaneo
// siempre incluye reference e invoice numbers). Y si un voucher no trae
// NINGÚN número visible, el registro nace con esa marca VISIBLE — nunca
// un hueco silencioso.
// ---------------------------------------------------------------------------

export const NO_REFERENCE_MARK = "no_reference_number_in_document"

/** ¿El borrador no trae NINGÚN número de voucher/confirmación/referencia/job? */
export function voucherReferenceMissing(draft: PlatformIncomeDraft | undefined | null): boolean {
  if (!draft) return true
  const any = (v: unknown) => typeof v === "string" && v.trim().length > 0
  return !any(draft.tripId) && !any(draft.voucherNo) && !any(draft.confirmationNo) && !any(draft.referenceId)
}

/**
 * Un voucher sin ningún número visible nace con la marca
 * «no_reference_number_in_document» en sus uncertainFields — visible en
 * la revisión y guardada en el registro. Idempotente; un documento que
 * no es voucher no se marca.
 */
export function markVoucherWithoutReference(draft: PlatformIncomeDraft): PlatformIncomeDraft {
  if (!draft || draft.documentType !== "voucher") return draft
  if (!voucherReferenceMissing(draft)) return draft
  if (draft.uncertainFields?.includes(NO_REFERENCE_MARK)) return draft
  return { ...draft, uncertainFields: [...(draft.uncertainFields ?? []), NO_REFERENCE_MARK] }
}

// ---------------------------------------------------------------------------
// §138 (Miguel, 2026-12-09): el toll que la RUTA sugiere y Miguel acepta
// en la revisión («¿Añado el toll?» — SÍ). El toll entra como su propia
// línea TOLL del viaje. Para Uber/Lyft el toll NO se suma dentro de los
// totales (regla de Miguel, 2026-10-19: su toll ya vive en su línea y
// sumarlo duplicaría); para las demás plataformas el toll impreso o
// aceptado se AÑADE encima de lo que el documento trae — el bruto y el
// neto suben por el mismo monto, para que el fare quede entero y el
// toll sume como parte del desglose del viaje. `amountDelta` es lo que
// sube el monto del registro (0 en Uber/Lyft).
// ---------------------------------------------------------------------------


// §291: matemática visible del escáner. amountDue = lo que la
// plataforma/compañía le va a pagar (receivable, una vez). Toll
// detectado/añadido no impreso suma al due; toll impreso ya vive en
// las líneas del documento y NO se suma otra vez. tollPaid = gasto
// que Miguel pagó; netEarning = due − tollPaid, solo secundario.
// Uber/Lyft: el toll ya viene dentro del fare pagado, no suma.
export interface ScanTollMath {
  amountDue: number
  addedToll: number
  printedToll: number
  tollPaid: number
  netEarning: number
  tollCase: "added" | "included" | "none"
}
export function scanTollMath(
  lines: Array<{ kind: string; amount: number; note?: string }>,
  platform?: string,
): ScanTollMath {
  const r2 = (n: number) => Math.round(n * 100) / 100
  const list = Array.isArray(lines) ? lines : []
  const isAdded = (l: { kind: string; note?: string }) =>
    l.kind === "toll" && /^(Detected from route|Added by)/.test(String(l.note || ""))
  const addedToll = r2(list.filter(isAdded).reduce((s, l) => s + Number(l.amount || 0), 0))
  const printedToll = r2(list.filter((l) => l.kind === "toll" && !isAdded(l)).reduce((s, l) => s + Number(l.amount || 0), 0))
  const positive = r2(list.filter((l) => Number(l.amount) > 0).reduce((s, l) => s + Number(l.amount || 0), 0))
  const negativeAbs = r2(Math.abs(list.filter((l) => Number(l.amount) < 0).reduce((s, l) => s + Number(l.amount || 0), 0)))
  const tollInFare = platform === "uber" || platform === "lyft"
  const amountDue = r2(positive - negativeAbs - (tollInFare ? addedToll : 0))
  const tollPaid = r2(addedToll + printedToll)
  return {
    amountDue,
    addedToll,
    printedToll,
    tollPaid,
    netEarning: r2(amountDue - tollPaid),
    tollCase: addedToll > 0 && !tollInFare ? "added" : tollPaid > 0 ? "included" : "none",
  }
}

export interface RouteTollAddition {
  lineItems: PlatformIncomeLine[]
  grossAmount?: number
  netAmount?: number
  displayedTotal?: number
  amountDelta: number
}

export function applyRouteTollAddition(
  input: {
    platform: IncomePlatform
    lineItems: PlatformIncomeLine[]
    grossAmount?: number
    netAmount?: number
    displayedTotal?: number
  },
  toll: { plazaName: string; amount: number },
): RouteTollAddition {
  const amount = Math.round(Number(toll.amount) * 100) / 100
  const line: PlatformIncomeLine = {
    id: `route-toll-${Date.now()}`,
    label: toll.plazaName,
    kind: "toll",
    amount,
    note: "Added by Miguel at review — the route crosses this toll; it is not printed on the document (§138).",
  }
  const lineItems = [...(input.lineItems || []), line]
  const countsInTotals = input.platform !== "uber" && input.platform !== "lyft"
  if (!countsInTotals || !(amount > 0)) {
    return { lineItems, grossAmount: input.grossAmount, netAmount: input.netAmount, displayedTotal: input.displayedTotal, amountDelta: 0 }
  }
  // §291 (Miguel, 2026-12-21): AMOUNT = lo que ellos le van a pagar.
  // Toll no impreso/no sumado en el documento se AÑADE: fare + toll =
  // amount due (foto: $50.00 + $7.46 = $57.46). El neto contable
  // ($57.46 − $7.46 toll pagado = $50.00) es línea secundaria, nunca
  // el Amount. §277 restaba el toll y daba $42.54: corregido.
  const add = (v: number | undefined) => (v == null ? v : Math.round((v + amount) * 100) / 100)
  return {
    lineItems,
    grossAmount: add(input.grossAmount),
    netAmount: add(input.netAmount),
    displayedTotal: add(input.displayedTotal),
    amountDelta: amount,
  }
}

// ---------------------------------------------------------------------
// §286 (Miguel, 2026-12-19): NO hay cuadro PLATFORM INCOME INBOX.
// Al guardar, un escaneo de ingreso válido ES el viaje de arriba en
// Earnings, en su fecha y grupo de plataforma, contado una sola vez.
// La evidencia/transcripción vive en raw.platformIncome del viaje y se
// ve en Edit trip. Solo lo que NO puede ser un viaje sin inventar datos
// (documento de período/lista colapsada, dato esencial ausente, viaje
// borrado a propósito) queda en un archivo interno recuperable, fuera
// de Earnings, sin Pending review y sin contar dinero.
// ---------------------------------------------------------------------

export interface PlatformIncomeRecord {
  id: string
  status?: string
  description?: string
  category?: string
  amount?: number
  date?: string
  notes?: string
  platformIncome?: PlatformIncomeDraft
  capturedAt?: string
  tripBackfilledAt?: string
  tripBackfilledTripId?: string
  archiveReason?: string
  archivedAt?: string
  deletedTripId?: string
  [key: string]: unknown
}

export interface PlatformIncomeMigrationResult {
  trips: Trip[]
  archive: PlatformIncomeRecord[]
  /** Ítems que deben quedarse en la clave legacy (solo el fill vivo §128). */
  remaining: PlatformIncomeRecord[]
  createdTripIds: string[]
  changedTripIds: string[]
  linkedEntryIds: string[]
  archivedEntryIds: string[]
  archiveReasons: Record<string, string>
}

function entryIdsOfTrip(trip: Trip): string[] {
  const raw = (trip.raw ?? {}) as Record<string, unknown>
  const ids = Array.isArray(raw.platformIncomeEntryIds)
    ? raw.platformIncomeEntryIds.filter((x): x is string => typeof x === "string" && Boolean(x))
    : []
  if (typeof raw.platformIncomeId === "string" && raw.platformIncomeId && !ids.includes(raw.platformIncomeId)) {
    ids.push(raw.platformIncomeId)
  }
  return ids
}

function draftOfTrip(trip: Trip): PlatformIncomeDraft | undefined {
  const raw = (trip.raw ?? {}) as Record<string, unknown>
  const draft = raw.platformIncome
  return draft && typeof draft === "object" ? (draft as PlatformIncomeDraft) : undefined
}

function duplicateKeyOfTrip(trip: Trip): string | undefined {
  const raw = (trip.raw ?? {}) as Record<string, unknown>
  if (typeof raw.incomeDuplicateKey === "string" && raw.incomeDuplicateKey) return raw.incomeDuplicateKey
  return draftOfTrip(trip)?.duplicateKey
}

function platformCompatible(trip: Trip, draft: PlatformIncomeDraft): boolean {
  if (!draft.platform || draft.platform === "unknown") return true
  const mapped = registerPlatformForIncome(draft.platform)
  return !mapped || mapped === trip.platform || trip.platform === "Other"
}

/**
 * Busca el viaje que YA representa este escaneo por identidad estable:
 * id de captura, duplicateKey (hash/número), job/Conf, o número de
 * voucher/confirmación/referencia/invoice guardado en el viaje. Nunca
 * por parecido (plataforma+fecha+monto): dos vouchers parecidos con
 * número distinto son dos viajes (§132).
 */
export function findTripForPlatformIncome(
  trips: Trip[],
  entryId: string,
  draft: PlatformIncomeDraft,
): Trip | undefined {
  const byEntry = trips.find((t) => entryIdsOfTrip(t).includes(entryId) || t.id === `platform-income-${entryId}`)
  if (byEntry) return byEntry
  if (draft.duplicateKey) {
    const byKey = trips.find((t) => duplicateKeyOfTrip(t) === draft.duplicateKey && platformCompatible(t, draft))
    if (byKey) return byKey
  }
  const byIdentity = trips.find((t) => {
    const existing = draftOfTrip(t)
    return Boolean(existing && incomeDraftsSameTrip(existing, draft))
  })
  if (byIdentity) return byIdentity
  const identityValues = [draft.tripId, draft.confirmationNo, draft.voucherNo, draft.referenceId, draft.invoiceNo]
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter(Boolean)
  if (identityValues.length === 0) return undefined
  return trips.find((t) => {
    if (!platformCompatible(t, draft)) return false
    const raw = (t.raw ?? {}) as Record<string, unknown>
    const stored = [t.ref, raw.voucherNo, raw.confirmationNo, raw.referenceId, raw.invoiceNo]
      .map((v) => (typeof v === "string" ? v.trim() : ""))
      .filter(Boolean)
    return identityValues.some((v) => stored.includes(v))
  })
}

/**
 * Enlaza la evidencia/transcripción de un escaneo a su viaje. No toca el
 * dinero de un viaje que ya existía (pudo ser editado a mano); solo un
 * viaje creado en esta misma migración/save se actualiza con el borrador
 * fundido, para que despacho + lista sean UN viaje completo.
 */
export function attachPlatformIncomeEvidence(
  trip: Trip,
  entryId: string,
  draft: PlatformIncomeDraft,
  options: { updateMoneyAmount?: number } = {},
): Trip {
  const existingDraft = draftOfTrip(trip)
  const merged = existingDraft ? mergeIncomeDraftEnrichment(existingDraft, draft) : draft
  const entryIds = entryIdsOfTrip(trip)
  if (!entryIds.includes(entryId)) entryIds.push(entryId)
  const raw: Record<string, unknown> = {
    ...(trip.raw ?? {}),
    platformIncomeId: entryIds[0] ?? entryId,
    platformIncomeEntryIds: entryIds,
    platformIncome: merged,
    ...(merged.duplicateKey ? { incomeDuplicateKey: merged.duplicateKey } : {}),
    ...(merged.voucherNo ? { voucherNo: merged.voucherNo } : {}),
    ...(merged.confirmationNo ? { confirmationNo: merged.confirmationNo } : {}),
    ...(merged.referenceId ? { referenceId: merged.referenceId } : {}),
    ...(merged.invoiceNo ? { invoiceNo: merged.invoiceNo } : {}),
    ...(merged.passengerName ? { passengerName: merged.passengerName } : {}),
  }
  const next: Trip = {
    ...trip,
    platform:
      trip.platform === "Other" && merged.platform !== "unknown"
        ? registerPlatformForIncome(merged.platform)
        : trip.platform,
    pickup: trip.pickup || merged.pickup || "",
    stops: cleanRouteStops(trip.stops).length ? cleanRouteStops(trip.stops) : (cleanRouteStops(merged.stops).length ? cleanRouteStops(merged.stops) : undefined),
    dropoff: trip.dropoff || merged.dropoff || "",
    ref: trip.ref || merged.tripId || merged.voucherNo || merged.confirmationNo || merged.referenceId || "",
    notes: mergeTollNote(trip.notes, merged.lineItems, merged.sourceText) || trip.notes,
    raw,
  }
  if (typeof options.updateMoneyAmount === "number") {
    const amounts = incomeTripAmounts(merged, options.updateMoneyAmount)
    next.earnings = amounts.earnings
    next.tips = amounts.tips
    next.toll = amounts.toll
    next.tollReimbursed = amounts.tollReimbursed
    next.platformFee = amounts.platformFee
  }
  return next
}

function effectiveIncomeAmount(entry: PlatformIncomeRecord, draft: PlatformIncomeDraft): number {
  const candidates = [
    entry.amount,
    draft.displayedTotal,
    draft.netAmount,
    draft.grossAmount,
    draft.lineItems?.reduce((sum, line) => sum + Math.max(0, Number(line.amount) || 0), 0),
  ]
  for (const candidate of candidates) {
    const value = Number(candidate)
    if (Number.isFinite(value) && value > 0) return round2cents(value)
  }
  return 0
}

function validIncomeDate(entry: PlatformIncomeRecord, draft: PlatformIncomeDraft): string | undefined {
  for (const value of [entry.date, draft.date]) {
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const parsed = new Date(`${value}T12:00:00`)
      if (!Number.isNaN(parsed.getTime())) return value
    }
  }
  return undefined
}

function archiveRecord(
  archive: PlatformIncomeRecord[],
  entry: PlatformIncomeRecord,
  reason: string,
  nowIso: string,
): void {
  const draft = entry.platformIncome
  const existingIndex = archive.findIndex((item) => {
    if (item.id === entry.id) return true
    const itemDraft = item.platformIncome
    if (!draft || !itemDraft) return false
    if (draft.duplicateKey && itemDraft.duplicateKey === draft.duplicateKey) return true
    return incomeDraftsSameTrip(itemDraft, draft)
  })
  if (existingIndex >= 0) {
    const existing = archive[existingIndex]
    archive[existingIndex] = {
      ...existing,
      platformIncome:
        existing.platformIncome && draft
          ? mergeIncomeDraftEnrichment(existing.platformIncome, draft)
          : existing.platformIncome ?? draft,
      archiveReason: existing.archiveReason ?? reason,
      archivedAt: existing.archivedAt ?? nowIso,
    }
    return
  }
  archive.push({ ...entry, status: "archived", archiveReason: reason, archivedAt: nowIso })
}

/**
 * Migración §286 de los pendientes legacy (los 26 de la foto y cualquier
 * otro teléfono): cada ítem termina enlazado a su viaje, creado como
 * viaje una sola vez, o archivado fuera de Earnings con su razón.
 * Idempotente: correrla dos veces no crea un segundo viaje ni duplica
 * el archivo. El id del viaje creado es determinista por captura.
 */
export function migratePlatformIncomeInbox(input: {
  entries: PlatformIncomeRecord[]
  trips: Trip[]
  archive?: PlatformIncomeRecord[]
  deletedTripIds?: Record<string, string> | Set<string>
  pendingFillEntryId?: string | null
  nowIso: string
  fallbackTime: string
}): PlatformIncomeMigrationResult {
  const trips = [...input.trips]
  const archive = [...(input.archive ?? [])]
  const remaining: PlatformIncomeRecord[] = []
  const createdTripIds: string[] = []
  const changedTripIds: string[] = []
  const linkedEntryIds: string[] = []
  const archivedEntryIds: string[] = []
  const archiveReasons: Record<string, string> = {}
  const createdHere = new Set<string>()
  const deleted = input.deletedTripIds
  const isDeleted = (id: string | undefined): boolean => {
    if (!id || !deleted) return false
    return deleted instanceof Set ? deleted.has(id) : Boolean(deleted[id])
  }
  const markChanged = (id: string) => {
    if (!changedTripIds.includes(id)) changedTripIds.push(id)
  }
  const archiveEntry = (entry: PlatformIncomeRecord, reason: string) => {
    archiveRecord(archive, entry, reason, input.nowIso)
    archivedEntryIds.push(entry.id)
    archiveReasons[entry.id] = reason
  }

  for (const entry of input.entries) {
    if (!entry || typeof entry.id !== "string" || !entry.id) {
      const preserved: PlatformIncomeRecord = {
        ...(entry ?? {}),
        id: `archived-${archive.length + 1}-${input.nowIso}`,
      }
      archiveEntry(preserved, "missing_identity")
      continue
    }
    if (input.pendingFillEntryId && entry.id === input.pendingFillEntryId) {
      remaining.push(entry)
      continue
    }
    const draft = entry.platformIncome
    if (!draft || typeof draft !== "object") {
      archiveEntry(entry, "missing_draft")
      continue
    }

    const existingTrip = findTripForPlatformIncome(trips, entry.id, draft)
    if (existingTrip) {
      const index = trips.findIndex((t) => t.id === existingTrip.id)
      const amount = effectiveIncomeAmount(entry, draft)
      trips[index] = attachPlatformIncomeEvidence(existingTrip, entry.id, draft, {
        updateMoneyAmount: createdHere.has(existingTrip.id) && amount > 0 ? amount : undefined,
      })
      markChanged(existingTrip.id)
      linkedEntryIds.push(entry.id)
      continue
    }

    if (isDeleted(entry.tripBackfilledTripId)) {
      archiveEntry({ ...entry, deletedTripId: entry.tripBackfilledTripId }, "deleted_trip")
      continue
    }
    if (!isTripLikeIncomeDraft(draft)) {
      archiveEntry(
        entry,
        draft.documentType === "trip_list" ? "collapsed_group" : "period_document",
      )
      continue
    }
    const date = validIncomeDate(entry, draft)
    if (!date) {
      archiveEntry(entry, "missing_date")
      continue
    }
    const amount = effectiveIncomeAmount(entry, draft)
    if (amount <= 0) {
      archiveEntry(entry, "missing_amount")
      continue
    }
    const trip = buildTripFromPlatformIncome({
      id: `platform-income-${entry.id}`,
      entryId: entry.id,
      amount,
      date,
      draft,
      nowIso: input.nowIso,
      fallbackTime: input.fallbackTime,
    })
    trips.unshift(trip)
    createdHere.add(trip.id)
    createdTripIds.push(trip.id)
    markChanged(trip.id)
    linkedEntryIds.push(entry.id)
  }

  return {
    trips,
    archive,
    remaining,
    createdTripIds,
    changedTripIds,
    linkedEntryIds,
    archivedEntryIds,
    archiveReasons,
  }
}
