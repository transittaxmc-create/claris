export type SquareWebhookPayment = {
  source_type?: string
  amount_money?: { amount?: number; currency?: string }
  location_id?: string
  cash_details?: {
    buyer_supplied_money?: { amount?: number; currency?: string }
    change_back_money?: { amount?: number; currency?: string }
  }
}

export type SquareLedgerPayment = {
  payment_method: string
  amount_minor: number | string
  currency: string
  cash_tendered_minor?: number | string | null
  cash_change_minor?: number | string | null
}

export function verifySquareWebhookSignature(rawBody: string, signature: string, notificationUrl: string, signatureKey: string): boolean
export function hasSingleMerchantOwner(ownerCount: number): boolean
export function isWebhookEventLocked(status: string, lockUntil: string | null, nowMs: number): boolean
export function canRecoverWebhookEvent(status: string, lockUntil: string | null, nowMs: number): boolean
export function squarePaymentMatchesLedger(payment: SquareWebhookPayment, ledger: SquareLedgerPayment, configuredLocationId: string): boolean
export function shouldIgnoreStalePaymentEvent(currentStatus: string, incomingStatus: string, currentUpdatedAt: string | null, incomingUpdatedAt: string | null): boolean
