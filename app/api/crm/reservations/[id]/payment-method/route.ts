import { NextResponse } from "next/server"
import { getCrmMfaSession } from "@/lib/crm/square"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const PAYMENT_METHODS = new Set(["Efectivo", "Zelle", "Venmo", "Cash App", "Square"])
type RouteContext = { params: Promise<{ id: string }> }

export async function GET(_req: Request, context: RouteContext) {
  const auth = await getCrmMfaSession()
  if (!auth.session) return NextResponse.json({ error: auth.error }, { status: auth.error === "mfa_required" ? 403 : 401 })
  const s = auth.session
  const { id } = await context.params
  const { data: reservation, error: reservationError } = await s.supabase
    .from("crm_reservations").select("id").eq("id", id).eq("user_id", s.userId).maybeSingle()
  if (reservationError || !reservation) return NextResponse.json({ error: "reservation_not_found" }, { status: 404 })
  const { data, error } = await s.supabase.from("crm_payment_events")
    .select("id,payment_method,provider,amount_cents,currency,event_type,verification_status,verification_source,source,reason,provider_reference,actor_id,verified_by,verified_at,old_values,new_values,created_at")
    .eq("user_id", s.userId).eq("reservation_id", id).order("created_at", { ascending: false }).limit(100)
  if (error) {
    if (String(error.message || "").includes("crm_payment_events")) return NextResponse.json({ error: "payment_audit_migration_required" }, { status: 409 })
    return NextResponse.json({ error: "payment_audit_read_failed" }, { status: 502 })
  }
  return NextResponse.json({ ok: true, events: data || [] })
}

export async function POST(req: Request, context: RouteContext) {
  const auth = await getCrmMfaSession()
  if (!auth.session) return NextResponse.json({ error: auth.error }, { status: auth.error === "mfa_required" ? 403 : 401 })
  const s = auth.session
  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ error: "payment_correction_server_storage_not_configured" }, { status: 503 })
  const { id } = await context.params
  let body: { paymentMethod?: unknown; payVia?: unknown; reason?: unknown }
  try { body = await req.json() } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }) }
  if (typeof body.paymentMethod !== "string" || !PAYMENT_METHODS.has(body.paymentMethod)) {
    return NextResponse.json({ error: "payment_method_invalid" }, { status: 400 })
  }
  if (body.payVia !== undefined && body.payVia !== null && (typeof body.payVia !== "string" || body.payVia.length > 120)) {
    return NextResponse.json({ error: "payment_provider_invalid" }, { status: 400 })
  }
  if (typeof body.reason !== "string" || body.reason.trim().length < 8 || body.reason.length > 500) {
    return NextResponse.json({ error: "payment_reason_required" }, { status: 400 })
  }
  const { data, error } = await admin.rpc("crm_correct_payment_method", {
    p_user_id: s.userId,
    p_reservation_id: id,
    p_new_payment_method: body.paymentMethod,
    p_new_pay_via: typeof body.payVia === "string" ? body.payVia.trim() || null : null,
    p_reason: body.reason.trim(),
  })
  if (error) {
    const message = String(error.message || "")
    if (message.includes("crm_payment_mfa_required")) return NextResponse.json({ error: "mfa_required" }, { status: 403 })
    if (message.includes("crm_reservation_not_found")) return NextResponse.json({ error: "reservation_not_found" }, { status: 404 })
    if (message.includes("crm_reservation_not_paid")) return NextResponse.json({ error: "reservation_not_paid" }, { status: 409 })
    if (message.includes("crm_payment_method_unchanged")) return NextResponse.json({ error: "payment_method_unchanged" }, { status: 409 })
    if (message.includes("crm_payment_method_invalid")) return NextResponse.json({ error: "payment_method_invalid" }, { status: 400 })
    if (message.includes("crm_payment_reason_required")) return NextResponse.json({ error: "payment_reason_required" }, { status: 400 })
    if (message.includes("crm_correct_payment_method")) return NextResponse.json({ error: "payment_audit_migration_required" }, { status: 409 })
    return NextResponse.json({ error: "payment_method_correction_failed" }, { status: 502 })
  }
  return NextResponse.json({ ok: true, reservation: data })
}
