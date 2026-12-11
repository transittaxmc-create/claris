import { NextResponse } from "next/server"
import { randomBytes } from "node:crypto"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { TRACK_TTL_MS, type LiveTracking } from "@/lib/crm/live-tracking"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** §172 tracking: Miguel (sesión) crea/actualiza/apaga el link de SU
 *  viaje. Vive en crm_settings.vehicle.liveTracking (campo reservado,
 *  nunca baja en /api/crm/state). */
async function session() {
  const supabase = await crmSupabaseServer()
  if (!supabase) return { error: NextResponse.json({ error: "crm_cloud_not_configured" }, { status: 503 }) }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) }
  return { supabase, userId }
}
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null)

export async function POST(request: Request) {
  const s = await session()
  if ("error" in s) return s.error
  let body: Record<string, unknown> = {}
  try { body = await request.json() } catch { return NextResponse.json({ error: "invalid_json" }, { status: 400 }) }
  const action = String(body.action || "")
  const { data } = await s.supabase.from("crm_settings").select("vehicle").eq("user_id", s.userId).maybeSingle()
  const vehicle = ((data as { vehicle?: Record<string, unknown> } | null)?.vehicle || {}) as Record<string, unknown>
  const cur = (vehicle.liveTracking || null) as LiveTracking | null
  const save = async (t: LiveTracking | null) => {
    const v = { ...vehicle }
    if (t) v.liveTracking = t; else delete v.liveTracking
    const { error } = await s.supabase.from("crm_settings").upsert(
      { user_id: s.userId, vehicle: v, updated_at: new Date().toISOString() }, { onConflict: "user_id" })
    return !error
  }
  if (action === "stop") {
    if (cur && String(body.reservationId || "") && cur.reservationId !== String(body.reservationId)) return NextResponse.json({ ok: true })
    if (!(await save(null))) return NextResponse.json({ error: "save_failed" }, { status: 502 })
    return NextResponse.json({ ok: true, active: false })
  }
  if (action === "update") {
    if (!cur || !cur.active || cur.token !== String(body.token || "")) return NextResponse.json({ error: "not_active" }, { status: 404 })
    const t = { ...cur, lat: num(body.lat) ?? cur.lat, lng: num(body.lng) ?? cur.lng, updatedAt: new Date().toISOString() }
    if (!(await save(t))) return NextResponse.json({ error: "save_failed" }, { status: 502 })
    return NextResponse.json({ ok: true })
  }
  if (action === "start") {
    const reservationId = String(body.reservationId || "")
    if (!reservationId) return NextResponse.json({ error: "reservation_required" }, { status: 400 })
    const reuse = cur && cur.active && cur.reservationId === reservationId && Date.parse(cur.expiresAt) > Date.now()
    const t: LiveTracking = {
      token: reuse ? cur.token : randomBytes(18).toString("hex"),
      reservationId,
      pickupAddress: String(body.pickupAddress || ""),
      pickupTime: String(body.pickupTime || ""),
      driverName: String(body.driverName || "Miguel"),
      lat: num(body.lat), lng: num(body.lng),
      pickupLat: num(body.pickupLat), pickupLng: num(body.pickupLng),
      updatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + TRACK_TTL_MS).toISOString(),
      active: true,
    }
    if (!(await save(t))) return NextResponse.json({ error: "save_failed" }, { status: 502 })
    const origin = new URL(request.url).origin
    return NextResponse.json({ ok: true, token: t.token, url: `${origin}/track/${t.token}` })
  }
  return NextResponse.json({ error: "bad_action" }, { status: 400 })
}
