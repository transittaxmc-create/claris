import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { getCrmMfaSession } from "@/lib/crm/square"
import { getPayPalSandboxAccessToken, paypalSandboxRequest } from "@/lib/crm/paypal-venmo"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type PayPalCapture = {
  id?: string
  status?: string
  amount?: { currency_code?: string; value?: string }
  create_time?: string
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
  if (!initiated || !Number.isSafeInteger(initiated.amount_cents) || Number(initiated.amount_cents) <= 0) {
    return NextResponse.json({ error: "venmo_order_not_found" }, { status: 404 })
  }
  if (initiated.new_snapshot?.environment !== "sandbox" || initiated.new_snapshot?.paypal_order_id !== orderId) {
    return NextResponse.json({ error: "venmo_order_environment_mismatch" }, { status: 409 })
  }

  const { data: existingVerified, error: existingError } = await admin
    .from("crm_payment_events")
    .select("provider_reference,new_snapshot,amount_cents")
    .eq("user_id", auth.session.userId)
    .eq("reservation_id", reservationId)
    .eq("provider", "venmo_paypal")
    .eq("event_type", "payment_verified")
    .order("created_at", { ascending: false })
    .limit(20)
  if (existingError) return NextResponse.json({ error: "payment_audit_read_failed" }, { status: 502 })
  const existing = (existingVerified || []).find((event) => event.new_snapshot?.paypal_order_id === orderId)
  if (existing?.provider_reference) {
    return NextResponse.json({
      ok: true,
      alreadyCaptured: true,
      captureId: existing.provider_reference,
      amountCents: existing.amount_cents,
      paidAt: existing.new_snapshot?.paid_at || null,
    })
  }

  try {
    const accessToken = await getPayPalSandboxAccessToken()
    const order = await paypalSandboxRequest<PayPalOrder>(accessToken, "/v2/checkout/orders/" + encodeURIComponent(orderId) + "/capture", {
      method: "POST",
      headers: { "PayPal-Request-Id": orderId, Prefer: "return=representation" },
      body: "{}",
    })
    const capture = order.purchase_units?.[0]?.payments?.captures?.[0]
    const capturedCents = capture?.amount?.value ? Math.round(Number(capture.amount.value) * 100) : NaN
    const ownerReservationMatches = order.purchase_units?.some((unit) =>
      unit.reference_id === reservationId && unit.custom_id === reservationId
    )
    if (
      order.id !== orderId ||
      order.status !== "COMPLETED" ||
      !order.payment_source?.venmo ||
      !ownerReservationMatches ||
      !capture?.id ||
      capture.status !== "COMPLETED" ||
      capture.amount?.currency_code !== "USD" ||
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
