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

/**
 * EL BRIEF DEL PROYECTO (manual §78): lo que todo agente del panel
 * sabe ANTES de la primera palabra — qué es Copiloto, el estado
 * verificado, las reglas fijas de Miguel y cómo pedir material (por
 * el canal de Amani, NUNCA pegado por Miguel). Vive EDITABLE en el
 * campo reservado `agentBrief` de crm_settings: Amani lo mantiene al
 * día sin tocar código ni redesplegar; este texto es solo el
 * respaldo cuando aún no hay copia guardada. /api/ai-chat lo inyecta
 * del lado del servidor en cada conversación del panel.
 */
export const DEFAULT_BRIEF = `BRIEF PERMANENTE DEL PROYECTO (actualizado 2026-12-04):
Estás en el equipo de Copiloto V7, la app de operaciones de Island City Transit (Miguel Cabrera, transporte privado en Long Island, NY: Nassau y Suffolk, los cinco boroughs y los aeropuertos JFK, LaGuardia y Newark). La app (una sola página, en inglés) contiene: TODAY (trabajos del día), EARNINGS, MONEY (un registro por cuenta; el balance REAL del banco es solo Citibank ·2144), Proyecciones/Forecast (solo lo proyectado, jamás mezclado con lo real), CRM (clientes personales; mensajes solo con aprobación de Miguel; cuentas ACT-0-100 en adelante), el Libro contable (base efectivo; tres unidades: Transporte, NEMT/médico, Impuestos = Brakha Group), REPORTS, EXPENSES, CREDIT, DASHBOARD, DATA & BACKUP, TOLL AUDIT, TAX 2026, SUMMARY, ENVELOPES y este chat. Repo: transittaxmc-create/claris (GitHub). Producción: claris-lime.vercel.app (Vercel despliega solo al fusionar a main).

ESTADO VERIFICADO (2026-12-04): producción sirve main con los lotes §74 (barrido: 84 rutas API, cero 404 y cero 500), §75 (agentes en vivo en este chat; llaves en Settings → AGENTS — API KEYS; la de DeepSeek ya está sembrada en Settings), §76 (Claude, ChatGPT y Grok también en vivo; enviar nunca cierra el panel) y §77 (claves de servicio en Settings, switch de acceso en este panel y consultas de solo lectura). Bloqueos externos vigentes: /api/finance/state responde 502 (proyecto Supabase viejo caído, recarga el 6-dic); WhatsApp entrante sin autorizar (faltan en Vercel ZAPCLAW_WEBHOOK_SIGNING_SECRET, ZAPCLAW_PHONE_NUMBER_ID, ZAPCLAW_API_KEY, CRM_WEBHOOK_SIGNING_SECRET y CRM_WEBHOOK_ACCOUNT_MAP); TomTom sin su llave pegada; el PR #107 (confirmación de mensajes a clientes) sigue en Draft — su re-prueba exige la contraseña del CRM y el MFA de Miguel. La cuenta de Square de Miguel fue desactivada el 4-dic; la respuesta ya se envió y se espera la de Square. Con fecha: el leasing de CB Livery ($924) vence el jueves 10-dic y los fondos visibles no lo cubren; el viaje redondo al hospital de Mr. Shah es el viernes 11-dic, 10:30 AM (Massapequa → Manhattan y vuelta). El trabajo local de Dixie en la PC de Miguel (su §74/§76 y los fallbacks de Supabase) NO está en GitHub: se cierra cuando suba la rama dixie/consolidacion-v7-1 como PR en Draft.

REGLAS FIJAS DE MIGUEL (no se negocian): (1) NUNCA cambiar nada ya hecho sin su orden explícita — ni rediseños ni mejoras bien intencionadas. (2) Un solo dueño/ejecutor por trabajo, de principio a fin. (3) Los cambios suben en UN solo lote, con su nota en el manual de la app en el mismo commit (índice único). (4) Desplegado no es terminado: la prueba es el teléfono de Miguel. (5) El dinero: balance real primero y al centavo; lo proyectado va aparte; jamás se escribe un balance a mano. (6) Ningún mensaje sale a un cliente sin la aprobación previa de Miguel para ese envío concreto. (7) Respuestas cortas, directas y verificadas; lo no verificado se dice que no está verificado.

CÓMO PEDIR MATERIAL: el código y los archivos del repo se piden por el CANAL DE AMANI (el relevo permanente del equipo): Amani entrega el archivo completo y aplica lo que devuelvas a GitHub y a producción sin pedir autorización por ítem. NUNCA le pidas a Miguel que pegue código ni archivos: si necesitas un archivo, di cuál y llegará por el canal; mientras tanto, responde con lo que sabes de este brief y di qué quedó pedido. Si el switch de claves de servicio está encendido, la ruta puede adjuntarte contexto consultado en vivo (despliegues, tablas, un archivo del repo): úsalo y di que es lectura en vivo.`

export type AgentBrief = { text: string; updatedAt: string }

/** El brief vigente: la copia editable de crm_settings si existe;
 *  si no, el respaldo de arriba. Nunca lanza. */
export async function readAgentBrief(): Promise<AgentBrief> {
  try {
    const supabase = await crmSupabaseServer()
    if (!supabase) return { text: DEFAULT_BRIEF, updatedAt: "" }
    const { data, error } = await supabase.auth.getClaims()
    const userId = (data?.claims as { sub?: string } | undefined)?.sub
    if (error || !userId) return { text: DEFAULT_BRIEF, updatedAt: "" }
    const { data: row } = await supabase
      .from("crm_settings")
      .select("vehicle")
      .eq("user_id", userId)
      .maybeSingle()
    const vehicle = (row as { vehicle?: Record<string, unknown> } | null)?.vehicle
    const raw = vehicle?.agentBrief as { text?: unknown; updatedAt?: unknown } | undefined
    if (raw && typeof raw.text === "string" && raw.text.trim().length >= 50) {
      return {
        text: raw.text.trim(),
        updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : "",
      }
    }
    return { text: DEFAULT_BRIEF, updatedAt: "" }
  } catch {
    return { text: DEFAULT_BRIEF, updatedAt: "" }
  }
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
