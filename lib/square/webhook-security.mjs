import { createHmac, timingSafeEqual } from "node:crypto"

/**
 * @typedef {{ source_type?: string, amount_money?: { amount?: number, currency?: string }, location_id?: string, cash_details?: { buyer_supplied_money?: { amount?: number, currency?: string }, change_back_money?: { amount?: number, currency?: string } } }} SquareWebhookPayment
 * @typedef {{ payment_method: string, amount_minor: number|string, currency: string, cash_tendered_minor?: number|string|null, cash_change_minor?: number|string|null }} SquareLedgerPayment
 */

export function verifySquareWebhookSignature(rawBody, signature, notificationUrl, signatureKey) {
  if (!rawBody || !signature || !notificationUrl || !signatureKey) return false
  const expected = createHmac("sha256", signatureKey)
    .update(notificationUrl + rawBody, "utf8")
    .digest()
  const received = Buffer.from(signature, "base64")
  return received.length === expected.length && timingSafeEqual(received, expected)
}

export function hasSingleMerchantOwner(ownerCount) {
  return ownerCount === 1
}

export function isWebhookEventLocked(status, lockUntil, nowMs) {
  return status === "processed" || status === "ignored"
    || (status === "processing" && Boolean(lockUntil) && Date.parse(lockUntil) > nowMs)
}

export function canRecoverWebhookEvent(status, lockUntil, nowMs) {
  if (status === "processed" || status === "ignored") return false
  if (status === "received" || status === "failed") return true
  return status === "processing" && (!lockUntil || !Number.isFinite(Date.parse(lockUntil)) || Date.parse(lockUntil) <= nowMs)
}

/** @param {SquareWebhookPayment} payment @param {SquareLedgerPayment} ledger */
export function squarePaymentMatchesLedger(payment, ledger, configuredLocationId) {
  const expectedSource = ledger.payment_method === "cash" ? "CASH" : "CARD"
  const amountMinor = Number(ledger.amount_minor)
  const coreMatches = payment.amount_money?.amount === amountMinor
    && payment.amount_money?.currency === ledger.currency
    && payment.source_type === expectedSource
    && Boolean(configuredLocationId)
    && payment.location_id === configuredLocationId

  if (!coreMatches || expectedSource !== "CASH") return coreMatches

  const expectedTender = Number(ledger.cash_tendered_minor ?? amountMinor)
  const expectedChange = Number(ledger.cash_change_minor ?? Math.max(0, expectedTender - amountMinor))
  const actualTender = payment.cash_details?.buyer_supplied_money
  const actualChange = Number(payment.cash_details?.change_back_money?.amount ?? 0)
  return actualTender?.amount === expectedTender
    && actualTender?.currency === ledger.currency
    && actualChange === expectedChange
}

const STATUS_RANK = {
  unknown: -1,
  pending: 0,
  approved: 1,
  completed: 2,
  failed: 2,
  cancelled: 2,
}

export function shouldIgnoreStalePaymentEvent(currentStatus, incomingStatus, currentUpdatedAt, incomingUpdatedAt) {
  const currentRank = STATUS_RANK[currentStatus] ?? -1
  const incomingRank = STATUS_RANK[incomingStatus] ?? -1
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
