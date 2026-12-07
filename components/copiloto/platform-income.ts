/**
 * Versioned, platform-specific income scan contract.
 *
 * Keep this separate from Expense / ReceiptMeta: platform earnings are
 * income records, not expenses, and their line-item semantics must survive
 * the trip from AI extraction to the ledger.
 */

export type IncomePlatform = "uber" | "lyft" | "doordash" | "instacart" | "other" | "unknown"
export type IncomeDocumentType =
  | "income_screenshot"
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
