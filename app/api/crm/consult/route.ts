import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import {
  consultGithub,
  consultSupabase,
  consultVercel,
  readServiceConfig,
} from "@/lib/crm/service-keys"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * CONSULTA CON CLAVES DE SERVICIO (manual §77) — SOLO LECTURA.
 * POST { source: "github", action: "read_file" | "list", path }
 *      { source: "vercel", action: "deployments" }
 *      { source: "supabase", action: "tables" }
 *      { source: "supabase", action: "query", table, limit? }
 * Puertas, en orden: sesión del dueño (401) → switch de acceso EN
 * EL SERVIDOR encendido (403 service_access_off, aunque la clave
 * exista) → clave del servicio guardada (503 *_not_configured) →
 * consulta GET contra el servicio. Ninguna escritura, ningún commit,
 * ningún despliegue sale de esta ruta: eso sigue siendo del
 * ejecutor del equipo.
 */
export async function POST(request: Request) {
  const supabase = await crmSupabaseServer()
  if (!supabase) {
    return NextResponse.json({ error: "crm_cloud_not_configured" }, { status: 503 })
  }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  let body: {
    source?: unknown
    action?: unknown
    path?: unknown
    table?: unknown
    limit?: unknown
  } = {}
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 })
  }

  const cfg = await readServiceConfig()
  if (!cfg.accessEnabled) {
    return NextResponse.json({ error: "service_access_off" }, { status: 403 })
  }

  const source = typeof body.source === "string" ? body.source : ""
  const action = typeof body.action === "string" ? body.action : ""
  const str = (v: unknown) => (typeof v === "string" ? v : "")

  let result
  if (source === "github" && (action === "read_file" || action === "list")) {
    result = await consultGithub(cfg.keys, action, str(body.path))
  } else if (source === "vercel" && action === "deployments") {
    result = await consultVercel(cfg.keys)
  } else if (source === "supabase" && (action === "tables" || action === "query")) {
    result = await consultSupabase(
      cfg.keys,
      action,
      str(body.table),
      typeof body.limit === "number" ? body.limit : 0,
    )
  } else {
    return NextResponse.json({ error: "unknown_consult" }, { status: 400 })
  }

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  return NextResponse.json({ source: result.source, data: result.data })
}
