import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { sanitizeAgentAudit } from "@/lib/crm/agent-audit"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * §233 — REGISTRO DE AUDITORÍA DE AGENTES: qué hizo cada agente
 * con las llaves de servicio en la Sala (subidas, denegaciones por
 * switch apagado, lecturas en vivo). Solo lectura, solo sesión del
 * dueño. Las entradas las escribe el servidor al ejecutar; nunca
 * contienen llaves.
 */
export async function GET() {
  const supabase = await crmSupabaseServer()
  if (!supabase) return NextResponse.json({ error: "crm_cloud_not_configured" }, { status: 503 })
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  const { data: row } = await supabase
    .from("crm_settings")
    .select("vehicle")
    .eq("user_id", userId)
    .maybeSingle()
  const vehicle = (row as { vehicle?: Record<string, unknown> } | null)?.vehicle
  return NextResponse.json({ entries: sanitizeAgentAudit(vehicle?.agentAudit) })
}
