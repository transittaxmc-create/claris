import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { getCrmMfaSession } from "@/lib/crm/square"
import { calculateSquareCheckoutBreakdown } from "@/lib/crm/square-core"
import { buildPayPalVenmoReservationSnapshot, samePayPalVenmoReservationSnapshot, getPayPalSandboxAccessToken, paypalMoneyValue, paypalSandboxRequest, paypalSandboxConfigured } from "@/lib/crm/paypal-venmo"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

type PayPalOrder = { id?: string; status?: string }

export async function POST(req: Request) {
  const auth = await getCrmMfaSession()
  if (!auth.session) return NextResponse.json({ error: auth.error }, { status: auth.error === "mfa_required" ? 403 : 401 })
  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ error: "crm_payment_server_storage_not_configured" }, { status: 503 })
  if (!paypalSandboxConfigured()) return NextResponse.json({ error: "venmo_sandbox_checkout_not_configured" }, { status: 503 })

  let body: { reservationId?: unknown; idempotencyKey?: unknown }
  try { body = await req.json() } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }) }
  const reservationId = typeof body.reservationId === "string" ? body.reservationId : ""
  const idempotencyKey = typeof body.idempotencyKey === "string" ? body.idempotencyKey : ""
  if (!UUID.test(reservationId) || !UUID.test(idempotencyKey)) {
    return NextResponse.json({ error: "invalid_venmo_order_request" }, { status: 400 })
  }

  const { data: reservation, error: reservationError } = await auth.session.supabase
    .from("crm_reservations")
    .select("id,user_id,paid,status,fare,fare_all_in,tolls,tip_amount,wait_minutes,pickup_kind,arrived_at,flight_status,flight_landed_at")
    .eq("id", reservationId)
    .eq("user_id", auth.session.userId)
    .maybeSingle()
  if (reservationError) return NextResponse.json({ error: "reservation_read_failed" }, { status: 502 })
  if (!reservation) return NextResponse.json({ error: "reservation_not_found" }, { status: 404 })
  if (reservation.paid || ["Canceled", "Cancelled"].includes(String(reservation.status || ""))) {
    return NextResponse.json({ error: "reservation_not_payable" }, { status: 409 })
  }

  let amountCents: number
  let breakdown: ReturnType<typeof calculateSquareCheckoutBreakdown>
  let reservationSnapshot: ReturnType<typeof buildPayPalVenmoReservationSnapshot>
  try {
    breakdown = calculateSquareCheckoutBreakdown([reservation])
    amountCents = breakdown.totalCents
    reservationSnapshot = buildPayPalVenmoReservationSnapshot(reservation)
    paypalMoneyValue(amountCents)
  } catch {
    return NextResponse.json({ error: "venmo_checkout_amount_invalid" }, { status: 400 })
  }

  const auditKey = "venmo-order:" + idempotencyKey
  const { data: existing, error: auditReadError } = await admin
    .from("crm_payment_events")
    .select("id,provider_reference,amount_cents,new_snapshot")
    .eq("user_id", auth.session.userId)
    .eq("reservation_id", reservationId)
    .eq("provider", "venmo_paypal")
    .eq("event_type", "payment_initiated")
    .eq("idempotency_key", auditKey)
    .maybeSingle()
  if (auditReadError) return NextResponse.json({ error: "payment_audit_migration_required" }, { status: 503 })
  if (existing?.provider_reference) {
    if (Number(existing.amount_cents) !== amountCents ||
        !samePayPalVenmoReservationSnapshot(reservation, existing.new_snapshot?.reservation_snapshot)) {
      return NextResponse.json({ error: "venmo_idempotency_reservation_changed" }, { status: 409 })
    }
    return NextResponse.json({ ok: true, orderId: existing.provider_reference, amountCents, currency: "USD", reused: true })
  }

  try {
    const accessToken = await getPayPalSandboxAccessToken()
    const order = await paypalSandboxRequest<PayPalOrder>(accessToken, "/v2/checkout/orders", {
      method: "POST",
      headers: { "PayPal-Request-Id": idempotencyKey },
      body: JSON.stringify({
        intent: "CAPTURE",
        purchase_units: [{
          reference_id: reservationId,
          custom_id: reservationId,
          amount: { currency_code: "USD", value: paypalMoneyValue(amountCents) },
        }],
      }),
    })
    if (!order.id || !["CREATED", "PAYER_ACTION_REQUIRED"].includes(String(order.status || ""))) {
      return NextResponse.json({ error: "venmo_sandbox_order_response_invalid" }, { status: 502 })
    }

    const { error: insertError } = await admin.from("crm_payment_events").insert({
      user_id: auth.session.userId,
      reservation_id: reservationId,
      payment_method: "Venmo",
      provider: "venmo_paypal",
      amount_cents: amountCents,
      currency: "USD",
      event_type: "payment_initiated",
      verification_status: "initiated",
      verification_source: "paypal_api",
      provider_reference: order.id,
      verified_by: auth.session.userId,
      verified_at: null,
      idempotency_key: auditKey,
      old_snapshot: {},
      new_snapshot: {
        environment: "sandbox",
        paypal_order_id: order.id,
        reservation_id: reservationId,
        amount_cents: amountCents,
        base_amount_cents: breakdown.amountCents,
        tip_cents: breakdown.tipCents,
        calculated_at: new Date().toISOString(),
        reservation_snapshot: reservationSnapshot,
        payment_source: "venmo",
      },
      reason: "PayPal Venmo Sandbox order created; funds are not yet verified.",
    })
    if (insertError) return NextResponse.json({ error: "venmo_payment_audit_write_failed" }, { status: 502 })
    return NextResponse.json({ ok: true, orderId: order.id, amountCents, currency: "USD", environment: "sandbox" })
  } catch (error) {
    const status = (error as { status?: number }).status
    return NextResponse.json({ error: "venmo_sandbox_order_creation_failed" }, { status: status && status >= 400 && status < 500 ? status : 502 })
  }
}
