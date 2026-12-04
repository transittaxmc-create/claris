import "server-only"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"

/**
 * BITÁCORA DE LOS AGENTES (manual §79): el feed de actividad que el
 * panel del chat muestra en Follow-up → AGENT LOG. Vive en el campo
 * reservado `agentActivity` del jsonb del vehículo en crm_settings.
 *
 * QUIÉN ESCRIBE: Amani, por su ruta de escritura directa al CRM
 * (la misma con la que sembró la llave de DeepSeek): PATCH de la
 * fila crm_settings del dueño con vehicle.agentActivity = lista de
 * entradas. Cada paso del relevo se publica ahí: archivo/ruta en
 * revisión, veredicto, sugerencia, corrección, siguiente paso.
 *
 * FORMATO de cada entrada (los escritores lo respetan):
 *   { at: ISO-8601, agent: "Dixie" | "Amani" | "ChatGPT" | …,
 *     kind: "review" | "verdict" | "suggestion" | "fix" | "step" | "note",
 *     text: string ≤ 500 }
 * La lista se mantiene con las últimas 80 entradas, en orden de
 * llegada (la ruta las devuelve ordenadas por `at`).
 *
 * La app SOLO LEE este registro (ruta /api/crm/agent-activity, con
 * sesión del dueño). La ruta de estado quita el campo de la bajada
 * del vehículo y lo preserva al guardar, para que ningún guardado
 * del cliente lo pise.
 */

export type AgentActivityEntry = {
  at: string
  agent: string
  kind: string
  text: string
}

const KINDS = ["review", "verdict", "suggestion", "fix", "step", "note"]

function sanitize(raw: unknown): AgentActivityEntry[] {
  if (!Array.isArray(raw)) return []
  const out: AgentActivityEntry[] = []
  for (const e of raw as Array<Record<string, unknown>>) {
    if (!e || typeof e !== "object") continue
    const at = typeof e.at === "string" ? e.at : ""
    const agent = typeof e.agent === "string" ? e.agent.trim().slice(0, 40) : ""
    const kind = typeof e.kind === "string" && KINDS.includes(e.kind) ? e.kind : "note"
    const text = typeof e.text === "string" ? e.text.trim().slice(0, 500) : ""
    if (!agent || !text) continue
    out.push({ at, agent, kind, text })
  }
  out.sort((a, b) => (a.at || "").localeCompare(b.at || ""))
  return out.slice(-80)
}

/** Lee la bitácora del dueño de la sesión actual. Sin sesión o ante
 *  cualquier fallo devuelve lista vacía. Nunca lanza. */
export async function readAgentActivity(): Promise<AgentActivityEntry[]> {
  try {
    const supabase = await crmSupabaseServer()
    if (!supabase) return []
    const { data, error } = await supabase.auth.getClaims()
    const userId = (data?.claims as { sub?: string } | undefined)?.sub
    if (error || !userId) return []
    const { data: row } = await supabase
      .from("crm_settings")
      .select("vehicle")
      .eq("user_id", userId)
      .maybeSingle()
    const vehicle = (row as { vehicle?: Record<string, unknown> } | null)?.vehicle
    return sanitize(vehicle?.agentActivity)
  } catch {
    return []
  }
}
