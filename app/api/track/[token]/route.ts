import { NextResponse } from "next/server"
import { crmSupabaseAdminReady } from "@/lib/crm/supabase-admin"
import { etaMinutes, trackActive, type LiveTracking } from "@/lib/crm/live-tracking"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** §172 lectura pública del tracking: solo con el token del viaje,
 *  solo mientras está activo y sin expirar. No expone nada más. */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params
  if (!/^[a-f0-9]{24,64}$/.test(token || "")) return NextResponse.json({ error: "not_found" }, { status: 404 })
  const admin = await crmSupabaseAdminReady()
  if (!admin) return NextResponse.json({ error: "unavailable" }, { status: 503 })
  const { data } = await admin.from("crm_settings").select("vehicle")
  for (const row of data || []) {
    const t = ((row as { vehicle?: Record<string, unknown> }).vehicle?.liveTracking || null) as LiveTracking | null
    if (t && t.token === token) {
      if (!trackActive(t)) return NextResponse.json({ active: false })
      return NextResponse.json({
        active: true, driverName: t.driverName, pickupAddress: t.pickupAddress, pickupTime: t.pickupTime,
        lat: t.lat, lng: t.lng, pickupLat: t.pickupLat, pickupLng: t.pickupLng,
        etaMinutes: etaMinutes(t), updatedAt: t.updatedAt,
      })
    }
  }
  return NextResponse.json({ error: "not_found" }, { status: 404 })
}
