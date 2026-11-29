import "server-only"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { getSquareSandboxAccessToken } from "@/lib/square/token-service"
import { SQUARE_API_VERSION } from "@/lib/square/oauth"

const SQUARE_API_BASE = "https://connect.squareupsandbox.com/v2"

type CashPaymentInput = {
  userId: string
  clientId: string | null
  reservationId: string | null
  squareCustomerId?: string | null
  amountMinor: number
  cashTenderedMinor: number
  idempotencyKey: string
}

type SquarePayment = {
  id?: string
  status?: string
  created_at?: string
  order_id?: string
  receipt_url?: string
  source_type?: string
  amount_money?: { amount?: number; currency?: string }
  cash_details?: {
    buyer_supplied_money?: { amount?: number; currency?: string }
    change_back_money?: { amount?: number; currency?: string }
  }
}

export type CashPaymentResult =
  | { ok: true; paymentId: string; squarePaymentId: string; status: "completed" | "approved"; changeMinor: number; duplicate?: boolean }
  | { ok: false; reason: "server_not_configured" | "not_connected" | "invalid_reference" | "invalid_amount" | "duplicate_in_progress" | "provider_failed" | "provider_unknown" | "save_failed" }

function mapStatus(status?: string): "completed" | "approved" | "failed" | "cancelled" | "unknown" {
  if (status === "COMPLETED") return "completed"
  if (status === "APPROVED") return "approved"
  if (status === "FAILED") return "failed"
  if (status === "CANCELED") return "cancelled"
  return "unknown"
}

async function squareCreateCashPayment(accessToken: string, input: {
  amountMinor: number
  cashTenderedMinor: number
  idempotencyKey: string
  referenceId: string
  customerId?: string
}) {
  return fetch(SQUARE_API_BASE + "/payments", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + accessToken,
      "Square-Version": SQUARE_API_VERSION,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({
      source_id: "CASH",
      idempotency_key: input.idempotencyKey,
      amount_money: { amount: input.amountMinor, currency: "USD" },
      cash_details: {
        buyer_supplied_money: { amount: input.cashTenderedMinor, currency: "USD" },
      },
      reference_id: input.referenceId,
      ...(input.customerId ? { customer_id: input.customerId } : {}),
      autocomplete: true,
    }),
  })
}

/**
 * Records cash already received by the seller in Square Sandbox. It does not
 * collect a card or initiate a live payment. Only allowlisted response fields
 * are persisted; provider error bodies are never stored.
 */
