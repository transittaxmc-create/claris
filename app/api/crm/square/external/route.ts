import { createHash } from "node:crypto"
import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { calculateSquareCheckoutBreakdown, getCrmMfaSession, getSquareAccessToken, getSquareConnection, squareRequest } from "@/lib/crm/square"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Money = { amount?: number; currency?: string }
type OrderResponse = { order?: { id?: string; state?: string; location_id?: string; total_money?: Money } }
type PaymentResponse = {
  payment?: {
    id?: string; status?: string; source_type?: string; location_id?: string; order_id?: string
    amount_money?: Money; tip_money?: Money; total_money?: Money; created_at?: string
    external_details?: { type?: string; source?: string }
  }
}

const METHODS: Record<string, { externalType: "BANK_TRANSFER" | "SOCIAL"; source: string }> = {
  Zelle: { externalType: "BANK_TRANSFER", source: "Zelle" },
  Venmo: { externalType: "SOCIAL", source: "Venmo" },
  "Bank Transfer": { externalType: "BANK_TRANSFER", source: "Bank Transfer" },
  "Cash App": { externalType: "SOCIAL", source: "Cash App" },
  PayPal: { externalType: "SOCIAL", source: "PayPal" },
}
const stableKey = (prefix: string, id: string) =>
  createHash("sha256").update(prefix + id).digest("hex").slice(0, 40)

