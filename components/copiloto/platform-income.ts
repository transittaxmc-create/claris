/**
 * Versioned, platform-specific income scan contract.
 *
 * Keep this separate from Expense / ReceiptMeta: platform earnings are
 * income records, not expenses, and their line-item semantics must survive
 * the trip from AI extraction to the ledger.
 */
import type { Platform, Trip } from "./types"

export type IncomePlatform = "uber" | "lyft" | "doordash" | "instacart" | "other" | "unknown"
export type IncomeDocumentType =
  | "trip_receipt"
  | "trip_summary"
  | "earnings_summary"
  | "weekly_statement"
  | "adjustment"
  | "voucher"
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
  evidence?: {
    bucket: "crm-client-photos"
    path: string
    sha256: string
    mimeType: string
    byteSize: number
    savedAt: string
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
  amountDerivedFromLineItems?: boolean
  pickup?: string
  dropoff?: string
  durationMinutes?: number
  distance?: number
  distanceUnit?: "mi" | "km" | "unknown"
  tripId?: string
  lineItems: PlatformIncomeLine[]
  grossAmount?: number
  deductionsTotal?: number
  netAmount?: number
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
}): string {
  const platform = input.platform || "unknown"
  const imageHash = String(input.imageHash || "").trim().toLowerCase()
  if (imageHash) return `image:${imageHash}`
  const tripId = String(input.tripId || "").trim().toLowerCase()
  if (tripId) return `trip:${platform}:${tripId}`
  const cents = toCents(input.displayedTotal)
  return [
    "semantic",
    platform,
    input.documentType || "unknown",
    String(input.date || "").slice(0, 10),
    cents == null ? "no-total" : String(cents),
  ].join(":")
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
export function incomeTripAmounts(draft: PlatformIncomeDraft, fallbackAmount: number): IncomeTripAmounts {
  const lines = Array.isArray(draft?.lineItems) ? draft.lineItems : []
  const sumKind = (kind: IncomeLineKind) =>
    round2cents(lines.filter((l) => l.kind === kind).reduce((s, l) => s + (Number(l.amount) || 0), 0))
  const tips = Math.max(0, sumKind("tip"))
  const toll = Math.max(0, sumKind("toll"))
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

  const grossFinal: number = gross ?? netTarget
  const feeFinal: number = fee ?? 0
  const platform = registerPlatformForIncome(draft.platform)
  const tollCounts = platform !== "Uber" && platform !== "Lyft"
  const earnings = round2cents(grossFinal - tips - (tollCounts ? toll : 0))
  return { earnings, tips, toll, platformFee: feeFinal }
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
    platformFee: amounts.platformFee,
    pickup: draft.pickup || "",
    dropoff: draft.dropoff || "",
    time,
    ref: draft.tripId || draft.voucherNo || draft.confirmationNo || draft.referenceId || "",
    status: "pending",
    createdAt: input.nowIso,
    raw: {
      source: "platform-income-scan",
      platformIncomeId: input.entryId,
      ...(draft.duplicateKey ? { incomeDuplicateKey: draft.duplicateKey } : {}),
      ...(date ? { datetime: `${date}T${time}` } : {}),
    },
  }
}
