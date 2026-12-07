import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { getTomTomKey } from "@/lib/crm/tomtom-key"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * SETTINGS → TOMTOM (manual §67): Miguel pega su llave de TomTom
 * una sola vez y queda guardada como SU dato privado en su fila de
 * crm_settings (campo reservado tomtomApiKey dentro del vehículo).
 * - GET devuelve SOLO { configured } — la llave jamás baja.
 * - POST valida la llave CONTRA TOMTOM antes de guardarla (una
 *   geocodificación de prueba): si TomTom la rechaza (401/403), no
 *   se guarda y la pantalla lo dice. Si TomTom no responde, se
 *   guarda marcada como no verificada.
 * - DELETE la borra de su fila.
 * - La ruta de estado quita el campo de la bajada al cliente y lo
 *   preserva cuando el vehículo se guarda sin él: el navegador
 *   nunca vuelve a ver la llave. El consumo (mapa/ruta) es solo
 *   server-side vía lib/crm/tomtom-key.ts.
 */

async function session() {
  const supabase = await crmSupabaseServer()
  if (!supabase) return { error: NextResponse.json({ error: "crm_cloud_not_configured" }, { status: 503 }) }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) }
  return { supabase, userId }
}

async function readVehicle(
  supabase: Awaited<ReturnType<typeof crmSupabaseServer>>,
  userId: string,
): Promise<Record<string, unknown>> {
  if (!supabase) return {}
  const { data } = await supabase.from("crm_settings").select("vehicle").eq("user_id", userId).maybeSingle()
  const vehicle = (data as { vehicle?: Record<string, unknown> } | null)?.vehicle
  return vehicle && typeof vehicle === "object" ? vehicle : {}
}

export async function GET() {
  const s = await session()
  if ("error" in s) return s.error
  return NextResponse.json({ configured: !!(await getTomTomKey()) })
}

export async function POST(request: Request) {
  const s = await session()
  if ("error" in s) return s.error
  let body: { key?: unknown } = {}
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 })
  }
  const key = typeof body.key === "string" ? body.key.trim() : ""
  if (key.length < 10 || key.length > 512 || /\s/.test(key)) {
    return NextResponse.json({ error: "invalid_key" }, { status: 400 })
  }
  // Validación contra TomTom ANTES de guardar: una geocodificación
  // mínima. 401/403 = llave rechazada (no se guarda); red caída =
  // se guarda sin verificar y la respuesta lo dice.
  let verified = false
  try {
    const res = await fetch(
      `https://api.tomtom.com/search/2/geocode/JFK%20Airport.json?key=${encodeURIComponent(key)}&countrySet=US&limit=1`,
      { signal: AbortSignal.timeout(8000) },
    )
    if (res.status === 401 || res.status === 403) {
      return NextResponse.json({ error: "key_rejected_by_tomtom" }, { status: 422 })
    }
    verified = res.ok
  } catch {
    verified = false
  }
  const vehicle = await readVehicle(s.supabase, s.userId)
  vehicle.tomtomApiKey = key
  const { error } = await s.supabase.from("crm_settings").upsert(
    { user_id: s.userId, vehicle, updated_at: new Date().toISOString() },
    { onConflict: "user_id" },
  )
  if (error) return NextResponse.json({ error: "save_failed" }, { status: 502 })
  return NextResponse.json({ configured: true, verified })
}

export async function DELETE() {
  const s = await session()
  if ("error" in s) return s.error
  const vehicle = await readVehicle(s.supabase, s.userId)
  if ("tomtomApiKey" in vehicle) {
    delete vehicle.tomtomApiKey
    const { error } = await s.supabase.from("crm_settings").upsert(
      { user_id: s.userId, vehicle, updated_at: new Date().toISOString() },
      { onConflict: "user_id" },
    )
    if (error) return NextResponse.json({ error: "save_failed" }, { status: 502 })
  }
  return NextResponse.json({ configured: !!((process.env.TOMTOM_API_KEY ?? "").trim()) })
}
