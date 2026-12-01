import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { getCrmMfaSession } from "@/lib/crm/square"
import { getPayPalSandboxAccessToken, paypalSandboxRequest, samePayPalVenmoReservationSnapshot } from "@/lib/crm/paypal-venmo"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type PayPalCapture = {
  id?: string
  status?: string
  amount?: { currency_code?: string; value?: string }
  create_time?: string
  final_capture?: boolean
}
type PayPalOrder = {
  id?: string
  status?: string
  payment_source?: { venmo?: unknown }
  purchase_units?: Array<{
    reference_id?: string
    custom_id?: string
    payments?: { captures?: PayPalCapture[] }
  }>
}

export async function POST(req: Request) {
  const auth = await getCrmMfaSession()
  if (!auth.session) return NextResponse.json({ error: auth.error }, { status: auth.error === "mfa_required" ? 403 : 401 })
  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ error: "crm_payment_server_storage_not_configured" }, { status: 503 })

  let body: { reservationId?: unknown; orderId?: unknown }
  try { body = await req.json() } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }) }
  const reservationId = typeof body.reservationId === "string" ? body.reservationId : ""
  const orderId = typeof body.orderId === "string" ? body.orderId : ""
  if (!reservationId || !orderId || reservationId.length > 80 || orderId.length > 128) {
    return NextResponse.json({ error: "invalid_venmo_capture_request" }, { status: 400 })
  }

  const { data: initiated, error: auditError } = await admin
    .from("crm_payment_events")
    .select("id,amount_cents,provider_reference,new_snapshot")
    .eq("user_id", auth.session.userId)
    .eq("reservation_id", reservationId)
    .eq("provider", "venmo_paypal")
    .eq("event_type", "payment_initiated")
    .eq("verification_status", "initiated")
    .eq("provider_reference", orderId)
    .maybeSingle()
  if (auditError) return NextResponse.json({ error: "payment_audit_migration_required" }, { status: 503 })
  if (!initiated || !Number.isSafeInteger(Number(initiated.amount_cents)) || Number(initiated.amount_cents) <= 0) {
    return NextResponse.json({ error: "venmo_order_not_found" }, { status: 404 })
  }
  if (initiated.new_snapshot?.environment !== "sandbox" || initiated.new_snapshot?.paypal_order_id !== orderId) {
    return NextResponse.json({ error: "venmo_order_environment_mismatch" }, { status: 409 })
  }

  const { data: existingVerified, error: existingError } = await admin
    .from("crm_payment_events")
    .select("provider_reference,new_snapshot,amount_cents,verified_at")
    .eq("user_id", auth.session.userId)
    .eq("reservation_id", reservationId)
    .eq("provider", "venmo_paypal")
    .eq("event_type", "payment_verified")
    .eq("verification_status", "provider_verified")
    .eq("verification_source", "paypal_api")
    .order("created_at", { ascending: false })
    .limit(20)
  if (existingError) return NextResponse.json({ error: "payment_audit_read_failed" }, { status: 502 })
  const existing = (existingVerified || []).find((event) => event.new_snapshot?.paypal_order_id === orderId)
  if (existing?.provider_reference) {
    if (Number(existing.amount_cents) !== Number(initiated.amount_cents) || existing.new_snapshot?.environment !== "sandbox") {
      return NextResponse.json({ error: "venmo_existing_capture_audit_mismatch" }, { status: 409 })
    }
    return NextResponse.json({
      ok: true,
      alreadyCaptured: true,
      captureId: existing.provider_reference,
      amountCents: existing.amount_cents,
      paidAt: existing.new_snapshot?.paid_at || existing.verified_at || null,
    })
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
  if (!samePayPalVenmoReservationSnapshot(reservation, initiated.new_snapshot?.reservation_snapshot)) {
    return NextResponse.json({ error: "venmo_reservation_snapshot_changed" }, { status: 409 })
  }

  try {
    const accessToken = await getPayPalSandboxAccessToken()
    const orderPath = "/v2/checkout/orders/" + encodeURIComponent(orderId)
    let order = await paypalSandboxRequest<PayPalOrder>(accessToken, orderPath)
    if (order.status === "APPROVED") {
      try {
        await paypalSandboxRequest<PayPalOrder>(accessToken, orderPath + "/capture", {
          method: "POST",
          headers: { "PayPal-Request-Id": "venmo-capture:" + orderId, Prefer: "return=representation" },
          body: "{}",
        })
      } catch (captureError) {
        const recovered = await paypalSandboxRequest<PayPalOrder>(accessToken, orderPath)
        if (recovered.status !== "COMPLETED") throw captureError
      }
      order = await paypalSandboxRequest<PayPalOrder>(accessToken, orderPath)
    } else if (order.status !== "COMPLETED") {
      return NextResponse.json({ error: "venmo_order_not_approved_or_completed" }, { status: 409 })
    }

    const purchaseUnits = order.purchase_units || []
    const captures = purchaseUnits.flatMap(unit => unit.payments?.captures || [])
    const capture = captures[0]
    const amountText = capture?.amount?.value || ""
    const capturedCents = /^\\d+\\.\\d{2}$/.test(amountText) ? Math.round(Number(amountText) * 100) : NaN
    const ownerReservationMatches = purchaseUnits.length === 1 &&
      purchaseUnits[0].reference_id === reservationId &&
      purchaseUnits[0].custom_id === reservationId
    if (
      order.id !== orderId ||
      order.status !== "COMPLETED" ||
      !order.payment_source?.venmo ||
      !ownerReservationMatches ||
      captures.length !== 1 ||
      !capture?.id ||
      capture.status !== "COMPLETED" ||
      capture.final_capture === false ||
      capture.amount?.currency_code !== "USD" ||
      !Number.isSafeInteger(capturedCents) ||
      capturedCents !== Number(initiated.amount_cents)
    ) {
      return NextResponse.json({ error: "venmo_capture_not_provider_verified" }, { status: 409 })
    }

    const paidAt = capture.create_time && Number.isFinite(Date.parse(capture.create_time))
      ? new Date(capture.create_time).toISOString()
      : new Date().toISOString()
    const { data: settled, error: settleError } = await admin.rpc("crm_paypal_venmo_settle", {
      p_user_id: auth.session.userId,
      p_reservation_id: reservationId,
      p_order_id: orderId,
      p_capture_id: capture.id,
      p_amount_cents: capturedCents,
      p_paid_at: paidAt,
    })
    if (settleError || settled !== true) {
      return NextResponse.json({ error: "venmo_settlement_not_recorded" }, { status: 502 })
    }
    return NextResponse.json({ ok: true, captureId: capture.id, amountCents: capturedCents, paidAt, environment: "sandbox" })
  } catch (error) {
    const status = (error as { status?: number }).status
    return NextResponse.json({ error: "venmo_sandbox_capture_failed" }, { status: status && status >= 400 && status < 500 ? status : 502 })
  }
}
