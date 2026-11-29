import "server-only"

import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { getSquareSandboxAccessToken } from "@/lib/square/token-service"
import { SQUARE_API_VERSION } from "@/lib/square/oauth"

type ReservationForPayment = {
  id: string
  client_id: string | null
  fare: number | string | null
  tolls: number | string | null
  fare_all_in: boolean | null
  wait_minutes: string | null
  pickup_kind: string | null
  paid: boolean
}

export type SquarePaymentInput = {
  userId: string
  reservation: ReservationForPayment
  squareCustomerId?: string | null
  method: "cash" | "card"
  sourceId?: string
  verificationToken?: string
  cashTenderedMinor?: number
  idempotencyKey: string
  expectedAmountMinor: number
  receiptChoice: "print" | "text" | "email" | "none"
}

export type SquarePaymentResult =
  | { ok: true; paymentId: string; status: "approved" | "completed" | "pending" | "unknown"; amountMinor: number; cashChangeMinor: number | null; receiptUrl: string | null; replayed: boolean; reservationUpdated: boolean | null }
  | { ok: false; reason: "server_not_configured" | "not_connected" | "invalid_amount" | "amount_mismatch" | "invalid_cash_tender" | "already_paid" | "idempotency_conflict" | "square_payment_failed" | "ledger_write_failed" | "provider_unknown" }

const SQUARE_API_BASE = "https://connect.squareupsandbox.com/v2"

function moneyToMinor(value: unknown) {
  const amount = typeof value === "string" ? Number(value) : Number(value ?? 0)
  if (!Number.isFinite(amount) || amount < 0) return 0
  return Math.round((amount + Number.EPSILON) * 100)
}

export function calculateChargeMinor(reservation: ReservationForPayment) {
  const fare = Number(reservation.fare) || 0
  const tolls = Number(reservation.tolls) || 0
  const wait = Number(reservation.wait_minutes) || 0
  const grace = reservation.pickup_kind === "airport" ? 30 : 15
  const waitFee = Math.max(0, wait - grace)
  const total = reservation.fare_all_in
    ? fare
    : fare + tolls + waitFee
  return moneyToMinor(total)
}

function mapSquareStatus(status: string | undefined): "approved" | "completed" | "pending" | "failed" | "cancelled" | "unknown" {
  if (status === "APPROVED") return "approved"
  if (status === "COMPLETED") return "completed"
  if (status === "PENDING") return "pending"
  if (status === "FAILED") return "failed"
  if (status === "CANCELED") return "cancelled"
  return "unknown"
}

async function markReservationPaid(
  admin: NonNullable<ReturnType<typeof crmSupabaseAdmin>>,
  input: SquarePaymentInput,
  paymentId: string,
  cashChangeMinor: number | null,
) {
  const now = new Date()
  const patch = {
    paid: true,
    paid_at: now.toISOString(),
    status: "Completed",
    payment_method: input.method === "cash" ? "Efectivo" : "Square",
    pay_ref: paymentId,
    pay_via: input.method === "cash" ? "Square Cash Record (Sandbox)" : "Square Sandbox API",
    cash_tendered: input.method === "cash" ? (input.cashTenderedMinor ?? input.expectedAmountMinor) / 100 : null,
    cash_change: input.method === "cash" ? (cashChangeMinor ?? 0) / 100 : null,
    receipt_choice: input.receiptChoice,
    updated_at: now.toISOString(),
  }
  const { error } = await admin.from("crm_reservations")
    .update(patch)
    .eq("id", input.reservation.id)
    .eq("user_id", input.userId)
  return !error
}

/**
 * Server-only CreatePayment. The amount is calculated from the owned
 * reservation, never accepted from the browser. Card source IDs must be
 * one-time Web Payments SDK tokens; raw card data is never accepted.
 */
