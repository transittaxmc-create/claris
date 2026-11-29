import test from "node:test"
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import {
  canRecoverWebhookEvent,
  hasSingleMerchantOwner,
  isWebhookEventLocked,
  shouldIgnoreStalePaymentEvent,
  squarePaymentMatchesLedger,
  verifySquareWebhookSignature,
} from "../lib/square/webhook-security.mjs"

test("Square HMAC validates the exact configured notification URL and raw body", () => {
  const rawBody = '{"event_id":"evt-123","type":"payment.updated"}'
  const notificationUrl = "https://claris.example.com/api/square/webhooks"
  const key = "sandbox-signature-test-key"
  const signature = createHmac("sha256", key).update(notificationUrl + rawBody, "utf8").digest("base64")

  assert.equal(verifySquareWebhookSignature(rawBody, signature, notificationUrl, key), true)
  assert.equal(verifySquareWebhookSignature(rawBody + " ", signature, notificationUrl, key), false)
  assert.equal(verifySquareWebhookSignature(rawBody, signature, notificationUrl + "/", key), false)
  assert.equal(verifySquareWebhookSignature(rawBody, signature, notificationUrl, "wrong-key"), false)
  assert.equal(verifySquareWebhookSignature(rawBody, "invalid", notificationUrl, key), false)
})

test("Event inbox deduplication and processing leases distinguish duplicates from recoverable events", () => {
  const now = Date.parse("2026-11-29T12:00:00.000Z")
  const future = "2026-11-29T12:01:00.000Z"
  const expired = "2026-11-29T11:59:00.000Z"

  assert.equal(isWebhookEventLocked("processed", null, now), true)
  assert.equal(isWebhookEventLocked("ignored", null, now), true)
  assert.equal(isWebhookEventLocked("processing", future, now), true)
  assert.equal(isWebhookEventLocked("processing", expired, now), false)
  assert.equal(canRecoverWebhookEvent("failed", null, now), true)
  assert.equal(canRecoverWebhookEvent("received", null, now), true)
  assert.equal(canRecoverWebhookEvent("processing", expired, now), true)
  assert.equal(canRecoverWebhookEvent("processing", future, now), false)
  assert.equal(canRecoverWebhookEvent("processed", null, now), false)
})

test("Merchant ownership must resolve to exactly one Sandbox CRM user", () => {
  assert.equal(hasSingleMerchantOwner(0), false)
  assert.equal(hasSingleMerchantOwner(1), true)
  assert.equal(hasSingleMerchantOwner(2), false)
})

test("Webhook payment must match ledger amount, currency, tender and configured location", () => {
  const ledgerCash = { payment_method: "cash", amount_minor: 1250, currency: "USD", cash_tendered_minor: 1500, cash_change_minor: 250 }
  const cash = { source_type: "CASH", amount_money: { amount: 1250, currency: "USD" }, location_id: "LOC-1", cash_details: { buyer_supplied_money: { amount: 1500, currency: "USD" }, change_back_money: { amount: 250, currency: "USD" } } }
  assert.equal(squarePaymentMatchesLedger(cash, ledgerCash, "LOC-1"), true)
  assert.equal(squarePaymentMatchesLedger({ ...cash, location_id: "LOC-2" }, ledgerCash, "LOC-1"), false)
  assert.equal(squarePaymentMatchesLedger({ ...cash, amount_money: { amount: 1251, currency: "USD" } }, ledgerCash, "LOC-1"), false)
  assert.equal(squarePaymentMatchesLedger({ ...cash, amount_money: { amount: 1250, currency: "CAD" } }, ledgerCash, "LOC-1"), false)
  assert.equal(squarePaymentMatchesLedger({ ...cash, source_type: "CARD" }, ledgerCash, "LOC-1"), false)

  const ledgerCard = { payment_method: "card", amount_minor: "1250", currency: "USD" }
  assert.equal(squarePaymentMatchesLedger({ ...cash, source_type: "CARD" }, ledgerCard, "LOC-1"), true)
})

test("Out-of-order and terminal payment events cannot regress a completed payment", () => {
  const current = "2026-11-29T11:59:00.000Z"
  const newer = "2026-11-29T12:00:00.000Z"
  const older = "2026-11-29T11:58:00.000Z"

  assert.equal(shouldIgnoreStalePaymentEvent("pending", "completed", current, newer), false)
  assert.equal(shouldIgnoreStalePaymentEvent("completed", "pending", current, newer), true)
  assert.equal(shouldIgnoreStalePaymentEvent("completed", "failed", current, newer), true)
  assert.equal(shouldIgnoreStalePaymentEvent("pending", "approved", current, older), true)
  assert.equal(shouldIgnoreStalePaymentEvent("approved", "pending", current, current), true)
  assert.equal(shouldIgnoreStalePaymentEvent("pending", "completed", current, current), false)
})
