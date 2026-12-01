import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { validateArrivalFix, type ArrivalFix } from "@/lib/crm/trip-arrival"

export const dynamic = "force-dynamic"

type RouteContext = { params: Promise<{ id: string }> }

export async function POST(req: Request, context: RouteContext) {
  const supabase = await crmSupabaseServer()
  if (!supabase) return NextResponse.json({ error: "crm_cloud_not_configured" }, { status: 503 })
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims()
  const userId = (claimsData?.claims as { sub?: string } | undefined)?.sub
  if (claimsError || !userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const { id } = await context.params
  if (!id || id.length > 128) return NextResponse.json({ error: "invalid_reservation_id" }, { status: 400 })
  let fix: ArrivalFix
  try {
    const body = await req.json() as Partial<ArrivalFix>
    if (
      typeof body.latitude !== "number" ||
      typeof body.longitude !== "number" ||
      typeof body.accuracy !== "number" ||
      typeof body.capturedAt !== "string"
    ) {
      return NextResponse.json({ error: "invalid_body" }, { status: 400 })
    }
    fix = {
      latitude: body.latitude,
      longitude: body.longitude,
      accuracy: body.accuracy,
      capturedAt: body.capturedAt,
    }
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 })
  }

  const { data: reservation, error: readError } = await supabase
    .from("crm_reservations")
    .select("stage, arrived_at, pickup_latitude, pickup_longitude")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle()
  if (readError) return NextResponse.json({ error: "arrival_read_failed" }, { status: 502 })
  if (!reservation) return NextResponse.json({ error: "reservation_not_found" }, { status: 404 })
  if (reservation.stage === "arrived" && reservation.arrived_at) {
    return NextResponse.json({ ok: true, arrivedAt: reservation.arrived_at, idempotent: true })
  }
  if (reservation.stage !== "enroute") return NextResponse.json({ error: "invalid_stage" }, { status: 409 })
  if (reservation.pickup_latitude == null || reservation.pickup_longitude == null) {
    return NextResponse.json({ error: "pickup_location_unverified" }, { status: 409 })
  }

  const check = validateArrivalFix(fix, {
    latitude: Number(reservation.pickup_latitude),
    longitude: Number(reservation.pickup_longitude),
  })
  if (!check.ok) return NextResponse.json({ error: check.reason }, { status: 422 })

  const arrivedAt = new Date().toISOString()
  const { data: updated, error: updateError } = await supabase
    .from("crm_reservations")
    .update({ stage: "arrived", arrived_at: arrivedAt, updated_at: arrivedAt })
    .eq("id", id)
    .eq("user_id", userId)
    .eq("stage", "enroute")
    .is("arrived_at", null)
    .select("id, arrived_at")
    .maybeSingle()
  if (updateError) return NextResponse.json({ error: "arrival_write_failed" }, { status: 502 })
  if (updated?.arrived_at) return NextResponse.json({ ok: true, arrivedAt: updated.arrived_at })

  const { data: latest, error: latestError } = await supabase
    .from("crm_reservations")
    .select("stage, arrived_at")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle()
  if (latestError) return NextResponse.json({ error: "arrival_read_failed" }, { status: 502 })
  if (latest?.stage === "arrived" && latest.arrived_at) {
    return NextResponse.json({ ok: true, arrivedAt: latest.arrived_at, idempotent: true })
  }
  return NextResponse.json({ error: "arrival_conflict" }, { status: 409 })
}
