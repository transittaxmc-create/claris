import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { serviceStatus, type ServiceKeys } from "@/lib/crm/service-keys"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * SETTINGS → SERVICE KEYS (manual §77): Miguel pega las claves de
 * servicio (GitHub, Vercel, Supabase) igual que las de los agentes
 * (§75) y la de TomTom (§67). Viven SOLO en el servidor, en su fila
 * de crm_settings, campos reservados `serviceKeys` / `serviceAccess`
 * del jsonb del vehículo; la ruta de estado los quita de la bajada y
 * los preserva al guardar — el navegador nunca recibe una clave.
 * - GET devuelve SOLO el estado { configured } por servicio y si el
 *   switch de acceso del panel está encendido.
 * - POST { field, value } guarda una clave (validándola en vivo
 *   contra el servicio cuando hay sonda barata: una clave rechazada
 *   NO se guarda). POST { access: boolean } mueve el switch — el
 *   estado queda en el servidor y la ruta de consulta lo verifica
 *   en cada llamada.
 * - DELETE { field } borra una clave.
 */

async function session() {
  const supabase = await crmSupabaseServer()
  if (!supabase) return { error: NextResponse.json({ error: "crm_cloud_not_configured" }, { status: 503 }) }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) }
  return { supabase, userId }
}

type SB = Awaited<ReturnType<typeof crmSupabaseServer>>

async function readVehicle(supabase: SB, userId: string): Promise<Record<string, unknown>> {
  if (!supabase) return {}
  const { data } = await supabase.from("crm_settings").select("vehicle").eq("user_id", userId).maybeSingle()
  const vehicle = (data as { vehicle?: Record<string, unknown> } | null)?.vehicle
  return vehicle && typeof vehicle === "object" ? vehicle : {}
}

async function writeVehicle(supabase: SB, userId: string, vehicle: Record<string, unknown>) {
  const { error } = await supabase!.from("crm_settings").upsert(
    { user_id: userId, vehicle, updated_at: new Date().toISOString() },
    { onConflict: "user_id" },
  )
  return error
}

function readKeys(vehicle: Record<string, unknown>): ServiceKeys {
  const raw = (vehicle.serviceKeys || {}) as Record<string, unknown>
  const out: ServiceKeys = {}
  for (const f of ["githubToken", "vercelToken", "supabaseUrl", "supabaseServiceKey"] as const) {
    const v = raw[f]
    if (typeof v === "string" && v.trim()) out[f] = v.trim()
  }
  return out
}

function readAccess(vehicle: Record<string, unknown>): boolean {
  const a = vehicle.serviceAccess as { enabled?: unknown } | undefined
  return !!a && a.enabled === true
}

const FIELDS = ["githubToken", "vercelToken", "supabaseUrl", "supabaseServiceKey"] as const
type Field = (typeof FIELDS)[number]

const validSecret = (v: string) => v.length >= 10 && v.length <= 1024 && !/\s/.test(v)
const validUrl = (v: string) => {
  try {
    return new URL(v).protocol === "https:"
  } catch {
    return false
  }
}

/** Sonda en vivo antes de guardar (patrón TomTom/agentes): rechazo
 *  del servicio (401/403) = no se guarda; red caída = se guarda sin
 *  verificar. La URL de Supabase sola no tiene sonda: se valida su
 *  forma; la service-role se sonda contra la URL guardada o la que
 *  llega en el mismo guardado. */
async function probe(field: Field, value: string, keys: ServiceKeys): Promise<"ok" | "rejected" | "unknown"> {
  try {
    let res: Response
    if (field === "githubToken") {
      res = await fetch("https://api.github.com/user", {
        headers: { Authorization: `Bearer ${value}`, Accept: "application/vnd.github+json" },
        signal: AbortSignal.timeout(8000),
      })
    } else if (field === "vercelToken") {
      res = await fetch("https://api.vercel.com/v2/user", {
        headers: { Authorization: `Bearer ${value}` },
        signal: AbortSignal.timeout(8000),
      })
    } else if (field === "supabaseServiceKey") {
      const base = (keys.supabaseUrl || "").replace(/\/+$/, "")
      if (!base) return "unknown"
      res = await fetch(`${base}/rest/v1/`, {
        headers: { apikey: value, Authorization: `Bearer ${value}` },
        signal: AbortSignal.timeout(8000),
      })
    } else {
      return "unknown"
    }
    if (res.ok) return "ok"
    if (res.status === 401 || res.status === 403) return "rejected"
    return "unknown"
  } catch {
    return "unknown"
  }
}

export async function GET() {
  const s = await session()
  if ("error" in s) return s.error
  const vehicle = await readVehicle(s.supabase, s.userId)
  return NextResponse.json(
    serviceStatus({ keys: readKeys(vehicle), accessEnabled: readAccess(vehicle) }),
  )
}

export async function POST(request: Request) {
  const s = await session()
  if ("error" in s) return s.error
  let body: { field?: unknown; value?: unknown; access?: unknown } = {}
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 })
  }
  const vehicle = await readVehicle(s.supabase, s.userId)

  // ── Switch de acceso (el estado vive en el servidor, §77) ───────
  if (typeof body.access === "boolean") {
    vehicle.serviceAccess = { enabled: body.access }
    const error = await writeVehicle(s.supabase, s.userId, vehicle)
    if (error) return NextResponse.json({ error: "save_failed" }, { status: 502 })
    return NextResponse.json(
      serviceStatus({ keys: readKeys(vehicle), accessEnabled: body.access }),
    )
  }

  // ── Guardar una clave de servicio ───────────────────────────────
  const field = body.field as Field
  if (!FIELDS.includes(field)) {
    return NextResponse.json({ error: "unknown_field" }, { status: 400 })
  }
  const value = typeof body.value === "string" ? body.value.trim() : ""
  if (field === "supabaseUrl" ? !validUrl(value) : !validSecret(value)) {
    return NextResponse.json({ error: "invalid_value" }, { status: 400 })
  }
  const keys = readKeys(vehicle)
  const verdict = await probe(field, value, keys)
  if (verdict === "rejected") {
    return NextResponse.json({ error: `key_rejected_by_${field}` }, { status: 422 })
  }
  keys[field] = value
  vehicle.serviceKeys = keys
  const error = await writeVehicle(s.supabase, s.userId, vehicle)
  if (error) return NextResponse.json({ error: "save_failed" }, { status: 502 })
  return NextResponse.json({
    ...serviceStatus({ keys, accessEnabled: readAccess(vehicle) }),
    verified: verdict === "ok",
  })
}

export async function DELETE(request: Request) {
  const s = await session()
  if ("error" in s) return s.error
  let body: { field?: unknown } = {}
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 })
  }
  const field = body.field as Field
  if (!FIELDS.includes(field)) {
    return NextResponse.json({ error: "unknown_field" }, { status: 400 })
  }
  const vehicle = await readVehicle(s.supabase, s.userId)
  const keys = readKeys(vehicle)
  delete keys[field]
  vehicle.serviceKeys = keys
  const error = await writeVehicle(s.supabase, s.userId, vehicle)
  if (error) return NextResponse.json({ error: "save_failed" }, { status: 502 })
  return NextResponse.json(serviceStatus({ keys, accessEnabled: readAccess(vehicle) }))
}
