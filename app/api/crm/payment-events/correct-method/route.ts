import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { getCrmMfaSession } from "@/lib/crm/square"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const METHODS = new Set(["Efectivo", "Cash", "Zelle", "Venmo", "Bank Transfer", "Cash App"])

export async function POST(req: Request) {
  const auth = await getCrmMfaSession()
  if (!auth.session) return NextResponse.json({ error: auth.error }, { status: auth.error === "mfa_required" ? 403 : 401 })
  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ error: "crm_payment_server_storage_not_configured" }, { status: 503 })

  let body: { reservationId?: unknown; expectedPaymentMethod?: unknown; newPaymentMethod?: unknown; reason?: unknown; idempotencyKey?: unknown }
  try { body = await req.json() } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }) }
  const reservationId = String(body.reservationId || "")
  const expectedPaymentMethod = typeof body.expectedPaymentMethod === "string" ? body.expectedPaymentMethod : null
  const newPaymentMethod = String(body.newPaymentMethod || "")
  const reason = String(body.reason || "").trim()
  const idempotencyKey = typeof body.idempotencyKey === "string" ? body.idempotencyKey : randomUUID()
  if (!UUID.test(reservationId)) return NextResponse.json({ error: "reservation_id_required" }, { status: 400 })
  if (expectedPaymentMethod === null || expectedPaymentMethod.length > 40) return NextResponse.json({ error: "expected_payment_method_required" }, { status: 400 })
  if (!METHODS.has(newPaymentMethod)) return NextResponse.json({ error: "payment_method_not_supported_for_manual_correction" }, { status: 400 })
  if (reason.length < 10 || reason.length > 500) return NextResponse.json({ error: "correction_reason_required" }, { status: 400 })
  if (idempotencyKey.length < 8 || idempotencyKey.length > 128) return NextResponse.json({ error: "invalid_idempotency_key" }, { status: 400 })

  const { data, error } = await admin.rpc("crm_correct_payment_method", {
    p_user_id: auth.session.userId,
    p_reservation_id: reservationId,
    p_expected_payment_method: expectedPaymentMethod,
    p_new_payment_method: newPaymentMethod,
    p_reason: reason,
    p_idempotency_key: idempotencyKey,
  })
  if (error) {
    const message = String(error.message || "")
    const status = message.includes("not_found") ? 404
      : message.includes("not_paid") || message.includes("no_change") || message.includes("stale_method") ? 409
      : message.includes("method_invalid") || message.includes("reason_required") ? 400 : 502
    return NextResponse.json({ error: "payment_method_correction_failed", code: status === 409 ? "payment_conflict" : status === 404 ? "reservation_not_found" : "payment_audit_unavailable" }, { status })
  }
  return NextResponse.json({ ok: true, eventId: data })
}
