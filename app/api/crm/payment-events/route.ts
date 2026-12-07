import { NextResponse } from "next/server"
import { getCrmMfaSession } from "@/lib/crm/square"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function GET(req: Request) {
  const auth = await getCrmMfaSession()
  if (!auth.session) {
    return NextResponse.json({ error: auth.error }, { status: auth.error === "mfa_required" ? 403 : 401 })
  }

  const s = auth.session
  const reservationId = new URL(req.url).searchParams.get("reservationId") || ""
  if (!UUID.test(reservationId)) return NextResponse.json({ error: "reservation_id_required" }, { status: 400 })

  const { data: reservation, error: reservationError } = await s.supabase
    .from("crm_reservations")
    .select("id")
    .eq("id", reservationId)
    .eq("user_id", s.userId)
    .maybeSingle()
  if (reservationError || !reservation) return NextResponse.json({ error: "reservation_not_found" }, { status: 404 })

  const { data, error } = await s.supabase
    .from("crm_payment_events")
    .select("id,payment_method,provider,amount_cents,currency,event_type,verification_status,verification_source,provider_reference,verified_by,verified_at,old_snapshot,new_snapshot,reason,created_at")
    .eq("user_id", s.userId)
    .eq("reservation_id", reservationId)
    .order("created_at", { ascending: false })
    .limit(100)

  if (error) {
    if (String(error.message || "").includes("crm_payment_events")) {
      return NextResponse.json({ error: "payment_audit_migration_required" }, { status: 409 })
    }
    return NextResponse.json({ error: "payment_audit_read_failed" }, { status: 502 })
  }
  return NextResponse.json({ ok: true, events: data || [] })
}
