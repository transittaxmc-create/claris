import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { readAgentActivity } from "@/lib/crm/agent-activity"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * BITÁCORA DE LOS AGENTES (manual §79): lectura del feed de
 * actividad que el panel del chat muestra en Follow-up → AGENT LOG.
 * Solo lectura y solo con la sesión del dueño: sin sesión → 401.
 * Las entradas las publica Amani por su ruta de escritura directa
 * al CRM (ver lib/crm/agent-activity.ts para el formato).
 */
export async function GET() {
  const supabase = await crmSupabaseServer()
  if (!supabase) {
    return NextResponse.json({ error: "crm_cloud_not_configured" }, { status: 503 })
  }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }
  const entries = await readAgentActivity()
  return NextResponse.json({ entries })
}
