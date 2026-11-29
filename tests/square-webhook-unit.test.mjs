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

test("Square signature matches exact URL and raw body, and rejects tampering", () => {
  const url = "https://example.test/api/square/webhooks"
  const body = '{"event_id":"evt_123","type":"payment.updated"}'
  const key = "sandbox-webhook-signature-test-key"
  const signature = createHmac("sha256", key).update(url + body, "utf8").digest("base64")
  assert.equal(verifySquareWebhookSignature(body, signature, url, key), true)
  assert.equal(verifySquareWebhookSignature(body + " ", signature, url, key), false)
  assert.equal(verifySquareWebhookSignature(body, signature, url + "/", key), false)
  assert.equal(verifySquareWebhookSignature(body, signature, url, "wrong-key"), false)
})

test("Webhook event locks prevent concurrent processing and allow expired recovery", () => {
  const now = Date.parse("2026-11-28T12:00:00.000Z")
  assert.equal(isWebhookEventLocked("processing", "2026-11-28T12:01:00.000Z", now), true)
  assert.equal(isWebhookEventLocked("processed", null, now), true)
  assert.equal(canRecoverWebhookEvent("processing", "2026-11-28T11:59:00.000Z", now), true)
  assert.equal(canRecoverWebhookEvent("processing", "2026-11-28T12:01:00.000Z", now), false)
  assert.equal(canRecoverWebhookEvent("failed", null, now), true)
  assert.equal(canRecoverWebhookEvent("processed", null, now), false)
})

test("Merchant ownership is accepted only when exactly one CRM seller owns the Square merchant", () => {
  assert.equal(hasSingleMerchantOwner(1), true)
  assert.equal(hasSingleMerchantOwner(0), false)
  assert.equal(hasSingleMerchantOwner(2), false)
})

test("Payment reconciliation checks exact amount, currency, source type and Sandbox location", () => {
  const payment = {
    source_type: "CARD",
    amount_money: { amount: 2500, currency: "USD" },
    location_id: "sandbox-location",
  }
  const ledger = { payment_method: "card", amount_minor: 2500, currency: "USD" }
  assert.equal(squarePaymentMatchesLedger(payment, ledger, "sandbox-location"), true)
  assert.equal(squarePaymentMatchesLedger(payment, ledger, "other-location"), false)
  assert.equal(squarePaymentMatchesLedger({ ...payment, source_type: "CASH" }, ledger, "sandbox-location"), false)
  assert.equal(squarePaymentMatchesLedger({ ...payment, amount_money: { amount: 2501, currency: "USD" } }, ledger, "sandbox-location"), false)
  assert.equal(squarePaymentMatchesLedger({ ...payment, amount_money: { amount: 2500, currency: "EUR" } }, ledger, "sandbox-location"), false)

  const cashPayment = {
    source_type: "CASH",
    amount_money: { amount: 2500, currency: "USD" },
    location_id: "sandbox-location",
    cash_details: { buyer_supplied_money: { amount: 3000, currency: "USD" }, change_back_money: { amount: 500, currency: "USD" } },
  }
  const cashLedger = { payment_method: "cash", amount_minor: 2500, currency: "USD", cash_tendered_minor: 3000, cash_change_minor: 500 }
  assert.equal(squarePaymentMatchesLedger(cashPayment, cashLedger, "sandbox-location"), true)
  assert.equal(squarePaymentMatchesLedger({ ...cashPayment, cash_details: { ...cashPayment.cash_details, buyer_supplied_money: { amount: 2999, currency: "USD" } } }, cashLedger, "sandbox-location"), false)
  assert.equal(squarePaymentMatchesLedger({ ...cashPayment, cash_details: { ...cashPayment.cash_details, change_back_money: { amount: 499, currency: "USD" } } }, cashLedger, "sandbox-location"), false)
})

test("Payment status never regresses, even when a delayed event has a newer timestamp or no timestamp", () => {
  assert.equal(shouldIgnoreStalePaymentEvent("approved", "pending", "2026-11-28T12:00:00Z", "2026-11-28T12:01:00Z"), true)
  assert.equal(shouldIgnoreStalePaymentEvent("approved", "pending", "2026-11-28T12:00:00Z", null), true)
  assert.equal(shouldIgnoreStalePaymentEvent("pending", "completed", "2026-11-28T12:00:00Z", "2026-11-28T12:01:00Z"), false)
  assert.equal(shouldIgnoreStalePaymentEvent("completed", "failed", "2026-11-28T12:00:00Z", "2026-11-28T12:01:00Z"), true)
  assert.equal(shouldIgnoreStalePaymentEvent("pending", "approved", "2026-11-28T12:00:00Z", "2026-11-28T12:00:00Z"), false)
})