export async function POST(req: Request) {
  const auth = await getCrmMfaSession()
  if (!auth.session) return NextResponse.json({ error: auth.error }, { status: auth.error === "mfa_required" ? 403 : 401 })
  const s = auth.session
  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ error: "square_external_server_storage_not_configured" }, { status: 503 })

  let body: { reservationId?: unknown; paymentMethod?: unknown; amountReceivedCents?: unknown }
  try { body = await req.json() } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }) }
  const reservationId = typeof body.reservationId === "string" ? body.reservationId : ""
  const paymentMethod = typeof body.paymentMethod === "string" ? body.paymentMethod : ""
  const amountReceivedCents = Number(body.amountReceivedCents)
  const method = METHODS[paymentMethod]
  if (!reservationId || reservationId.length > 80 || !method ||
      !Number.isSafeInteger(amountReceivedCents) || amountReceivedCents <= 0) {
    return NextResponse.json({ error: "invalid_square_external_payment" }, { status: 400 })
  }

  try {
    const connection = await getSquareConnection(s.supabase, s.userId)
    if (!connection || connection.status !== "connected") return NextResponse.json({ error: "square_not_connected" }, { status: 409 })
    if (connection.environment === "production" && process.env.SQUARE_LIVE_PAYMENTS_ENABLED !== "true") {
      return NextResponse.json({ error: "live_payments_disabled" }, { status: 403 })
    }
    if (!connection.location_id) return NextResponse.json({ error: "square_location_required" }, { status: 409 })
    const scopes = ["PAYMENTS_WRITE", "PAYMENTS_READ", "ORDERS_WRITE", "ORDERS_READ"]
    if (!scopes.every(scope => connection.scopes?.includes(scope))) {
      return NextResponse.json({ error: "square_external_scopes_required", requiredScopes: scopes }, { status: 409 })
    }

    const { data: reservation, error: readError } = await s.supabase
      .from("crm_reservations")
      .select("id,user_id,paid,payment_method,pay_via,pay_ref,fare,fare_all_in,tolls,tip_amount,wait_minutes,pickup_kind,arrived_at,flight_status,flight_landed_at")
      .eq("id", reservationId).eq("user_id", s.userId).maybeSingle()
    if (readError) return NextResponse.json({ error: "reservation_read_failed" }, { status: 502 })
    if (!reservation) return NextResponse.json({ error: "reservation_not_found" }, { status: 404 })
    if (reservation.paid) {
      if (reservation.payment_method === paymentMethod && reservation.pay_via === "Square External" && reservation.pay_ref) {
        const { data: event } = await admin.from("crm_payment_events").select("id,amount_cents,provider_reference")
          .eq("user_id", s.userId).eq("reservation_id", reservationId).eq("provider", "square_external")
          .eq("provider_reference", reservation.pay_ref).eq("verification_status", "manual_verified").maybeSingle()
        if (event) return NextResponse.json({ ok: true, reused: true, eventId: event.id, paymentId: reservation.pay_ref, sourceType: "EXTERNAL", amountCents: event.amount_cents })
      }
      return NextResponse.json({ error: "reservation_not_payable" }, { status: 409 })
    }

    const breakdown = calculateSquareCheckoutBreakdown([reservation])
    if (amountReceivedCents !== breakdown.totalCents) {
      return NextResponse.json({ error: "external_amount_must_match_trip_total", expectedAmountCents: breakdown.totalCents }, { status: 400 })
    }
    const { data: activeCheckout, error: checkoutError } = await s.supabase
      .from("crm_square_checkouts").select("id").eq("user_id", s.userId)
      .in("status", ["CREATING", "PENDING", "IN_PROGRESS"]).contains("reservation_ids", [reservationId]).limit(1).maybeSingle()
    if (checkoutError) return NextResponse.json({ error: "square_checkout_state_unavailable" }, { status: 502 })
    if (activeCheckout) return NextResponse.json({ error: "square_checkout_in_progress" }, { status: 409 })

    const token = await getSquareAccessToken(s.supabase, connection)
    const orderResponse = await squareRequest<OrderResponse>(connection.environment, token, "/v2/orders", {
      method: "POST",
      body: JSON.stringify({
        idempotency_key: stableKey("copiloto-square-external-order:", reservationId),
        order: {
          location_id: connection.location_id,
          reference_id: reservationId.slice(0, 40),
          line_items: [{ name: "Transportation service", quantity: "1", base_price_money: { amount: breakdown.amountCents, currency: "USD" } }],
        },
      }),
    })
    const order = orderResponse.order
    if (!order?.id || !["OPEN", "COMPLETED"].includes(String(order.state || "")) ||
        order.location_id !== connection.location_id || order.total_money?.amount !== breakdown.amountCents ||
        order.total_money?.currency !== "USD") {
      return NextResponse.json({ error: "square_external_order_not_verified" }, { status: 502 })
    }

    const paymentResponse = await squareRequest<PaymentResponse>(connection.environment, token, "/v2/payments", {
      method: "POST",
      body: JSON.stringify({
        idempotency_key: stableKey("copiloto-square-external-payment:", reservationId),
        source_id: "EXTERNAL",
        amount_money: { amount: breakdown.amountCents, currency: "USD" },
        ...(breakdown.tipCents > 0 ? { tip_money: { amount: breakdown.tipCents, currency: "USD" } } : {}),
        external_details: { type: method.externalType, source: method.source },
        location_id: connection.location_id,
        order_id: order.id,
        autocomplete: false,
        reference_id: reservationId.slice(0, 40),
        note: "Copiloto V7 — external funds received and verified by operator: " + method.source,
      }),
    })
    const approved = paymentResponse.payment
    if (!approved?.id || !["APPROVED", "COMPLETED"].includes(String(approved.status || "")) ||
        approved.source_type !== "EXTERNAL" || approved.location_id !== connection.location_id ||
        approved.order_id !== order.id || approved.amount_money?.amount !== breakdown.amountCents ||
        approved.amount_money?.currency !== "USD" || (Number(approved.tip_money?.amount) || 0) !== breakdown.tipCents ||
        approved.total_money?.amount !== breakdown.totalCents || approved.total_money?.currency !== "USD" ||
        approved.external_details?.type !== method.externalType || approved.external_details?.source !== method.source) {
      return NextResponse.json({ error: "square_external_payment_not_approved" }, { status: 409 })
    }

    if (approved.status === "APPROVED") {
      await squareRequest<{ order?: { id?: string; state?: string } }>(
        connection.environment, token, "/v2/orders/" + encodeURIComponent(order.id) + "/pay", {
          method: "POST",
          body: JSON.stringify({
            idempotency_key: stableKey("copiloto-square-external-pay-order:", reservationId),
            payment_ids: [approved.id],
          }),
        },
      )
    }

    const [completedPaymentResponse, completedOrderResponse] = await Promise.all([
      squareRequest<PaymentResponse>(connection.environment, token, "/v2/payments/" + encodeURIComponent(approved.id)),
      squareRequest<OrderResponse>(connection.environment, token, "/v2/orders/" + encodeURIComponent(order.id)),
    ])
    const payment = completedPaymentResponse.payment
    const completedOrder = completedOrderResponse.order
    if (!payment?.id || payment.status !== "COMPLETED" || payment.source_type !== "EXTERNAL" ||
        payment.location_id !== connection.location_id || payment.order_id !== order.id ||
        payment.amount_money?.amount !== breakdown.amountCents || payment.amount_money?.currency !== "USD" ||
        (Number(payment.tip_money?.amount) || 0) !== breakdown.tipCents ||
        payment.total_money?.amount !== breakdown.totalCents || payment.total_money?.currency !== "USD" ||
        payment.external_details?.type !== method.externalType || payment.external_details?.source !== method.source ||
        completedOrder?.id !== order.id || completedOrder.state !== "COMPLETED" ||
        completedOrder.location_id !== connection.location_id || completedOrder.total_money?.amount !== breakdown.amountCents ||
        completedOrder.total_money?.currency !== "USD") {
      return NextResponse.json({ error: "square_external_payment_not_completed" }, { status: 409 })
    }

    const paidAt = payment.created_at && Number.isFinite(Date.parse(payment.created_at))
      ? new Date(payment.created_at).toISOString() : new Date().toISOString()
    const { data: eventId, error: settleError } = await admin.rpc("crm_square_external_settle", {
      p_user_id: s.userId,
      p_reservation_id: reservationId,
      p_payment_id: payment.id,
      p_order_id: order.id,
      p_payment_method: paymentMethod,
      p_external_type: method.externalType,
      p_external_source: method.source,
      p_base_amount_cents: breakdown.amountCents,
      p_tip_amount_cents: breakdown.tipCents,
      p_paid_at: paidAt,
    })
    if (settleError || !eventId) return NextResponse.json({ error: "square_external_settlement_not_recorded", paymentId: payment.id }, { status: 502 })

    const { data: settled, error: verifyError } = await s.supabase
      .from("crm_reservations").select("id,paid,payment_method,pay_via,pay_ref,paid_at")
      .eq("id", reservationId).eq("user_id", s.userId).maybeSingle()
    if (verifyError || !settled || !settled.paid || settled.pay_ref !== payment.id ||
        settled.payment_method !== paymentMethod || settled.pay_via !== "Square External") {
      return NextResponse.json({ error: "square_external_payment_conflict_requires_review", paymentId: payment.id, eventId, requiresOperatorReview: true }, { status: 409 })
    }
    return NextResponse.json({ ok: true, eventId, paymentId: payment.id, orderId: order.id, sourceType: "EXTERNAL",
      externalType: method.externalType, externalSource: method.source, amountCents: breakdown.totalCents, paidAt: settled.paid_at || paidAt })
  } catch (error) {
    const status = (error as { status?: number }).status
    return NextResponse.json({ error: error instanceof Error ? error.message : "square_external_payment_failed" },
      { status: status === 403 ? 403 : status && status >= 400 && status < 500 ? status : 502 })
  }
}
