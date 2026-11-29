import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { createSquarePayment } from "@/lib/square/payment-service"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const RECEIPT_CHOICES = new Set(["print", "text", "email", "none"])

export async function POST(request: Request) {
  const origin = request.headers.get("origin")
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "invalid_origin" }, { status: 403 })
  }

  const supabase = await crmSupabaseServer()
  if (!supabase) return NextResponse.json({ error: "crm_not_configured" }, { status: 503 })

  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  let body: {
    reservationId?: unknown
    method?: unknown
    sourceId?: unknown
    verificationToken?: unknown
    cashTenderedMinor?: unknown
    idempotencyKey?: unknown
    expectedAmountMinor?: unknown
    receiptChoice?: unknown
  }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 })
  }

  const allowed = new Set([
    "reservationId", "method", "sourceId", "verificationToken",
    "cashTenderedMinor", "idempotencyKey", "expectedAmountMinor", "receiptChoice",
  ])
  if (Object.keys(body || {}).some((key) => !allowed.has(key))) {
    return NextResponse.json({ error: "unsupported_payment_fields" }, { status: 400 })
  }

  if (typeof body.reservationId !== "string" || !UUID_RE.test(body.reservationId)) {
    return NextResponse.json({ error: "invalid_reservation_id" }, { status: 400 })
  }
  if (body.method !== "cash" && body.method !== "card") {
    return NextResponse.json({ error: "invalid_payment_method" }, { status: 400 })
  }
  if (typeof body.idempotencyKey !== "string" || !UUID_RE.test(body.idempotencyKey)) {
    return NextResponse.json({ error: "invalid_idempotency_key" }, { status: 400 })
  }
  if (!Number.isSafeInteger(body.expectedAmountMinor) || Number(body.expectedAmountMinor) <= 0) {
    return NextResponse.json({ error: "invalid_expected_amount" }, { status: 400 })
  }
  const receiptChoice = typeof body.receiptChoice === "string" && RECEIPT_CHOICES.has(body.receiptChoice)
    ? body.receiptChoice as "print" | "text" | "email" | "none"
    : "none"

  if (body.method === "card") {
    if (typeof body.sourceId !== "string" || !body.sourceId || body.sourceId.length > 2048) {
      return NextResponse.json({ error: "card_token_required" }, { status: 400 })
    }
    if (body.verificationToken !== undefined && (typeof body.verificationToken !== "string" || body.verificationToken.length > 2048)) {
      return NextResponse.json({ error: "invalid_verification_token" }, { status: 400 })
    }
  } else {
    if (body.sourceId !== undefined || body.verificationToken !== undefined) {
      return NextResponse.json({ error: "cash_payment_must_not_include_card_tokens" }, { status: 400 })
    }
    if (body.cashTenderedMinor !== undefined && (!Number.isSafeInteger(body.cashTenderedMinor) || Number(body.cashTenderedMinor) < 0)) {
      return NextResponse.json({ error: "invalid_cash_tender" }, { status: 400 })
    }
  }

  // Reservation and optional customer are read through the authenticated
  // cookie-backed RLS client. Browser-supplied amounts/customer IDs are ignored.
  const { data: reservation, error: reservationError } = await supabase
    .from("crm_reservations")
    .select("id,client_id,fare,tolls,fare_all_in,wait_minutes,pickup_kind,paid")
    .eq("id", body.reservationId)
    .eq("user_id", userId)
    .maybeSingle()

  if (reservationError) return NextResponse.json({ error: "crm_reservation_read_failed" }, { status: 502 })
  if (!reservation) return NextResponse.json({ error: "reservation_not_found" }, { status: 404 })
  if (reservation.paid) return NextResponse.json({ error: "reservation_already_paid" }, { status: 409 })

  // An unpublished Square invoice owns its Square order. Square requires
  // invoice-associated orders to be paid through the invoice, not CreatePayment.
  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ error: "crm_server_not_configured" }, { status: 503 })
  const { data: invoiceDraft, error: invoiceDraftError } = await admin.from("crm_square_invoice_drafts")
    .select("id,status")
    .eq("user_id", userId)
    .eq("reservation_id", reservation.id)
    .in("status", ["pending", "order_created", "draft", "unknown"])
    .maybeSingle()
  if (invoiceDraftError) return NextResponse.json({ error: "invoice_draft_lookup_failed" }, { status: 503 })
  if (invoiceDraft) return NextResponse.json({ error: "reservation_has_square_invoice_draft" }, { status: 409 })

  const { data: priorPayment, error: priorPaymentError } = await admin.from("crm_square_payments")
    .select("idempotency_key,status")
    .eq("user_id", userId)
    .eq("reservation_id", reservation.id)
    .in("status", ["pending", "approved", "completed", "unknown"])
    .maybeSingle()
  if (priorPaymentError) return NextResponse.json({ error: "payment_ledger_lookup_failed" }, { status: 503 })
  if (priorPayment && priorPayment.idempotency_key !== body.idempotencyKey) {
    return NextResponse.json({ error: "reservation_has_square_payment" }, { status: 409 })
  }

  const { data: billingClaim, error: billingClaimError } = await admin.rpc("crm_square_claim_reservation_billing_mode", {
    p_user_id: userId,
    p_reservation_id: reservation.id,
    p_billing_mode: "payment",
    p_idempotency_key: "payment:" + reservation.id,
  })
  if (billingClaimError) return NextResponse.json({ error: "reservation_billing_claim_unavailable" }, { status: 503 })
  if (billingClaim !== "claimed") return NextResponse.json({ error: "reservation_billing_mode_conflict" }, { status: 409 })

  let squareCustomerId: string | null = null
  if (reservation.client_id) {
    const { data: client, error: clientError } = await supabase
      .from("crm_clients")
      .select("id,square_customer_id")
      .eq("id", reservation.client_id)
      .eq("user_id", userId)
      .maybeSingle()
    if (clientError) return NextResponse.json({ error: "crm_client_read_failed" }, { status: 502 })
    squareCustomerId = client?.square_customer_id || null
  }

  const result = await createSquarePayment({
    userId,
    reservation,
    squareCustomerId,
    method: body.method,
    ...(typeof body.sourceId === "string" ? { sourceId: body.sourceId } : {}),
    ...(typeof body.verificationToken === "string" ? { verificationToken: body.verificationToken } : {}),
    ...(typeof body.cashTenderedMinor === "number" ? { cashTenderedMinor: body.cashTenderedMinor } : {}),
    idempotencyKey: body.idempotencyKey,
    expectedAmountMinor: Number(body.expectedAmountMinor),
    receiptChoice,
  })

  if (!result.ok) {
    const status = result.reason === "server_not_configured" ? 503
      : result.reason === "not_connected" ? 409
      : result.reason === "already_paid" || result.reason === "idempotency_conflict" ? 409
      : result.reason === "invalid_amount" || result.reason === "amount_mismatch" || result.reason === "invalid_cash_tender" ? 400
      : result.reason === "provider_unknown" ? 202
      : 502
    return NextResponse.json({ error: result.reason }, { status })
  }

  return NextResponse.json({
    ok: true,
    paymentId: result.paymentId,
    status: result.status,
    amountMinor: result.amountMinor,
    cashChangeMinor: result.cashChangeMinor,
    receiptUrl: result.receiptUrl,
    replayed: result.replayed,
    reservationUpdated: result.reservationUpdated,
  }, { status: result.status === "completed" ? 200 : 202, headers: { "Cache-Control": "no-store" } })
}
