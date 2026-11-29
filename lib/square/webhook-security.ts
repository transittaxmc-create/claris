import { createHmac, timingSafeEqual } from "node:crypto"

export type SquareWebhookPayment = {
  source_type?: string
  amount_money?: { amount?: number; currency?: string }
  location_id?: string
  cash_details?: { change_back_money?: { amount?: number } }
}

export type SquareLedgerPayment = {
  payment_method: string
  amount_minor: number | string
  currency: string
  cash_tendered_minor?: number | string | null
}

export function verifySquareWebhookSignature(
  rawBody: string,
  signature: string,
  notificationUrl: string,
  signatureKey: string,
): boolean {
  if (!rawBody || !signature || !notificationUrl || !signatureKey) return false
  const expected = createHmac("sha256", signatureKey)
    .update(notificationUrl + rawBody, "utf8")
    .digest()
  const received = Buffer.from(signature, "base64")
  return received.length === expected.length && timingSafeEqual(received, expected)
}

export function hasSingleMerchantOwner(ownerCount: number): boolean {
  return ownerCount === 1
}

export function isWebhookEventLocked(status: string, lockUntil: string | null, nowMs: number): boolean {
  return status === "processed" || status === "ignored"
    || (status === "processing" && Boolean(lockUntil) && Date.parse(lockUntil!) > nowMs)
}

export function canRecoverWebhookEvent(status: string, lockUntil: string | null, nowMs: number): boolean {
  if (status === "processed" || status === "ignored") return false
  if (status === "received" || status === "failed") return true
  return status === "processing" && (!lockUntil || !Number.isFinite(Date.parse(lockUntil)) || Date.parse(lockUntil) <= nowMs)
}

export function squarePaymentMatchesLedger(
  payment: SquareWebhookPayment,
  ledger: SquareLedgerPayment,
  configuredLocationId: string,
): boolean {
  const expectedSource = ledger.payment_method === "cash" ? "CASH" : "CARD"
  const baseMatches = payment.amount_money?.amount === Number(ledger.amount_minor)
    && payment.amount_money?.currency === ledger.currency
    && payment.source_type === expectedSource
    && Boolean(configuredLocationId)
    && payment.location_id === configuredLocationId
  if (!baseMatches) return false

  if (ledger.payment_method === "cash") {
    const providerChange = payment.cash_details?.change_back_money?.amount
    const expectedChange = Number(ledger.cash_tendered_minor ?? ledger.amount_minor) - Number(ledger.amount_minor)
    if (providerChange !== undefined && (!Number.isSafeInteger(providerChange) || providerChange !== expectedChange)) return false
  }
  return true
}

const STATUS_RANK: Record<string, number> = {
  unknown: -1,
  pending: 0,
  approved: 1,
  completed: 2,
  failed: 2,
  cancelled: 2,
}

export function shouldIgnoreStalePaymentEvent(
  currentStatus: string,
  incomingStatus: string,
  currentUpdatedAt: string | null,
  incomingUpdatedAt: string | null,
): boolean {
  const currentRank = STATUS_RANK[currentStatus] ?? -1
  const incomingRank = STATUS_RANK[incomingStatus] ?? -1
  // Status must never move backwards, even when the provider omits timestamps
  // or delivers a delayed event with a misleadingly newer timestamp.
  if (incomingRank < currentRank) return true

  if (currentUpdatedAt && incomingUpdatedAt) {
    const currentMs = Date.parse(currentUpdatedAt)
    const incomingMs = Date.parse(incomingUpdatedAt)
    if (Number.isFinite(currentMs) && Number.isFinite(incomingMs)) {
      if (incomingMs < currentMs) return true
      if (incomingMs === currentMs && incomingRank <= currentRank) return true
    }
  }
  const terminal = ["completed", "failed", "cancelled"]
  return terminal.includes(currentStatus) && incomingStatus !== currentStatus
}
