import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const PAYMENT_METHODS = ["Efectivo", "Zelle", "Venmo", "Cash App", "Square", "Cuenta"] as const
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

async function requireSession() {
  const supabase = await crmSupabaseServer()
  if (!supabase) return { error: NextResponse.json({ error: "crm_cloud_not_configured" }, { status: 503 }) }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) }
  return { supabase, userId }
}

type RouteContext = { params: Promise<{ id: string }> }

export async function GET(_req: Request, { params }: RouteContext) {
  const session = await requireSession()
  if ("error" in session) return session.error
  const { id } = await params
  if (!UUID.test(id)) return NextResponse.json({ error: "invalid_reservation_id" }, { status: 400 })

  const result = await session.supabase
    .from("crm_payment_method_audit")
    .select("id,previous_method,new_method,reason,actor_user_id,changed_at")
    .eq("user_id", session.userId)
    .eq("reservation_id", id)
    .order("changed_at", { ascending: false })
    .limit(50)

  if (result.error) {
    const code = (result.error as { code?: string }).code || ""
    if (["42P01", "PGRST202", "PGRST204", "PGRST205"].includes(code)) {
      return NextResponse.json({ error: "payment_audit_storage_not_ready" }, { status: 503 })
    }
    return NextResponse.json({ error: "payment_audit_read_failed" }, { status: 502 })
  }
  return NextResponse.json({ ok: true, audit: result.data || [] })
}

type CorrectionBody = {
  expectedOldMethod?: unknown
  newMethod?: unknown
  reason?: unknown
}

export async function POST(req: Request, { params }: RouteContext) {
  const session = await requireSession()
  if ("error" in session) return session.error
  const { id } = await params
  if (!UUID.test(id)) return NextResponse.json({ error: "invalid_reservation_id" }, { status: 400 })

  let body: CorrectionBody
  try {
    const parsed: unknown = await req.json()
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "invalid_body" }, { status: 400 })
    }
    body = parsed as CorrectionBody
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 })
  }

  const expectedOldMethod = typeof body.expectedOldMethod === "string" ? body.expectedOldMethod : null
  const newMethod = typeof body.newMethod === "string" ? body.newMethod : ""
  const reason = typeof body.reason === "string" ? body.reason.trim() : ""
  if (expectedOldMethod === null || !PAYMENT_METHODS.includes(newMethod as typeof PAYMENT_METHODS[number]) ||
      newMethod === expectedOldMethod || reason.length < 5 || reason.length > 500) {
    return NextResponse.json({ error: "invalid_payment_correction" }, { status: 400 })
  }

  // The database function derives actor/owner from auth.uid(), verifies the
  // paid completed trip and expected old value, then updates + audits atomically.
  const { data, error } = await session.supabase.rpc("crm_correct_trip_payment_method", {
    p_reservation_id: id,
    p_expected_old_method: expectedOldMethod,
    p_new_method: newMethod,
    p_reason: reason,
  })
  if (error) {
    const code = (error as { code?: string }).code || ""
    const message = error.message || ""
    if (["PGRST202", "42883"].includes(code)) {
      return NextResponse.json({ error: "payment_audit_storage_not_ready" }, { status: 503 })
    }
    if (message.includes("payment_method_conflict_or_trip_not_eligible")) {
      return NextResponse.json({ error: "payment_method_conflict_or_trip_not_eligible" }, { status: 409 })
    }
    if (message.includes("payment_correction_reason_invalid") || message.includes("payment_method_invalid")) {
      return NextResponse.json({ error: "invalid_payment_correction" }, { status: 400 })
    }
    return NextResponse.json({ error: "payment_method_correction_failed" }, { status: 502 })
  }
  return NextResponse.json({ ok: true, audit: data })
}