export async function createSquareSandboxCashPayment(input: CashPaymentInput): Promise<CashPaymentResult> {
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0
    || !Number.isSafeInteger(input.cashTenderedMinor) || input.cashTenderedMinor < input.amountMinor
    || !/^[0-9a-f-]{36}$/i.test(input.idempotencyKey)) {
    return { ok: false, reason: "invalid_amount" }
  }

  const admin = crmSupabaseAdmin()
  if (!admin) return { ok: false, reason: "server_not_configured" }

  const { data: existing, error: existingError } = await admin
    .from("crm_square_payments")
    .select("id,square_payment_id,status,cash_change_minor,amount_minor,cash_tendered_minor,payment_method,client_id,reservation_id,source_snapshot")
    .eq("user_id", input.userId)
    .eq("idempotency_key", input.idempotencyKey)
    .maybeSingle()

  if (existingError) return { ok: false, reason: "save_failed" }
  if (existing && (
    Number(existing.amount_minor) !== input.amountMinor
    || Number(existing.cash_tendered_minor) !== input.cashTenderedMinor
    || existing.payment_method !== "cash"
    || (existing.client_id || null) !== input.clientId
    || (existing.reservation_id || null) !== input.reservationId
    || (existing.source_snapshot?.square_customer_id || null) !== (input.squareCustomerId || null)
  )) return { ok: false, reason: "duplicate_in_progress" }

  if (existing?.square_payment_id && ["completed", "approved"].includes(existing.status)) {
    return {
      ok: true,
      paymentId: existing.id,
      squarePaymentId: existing.square_payment_id,
      status: existing.status,
      changeMinor: Number(existing.cash_change_minor || 0),
      duplicate: true,
    }
  }
  if (existing && !["pending", "unknown"].includes(existing.status)) {
    return { ok: false, reason: "duplicate_in_progress" }
  }

  const token = await getSquareSandboxAccessToken(input.userId)
  if (!token.ok) {
    return { ok: false, reason: token.reason === "server_not_configured" ? "server_not_configured" : "not_connected" }
  }

  let paymentRowId = existing?.id as string | undefined
  if (!existing) {
    const { data: inserted, error: insertError } = await admin
      .from("crm_square_payments")
      .insert({
        user_id: input.userId,
        client_id: input.clientId,
        reservation_id: input.reservationId,
        idempotency_key: input.idempotencyKey,
        amount_minor: input.amountMinor,
        currency: "USD",
        payment_method: "cash",
        status: "pending",
        cash_tendered_minor: input.cashTenderedMinor,
        cash_change_minor: input.cashTenderedMinor - input.amountMinor,
        source_snapshot: {
          source: "claris",
          payment_method: "cash",
          client_id: input.clientId,
          reservation_id: input.reservationId,
          square_customer_id: input.squareCustomerId || null,
        },
        receipt_choice: "none",
        receipt_status: "not_requested",
      })
      .select("id")
      .single()

    if (insertError || !inserted) return { ok: false, reason: "duplicate_in_progress" }
    paymentRowId = inserted.id
  }
  const inserted = { id: paymentRowId! }

  const response = await (async () => {
    try {
      return await squareCreateCashPayment(token.accessToken, {
        amountMinor: input.amountMinor,
        cashTenderedMinor: input.cashTenderedMinor,
        idempotencyKey: input.idempotencyKey,
        referenceId: inserted.id,
        customerId: input.squareCustomerId || undefined,
      })
    } catch {
      return null
    }
  })()

  if (!response) {
    await admin.from("crm_square_payments").update({ status: "unknown" })
      .eq("id", inserted.id).eq("user_id", input.userId)
    return { ok: false, reason: "provider_unknown" }
  }

  if (!response.ok) {
    await admin.from("crm_square_payments").update({ status: "failed" })
      .eq("id", inserted.id).eq("user_id", input.userId)
    return { ok: false, reason: "provider_failed" }
  }

  let payment: SquarePayment | undefined
  try {
    const body = await response.json() as { payment?: SquarePayment }
    payment = body.payment
  } catch {}

  if (!payment?.id) {
    await admin.from("crm_square_payments").update({ status: "unknown" })
      .eq("id", inserted.id).eq("user_id", input.userId)
    return { ok: false, reason: "provider_unknown" }
  }

  const returnedAmount = payment.amount_money?.amount
  const returnedCurrency = payment.amount_money?.currency
  const returnedSource = payment.source_type
  if (returnedAmount !== input.amountMinor || returnedCurrency !== "USD" || returnedSource !== "CASH") {
    await admin.from("crm_square_payments").update({
      square_payment_id: payment.id,
      status: "unknown",
      square_response: {
        id: payment.id,
        status: payment.status || "UNKNOWN",
        amount_minor: Number.isSafeInteger(returnedAmount) ? returnedAmount : null,
        currency: returnedCurrency || null,
        source_type: returnedSource || null,
      },
    }).eq("id", inserted.id).eq("user_id", input.userId)
    return { ok: false, reason: "provider_unknown" }
  }

  const status = mapStatus(payment.status)
  const squareChange = Number(payment.cash_details?.change_back_money?.amount)
  const changeMinor = Number.isSafeInteger(squareChange) && squareChange >= 0
    ? squareChange
    : input.cashTenderedMinor - input.amountMinor
  const safeResponse = {
    id: payment.id,
    status: payment.status || "UNKNOWN",
    ...(payment.created_at ? { created_at: payment.created_at } : {}),
    ...(payment.order_id ? { order_id: payment.order_id } : {}),
    ...(payment.receipt_url ? { receipt_url: payment.receipt_url } : {}),
    amount_minor: returnedAmount,
    currency: returnedCurrency,
    source_type: returnedSource,
    cash_change_minor: changeMinor,
  }

  const { error: updateError } = await admin.from("crm_square_payments").update({
    square_payment_id: payment.id,
    square_order_id: payment.order_id || null,
    status,
    cash_change_minor: changeMinor,
    square_response: safeResponse,
  }).eq("id", inserted.id).eq("user_id", input.userId)

  if (updateError) return { ok: false, reason: "save_failed" }
  if (status === "unknown") return { ok: false, reason: "provider_unknown" }
  if (status === "failed" || status === "cancelled") return { ok: false, reason: "provider_failed" }

  return { ok: true, paymentId: inserted.id, squarePaymentId: payment.id, status, changeMinor }
}
