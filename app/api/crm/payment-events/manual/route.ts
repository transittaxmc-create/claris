import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { getCrmMfaSession } from "@/lib/crm/square"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const METHODS = new Set(["Zelle", "Venmo", "Cash App"])

export async function POST(req: Request) {
  const auth = await getCrmMfaSession()
  if (!auth.session) return NextResponse.json({ error: auth.error }, { status: auth.error === "mfa_required" ? 403 : 401 })
  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ error: "crm_payment_server_storage_not_configured" }, { status: 503 })

  let body: {
    reservationIds?: unknown
    amountsCents?: unknown
    paymentMethod?: unknown
    payVia?: unknown
    cashTenderedCents?: unknown
    cashChangeCents?: unknown
    reason?: unknown
    idempotencyKey?: unknown
  }
  try { body = await req.json() } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }) }

  const reservationIds = Array.isArray(body.reservationIds)
    ? body.reservationIds.filter((id): id is string => typeof id === "string" && UUID.test(id))
    : []
  const amountsCents = Array.isArray(body.amountsCents)
    ? body.amountsCents.map((amount) => Number(amount))
    : []
  const paymentMethod = String(body.paymentMethod || "")
  const payVia = String(body.payVia || "")
  const reason = String(body.reason || "Owner confirmed receipt of funds")
  const idempotencyKey = typeof body.idempotencyKey === "string" ? body.idempotencyKey : randomUUID()
  const cashTenderedCents = body.cashTenderedCents == null ? null : Number(body.cashTenderedCents)
  const cashChangeCents = body.cashChangeCents == null ? null : Number(body.cashChangeCents)

  if (!reservationIds.length || reservationIds.length > 20 || new Set(reservationIds).size !== reservationIds.length ||
      amountsCents.length !== reservationIds.length || amountsCents.some((n) => !Number.isSafeInteger(n) || n <= 0)) {
    return NextResponse.json({ error: "invalid_payment_amounts_or_reservations" }, { status: 400 })
  }
  if (!METHODS.has(paymentMethod)) return NextResponse.json({ error: "manual_payment_method_not_supported" }, { status: 400 })
  return NextResponse.json({ error: "square_external_record_required", message: "New Zelle, Venmo and Cash App P2P payments must be recorded through Square EXTERNAL after the owner confirms the funds." }, { status: 409 })
  if (payVia.length > 120 || reason.length < 5 || reason.length > 500 || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    return NextResponse.json({ error: "invalid_payment_audit_details" }, { status: 400 })
  }
  if ((cashTenderedCents != null && (!Number.isSafeInteger(cashTenderedCents) || cashTenderedCents < 0)) ||
      (cashChangeCents != null && (!Number.isSafeInteger(cashChangeCents) || cashChangeCents < 0))) {
    return NextResponse.json({ error: "invalid_cash_amounts" }, { status: 400 })
  }

  const { data, error } = await admin.rpc("crm_record_manual_payment", {
    p_user_id: auth.session.userId,
    p_reservation_ids: reservationIds,
    p_amounts_cents: amountsCents,
    p_payment_method: paymentMethod,
    p_pay_via: payVia,
    p_cash_tendered_cents: cashTenderedCents,
    p_cash_change_cents: cashChangeCents,
    p_reason: reason,
    p_idempotency_key: idempotencyKey,
  })
  if (error) {
    const message = String(error.message || "")
    const status = message.includes("reservation_not_found") ? 404
      : message.includes("already_paid") || message.includes("checkout_in_progress") || message.includes("idempotency_conflict") ? 409
      : message.includes("method_invalid") || message.includes("payload_invalid") ? 400 : 502
    return NextResponse.json({ error: "manual_payment_record_failed", code: status === 409 ? "payment_conflict" : status === 404 ? "reservation_not_found" : "payment_audit_unavailable" }, { status })
  }
  return NextResponse.json({ ok: true, eventIds: data, paidAt: new Date().toISOString() })
}