export async function createSquarePayment(input: SquarePaymentInput): Promise<SquarePaymentResult> {
  if (input.reservation.paid) return { ok: false, reason: "already_paid" }
  const amountMinor = calculateChargeMinor(input.reservation)
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) return { ok: false, reason: "invalid_amount" }
  if (!Number.isSafeInteger(input.expectedAmountMinor) || input.expectedAmountMinor !== amountMinor) return { ok: false, reason: "amount_mismatch" }

  let cashTenderedMinor: number | null = null
  let cashChangeMinor: number | null = null
  if (input.method === "cash") {
    cashTenderedMinor = input.cashTenderedMinor ?? amountMinor
    if (!Number.isSafeInteger(cashTenderedMinor) || cashTenderedMinor < amountMinor) {
      return { ok: false, reason: "invalid_cash_tender" }
    }
    cashChangeMinor = cashTenderedMinor - amountMinor
  } else if (!input.sourceId || input.sourceId.length > 2048) {
    return { ok: false, reason: "square_payment_failed" }
  }

  const locationId = process.env.SQUARE_SANDBOX_LOCATION_ID
  if (!locationId) return { ok: false, reason: "server_not_configured" }

  const admin = crmSupabaseAdmin()
  if (!admin) return { ok: false, reason: "server_not_configured" }
  const token = await getSquareSandboxAccessToken(input.userId)
  if (!token.ok) {
    return { ok: false, reason: token.reason === "server_not_configured" ? "server_not_configured" : "not_connected" }
  }

  const { data: existing, error: existingError } = await admin
    .from("crm_square_payments")
    .select("id,square_payment_id,status,amount_minor,payment_method,reservation_id,cash_tendered_minor,cash_change_minor,receipt_choice")
    .eq("user_id", input.userId)
    .eq("idempotency_key", input.idempotencyKey)
    .maybeSingle()

  if (existingError) return { ok: false, reason: "ledger_write_failed" }
  if (existing) {
    if (
      Number(existing.amount_minor) !== amountMinor ||
      existing.payment_method !== input.method ||
      existing.reservation_id !== input.reservation.id ||
      Number(existing.cash_tendered_minor ?? 0) !== Number(cashTenderedMinor ?? 0) ||
      existing.receipt_choice !== input.receiptChoice
    ) {
      return { ok: false, reason: "idempotency_conflict" }
    }
    if (existing.square_payment_id && existing.status !== "pending") {
      if (existing.status === "failed" || existing.status === "cancelled") return { ok: false, reason: "square_payment_failed" }
      const reservationUpdated = existing.status === "completed"
        ? await markReservationPaid(admin, input, existing.square_payment_id, existing.cash_change_minor ?? cashChangeMinor)
        : null
      return {
        ok: true,
        paymentId: existing.square_payment_id,
        status: existing.status === "approved" || existing.status === "completed" || existing.status === "pending" ? existing.status : "unknown",
        amountMinor,
        cashChangeMinor,
        receiptUrl: null,
        replayed: true,
        reservationUpdated,
      }
    }
  }

  let paymentLedgerId = existing?.id as string | undefined
  if (!existing) {
    const { data: inserted, error: insertError } = await admin.from("crm_square_payments").insert({
      user_id: input.userId,
      client_id: input.reservation.client_id,
      reservation_id: input.reservation.id,
      idempotency_key: input.idempotencyKey,
      amount_minor: amountMinor,
      currency: "USD",
      payment_method: input.method,
      status: "pending",
      cash_tendered_minor: cashTenderedMinor,
      cash_change_minor: cashChangeMinor,
      receipt_choice: input.receiptChoice,
      receipt_status: "not_requested",
      source_snapshot: { reservation_id: input.reservation.id, payment_method: input.method },
    }).select("id").single()

    if (!insertError && inserted) {
      paymentLedgerId = inserted.id
    } else {
      // A concurrent retry may have inserted the same user-scoped key.
      const { data: raced } = await admin.from("crm_square_payments")
        .select("id,square_payment_id,status,amount_minor,payment_method,reservation_id,cash_tendered_minor,cash_change_minor,receipt_choice")
        .eq("user_id", input.userId)
        .eq("idempotency_key", input.idempotencyKey)
        .maybeSingle()
      if (!raced) return { ok: false, reason: "ledger_write_failed" }
      if (Number(raced.amount_minor) !== amountMinor || raced.payment_method !== input.method || raced.reservation_id !== input.reservation.id || Number(raced.cash_tendered_minor ?? 0) !== Number(cashTenderedMinor ?? 0) || raced.receipt_choice !== input.receiptChoice) {
        return { ok: false, reason: "idempotency_conflict" }
      }
      paymentLedgerId = raced.id
      if (raced.square_payment_id && raced.status !== "pending") {
        if (raced.status === "failed" || raced.status === "cancelled") return { ok: false, reason: "square_payment_failed" }
        const reservationUpdated = raced.status === "completed"
          ? await markReservationPaid(admin, input, raced.square_payment_id, raced.cash_change_minor ?? cashChangeMinor)
          : null
        return {
          ok: true,
          paymentId: raced.square_payment_id,
          status: raced.status === "approved" || raced.status === "completed" || raced.status === "pending" ? raced.status : "unknown",
          amountMinor,
          cashChangeMinor,
          receiptUrl: null,
          replayed: true,
          reservationUpdated,
        }
      }
    }
  }
  if (!paymentLedgerId) return { ok: false, reason: "ledger_write_failed" }

  const requestBody: Record<string, unknown> = {
    source_id: input.method === "cash" ? "CASH" : input.sourceId,
    idempotency_key: input.idempotencyKey,
    amount_money: { amount: amountMinor, currency: "USD" },
    location_id: locationId,
    autocomplete: true,
    reference_id: paymentLedgerId,
    ...(input.squareCustomerId ? { customer_id: input.squareCustomerId } : {}),
    ...(input.verificationToken && input.method === "card" ? { verification_token: input.verificationToken } : {}),
    ...(input.method === "cash" ? {
      cash_details: { buyer_supplied_money: { amount: cashTenderedMinor, currency: "USD" } },
    } : {}),
  }

  let response: Response
  try {
    response = await fetch(`${SQUARE_API_BASE}/payments`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token.accessToken}`,
        "Square-Version": SQUARE_API_VERSION,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(requestBody),
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    })
  } catch {
    await admin.from("crm_square_payments").update({ status: "unknown" })
      .eq("user_id", input.userId).eq("idempotency_key", input.idempotencyKey)
    return { ok: false, reason: "provider_unknown" }
  }

  if (!response.ok) {
    let errorCode = "SQUARE_ERROR"
    try {
      const body = await response.json() as { errors?: { code?: string }[] }
      errorCode = body.errors?.[0]?.code || errorCode
    } catch {}
    await admin.from("crm_square_payments").update({
      status: "failed",
      square_response: { error_code: errorCode },
    }).eq("user_id", input.userId).eq("idempotency_key", input.idempotencyKey)
    return { ok: false, reason: "square_payment_failed" }
  }

  let payload: {
    payment?: {
      id?: string
      status?: string
      receipt_url?: string
      location_id?: string
      created_at?: string
      updated_at?: string
      source_type?: string
      amount_money?: { amount?: number; currency?: string }
      reference_id?: string
      cash_details?: { change_back_money?: { amount?: number } }
    }
  }
  try {
    payload = await response.json()
  } catch {
    await admin.from("crm_square_payments").update({ status: "unknown" })
      .eq("user_id", input.userId).eq("idempotency_key", input.idempotencyKey)
    return { ok: false, reason: "provider_unknown" }
  }
  const payment = payload.payment
  if (!payment?.id) {
    await admin.from("crm_square_payments").update({ status: "unknown" })
      .eq("user_id", input.userId).eq("idempotency_key", input.idempotencyKey)
    return { ok: false, reason: "provider_unknown" }
  }

  const expectedSource = input.method === "cash" ? "CASH" : "CARD"
  if (payment.amount_money?.amount !== amountMinor || payment.amount_money?.currency !== "USD" || payment.source_type !== expectedSource || payment.reference_id !== paymentLedgerId) {
    await admin.from("crm_square_payments").update({
      square_payment_id: payment.id,
      status: "unknown",
      square_response: {
        status: payment.status || "UNKNOWN",
        amount_minor: Number.isSafeInteger(payment.amount_money?.amount) ? payment.amount_money?.amount : null,
        currency: payment.amount_money?.currency || null,
        source_type: payment.source_type || null,
        reference_id: payment.reference_id || null,
        location_id: payment.location_id || locationId,
      },
    }).eq("user_id", input.userId).eq("idempotency_key", input.idempotencyKey)
    return {
      ok: true,
      paymentId: payment.id,
      status: "unknown",
      amountMinor,
      cashChangeMinor,
      receiptUrl: null,
      replayed: false,
      reservationUpdated: null,
    }
  }

  const status = mapSquareStatus(payment.status)
  const providerChange = payment.cash_details?.change_back_money?.amount
  if (input.method === "cash" && typeof providerChange === "number" && providerChange >= 0) {
    cashChangeMinor = providerChange
  }
  const { error: updateError } = await admin.from("crm_square_payments").update({
    square_payment_id: payment.id,
    status,
    cash_change_minor: cashChangeMinor,
    square_response: {
      status: payment.status || "UNKNOWN",
      receipt_url: payment.receipt_url || null,
      location_id: payment.location_id || locationId,
      created_at: payment.created_at || null,
      updated_at: payment.updated_at || null,
    },
  }).eq("user_id", input.userId).eq("idempotency_key", input.idempotencyKey)

  if (updateError) return { ok: false, reason: "provider_unknown" }
  if (status === "failed" || status === "cancelled") return { ok: false, reason: "square_payment_failed" }
  const reservationUpdated = status === "completed"
    ? await markReservationPaid(admin, input, payment.id, cashChangeMinor)
    : null
  return {
    ok: true,
    paymentId: payment.id,
    status,
    amountMinor,
    cashChangeMinor,
    receiptUrl: payment.receipt_url || null,
    replayed: false,
    reservationUpdated,
  }
}
