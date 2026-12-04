import "server-only"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"

/**
 * LAS LLAVES DE LOS AGENTES — lectura SOLO server-side (manual §75).
 * Miguel pega las llaves en Settings → AGENTS — API KEYS; viven en su
 * fila de crm_settings, dentro del jsonb del vehículo, en el campo
 * reservado `agentConfig` (el mismo patrón que tomtomApiKey, §67):
 *   agentConfig = {
 *     keys:   { gemini?, deepseek?, anthropic?, openai?, xai? },
 *     custom: [{ id, name, apiKey, model?, endpoint? }]  // agentes
 *             // extra que Miguel agrega; endpoint compatible OpenAI
 *   }
 * La ruta de estado quita `agentConfig` de la bajada al cliente y lo
 * preserva al guardar el vehículo: el navegador NUNCA recibe una llave.
 * Orden de fuentes para un agente integrado: 1) la llave guardada en
 * Settings; 2) la variable de entorno (GEMINI_API_KEY / OPENAI_API_KEY
 * / DEEPSEEK_API_KEY / ANTHROPIC_API_KEY / XAI_API_KEY). Ninguna
 * función de este archivo devuelve una llave a una respuesta: quien
 * llama recibe la respuesta del agente o el estado { configured }.
 * §75: Gemini + DeepSeek (Dixie). §76: + Anthropic (Claude), OpenAI
 * (ChatGPT) y xAI (Grok), mismo patrón.
 */

export type BuiltInAgentId = "gemini" | "deepseek" | "anthropic" | "openai" | "xai"

export const BUILT_IN_AGENT_IDS: BuiltInAgentId[] = ["gemini", "deepseek", "anthropic", "openai", "xai"]

export type CustomAgent = {
  id: string
  name: string
  apiKey: string
  model?: string
  endpoint?: string
}

export type AgentConfig = {
  keys: Partial<Record<BuiltInAgentId, string>>
  custom: CustomAgent[]
}

const EMPTY: AgentConfig = { keys: {}, custom: [] }

function sanitize(raw: unknown): AgentConfig {
  if (!raw || typeof raw !== "object") return EMPTY
  const cfg = raw as { keys?: unknown; custom?: unknown }
  const keys: AgentConfig["keys"] = {}
  if (cfg.keys && typeof cfg.keys === "object") {
    for (const id of BUILT_IN_AGENT_IDS) {
      const v = (cfg.keys as Record<string, unknown>)[id]
      if (typeof v === "string" && v.trim()) keys[id] = v.trim()
    }
  }
  const custom: CustomAgent[] = []
  if (Array.isArray(cfg.custom)) {
    for (const c of cfg.custom as Array<Record<string, unknown>>) {
      if (!c || typeof c !== "object") continue
      const id = typeof c.id === "string" ? c.id : ""
      const name = typeof c.name === "string" ? c.name.trim() : ""
      const apiKey = typeof c.apiKey === "string" ? c.apiKey.trim() : ""
      if (!id || !name) continue
      custom.push({
        id,
        name,
        apiKey,
        ...(typeof c.model === "string" && c.model.trim() ? { model: c.model.trim() } : {}),
        ...(typeof c.endpoint === "string" && c.endpoint.trim() ? { endpoint: c.endpoint.trim() } : {}),
      })
    }
  }
  return { keys, custom }
}

/** Lee el agentConfig del dueño de la sesión actual. Sin sesión o ante
 *  cualquier fallo devuelve vacío: el llamador cae a las variables de
 *  entorno. Nunca lanza. */
export async function readAgentConfig(): Promise<AgentConfig> {
  try {
    const supabase = await crmSupabaseServer()
    if (!supabase) return EMPTY
    const { data, error } = await supabase.auth.getClaims()
    const userId = (data?.claims as { sub?: string } | undefined)?.sub
    if (error || !userId) return EMPTY
    const { data: row } = await supabase
      .from("crm_settings")
      .select("vehicle")
      .eq("user_id", userId)
      .maybeSingle()
    const vehicle = (row as { vehicle?: Record<string, unknown> } | null)?.vehicle
    return sanitize(vehicle?.agentConfig)
  } catch {
    return EMPTY
  }
}

const ENV_FALLBACK: Record<BuiltInAgentId, () => string> = {
  gemini: () => (process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY || "").trim(),
  deepseek: () => (process.env.DEEPSEEK_API_KEY || "").trim(),
  anthropic: () => (process.env.ANTHROPIC_API_KEY || "").trim(),
  openai: () => (process.env.OPENAI_API_KEY || "").trim(),
  xai: () => (process.env.XAI_API_KEY || "").trim(),
}

/** La llave vigente de un agente integrado: Settings primero, env var
 *  de respaldo. "" si no hay ninguna. */
export async function getBuiltInAgentKey(id: BuiltInAgentId): Promise<string> {
  const cfg = await readAgentConfig()
  return cfg.keys[id] || ENV_FALLBACK[id]()
}

/** Solo la variable de entorno (para la siembra §77: copiarla a
 *  Settings server-side sin que el valor pase por ningún cliente). */
export function getEnvAgentKey(id: BuiltInAgentId): string {
  return ENV_FALLBACK[id]()
}

export async function getCustomAgent(id: string): Promise<CustomAgent | null> {
  const cfg = await readAgentConfig()
  return cfg.custom.find((a) => a.id === id) || null
}

export type AgentsStatus = {
  gemini: { configured: boolean; source: "settings" | "env" | null }
  deepseek: { configured: boolean; source: "settings" | "env" | null }
  anthropic: { configured: boolean; source: "settings" | "env" | null }
  openai: { configured: boolean; source: "settings" | "env" | null }
  xai: { configured: boolean; source: "settings" | "env" | null }
  custom: Array<{ id: string; name: string; model?: string; endpoint?: string; configured: boolean }>
}

/** Estado público para Settings y para el panel del chat: qué agentes
 *  tienen llave y DE DÓNDE sale (Settings o variable del servidor) —
 *  JAMÁS las llaves. */
export async function getAgentsStatus(): Promise<AgentsStatus> {
  const cfg = await readAgentConfig()
  const st = (id: BuiltInAgentId) =>
    cfg.keys[id]
      ? { configured: true, source: "settings" as const }
      : ENV_FALLBACK[id]()
        ? { configured: true, source: "env" as const }
        : { configured: false, source: null }
  return {
    gemini: st("gemini"),
    deepseek: st("deepseek"),
    anthropic: st("anthropic"),
    openai: st("openai"),
    xai: st("xai"),
    custom: cfg.custom.map((a) => ({
      id: a.id,
      name: a.name,
      ...(a.model ? { model: a.model } : {}),
      ...(a.endpoint ? { endpoint: a.endpoint } : {}),
      configured: !!a.apiKey,
    })),
  }
}
