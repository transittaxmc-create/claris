/**
 * §148 — GRANTS POR AGENTE (§122, orden de Miguel 2026-12-10
 * «Copiloto V7 termina todo pendiente»).
 *
 * Lógica pura, sin red ni base de datos, para que las pruebas la
 * ejerciten con datos de prueba:
 *  - qué agentes pueden recibir un grant de lectura y de qué
 *    herramientas (la misma lista de la Sala y de las rutas);
 *  - si un grant guardado autoriza de verdad a un agente: sin fila
 *    habilitada para ESE agente y ESA herramienta, no hay acceso —
 *    el grant de otro agente nunca presta acceso;
 *  - si un fallo de la base es el check viejo de participantes
 *    (agent_threads_participants_allowed / agent_tool_permissions_
 *    agent_id_check, SQLSTATE 23514): eso significa que el SQL
 *    20261208_agent_threads_allow_all_agents.sql todavía no se
 *    corrió en el SQL Editor de Miguel, y la pantalla debe decirlo
 *    con esas palabras, no con un error mudo.
 */

export const GRANT_AGENTS = new Set([
  "deepseek", "openai", "anthropic", "gemini", "muse", "xai",
  "openrouter", "zai", "groq", "cloudflare", "antigravity",
  "siliconflow", "mistral", "cohere", "pollinations", "scaleway",
  "alibaba", "requesty", "vercel-gateway", "netmind", "meta", "ollama",
])

/** §294 (Miguel 2026-12-21 14:58-14:59 EST: «No all agents» +
 * «Not all agents are active»): TODOS los agentes, no solo cinco.
 * Los 22 de Sala/Gateway viven en GRANT_AGENTS; los custom de
 * Settings (hasta 12, id dinámico) entran como custom:<id> con el
 * mismo switch FULL propio. ACTIVE manda: sin ACTIVATE no hay
 * acceso aunque FULL esté ON (verifyFullGate); al activarse, el
 * switch ya funciona. Nadie se activa solo. */
export function isFullAgentId(id: unknown): id is string {
  return typeof id === "string" && (GRANT_AGENTS.has(id) || /^custom:[A-Za-z0-9_-]{1,80}$/.test(id))
}
export const ALL_SALA_AGENTS = [
  ["meta","Meta","Muse Ember 1.1"],["muse","Amani","Muse (Gateway)"],
  ["deepseek","DeepSeek","deepseek-flash"],["openai","ChatGPT","gpt-4o-mini"],
  ["anthropic","Claude","claude-sonnet-5-5"],["gemini","Gemini","gemini-3.5-flash-lite"],
  ["xai","Grok","grok-4"],["openrouter","OpenRouter","free package"],
  ["zai","Z.AI","GLM free package"],["groq","Groq","free tier"],
  ["cloudflare","Cloudflare","Workers AI free package"],["antigravity","Antigravity","antigravity-preview-09-2026"],
  ["siliconflow","SiliconFlow","free tier"],["mistral","Mistral","free Experiment"],
  ["cohere","Cohere","Command free trial"],["pollinations","Pollinations","Quest credits"],
  ["scaleway","Scaleway","beta free"],["alibaba","Alibaba","Qwen free quota"],
  ["requesty","Requesty","free tier"],["vercel-gateway","Vercel AI Gateway","$0 catalog"],
  ["netmind","NetMind","signup credits"],["ollama","Ollama","Ollama Cloud (model in Settings)"],
] as const
/** ACTIVE = configurado Y ACTIVATE encendido por Miguel en Sala.
 * INACTIVE = sin llave o sin ACTIVATE: listado, sin acceso FULL. */
export function agentActiveState(configured: boolean, activateOn: boolean): "ACTIVE" | "INACTIVE" {
  return configured && activateOn ? "ACTIVE" : "INACTIVE"
}

export const GRANT_READ_TOOLS = new Set([
  "github.read",
  "github.search",
  "github.ci",
  "vercel.deployments.read",
  "vercel.logs.read",
  "supabase.schema.read",
  "supabase.query",
])

// §150 (orden de Miguel 2026-12-10 ~08:02 EST): acceso FULL con
// switch — el agente encendido puede AÑADIR, MODIFICAR y CORREGIR
// código y subir el cambio. La herramienta de escritura es una
// sola y separada de las de lectura: su switch es la aprobación.
export const GRANT_WRITE_TOOLS = new Set([
  "github.write",
  "github.merge",
  "vercel.deploy",
  "supabase.write",
])

// §162 (orden de Miguel 2026-12-11 ~08:07 EST): UN switch por
// agente, acceso COMPLETO — entrar y modificar Copiloto. El switch
// FULL enciende/apaga las cuatro herramientas a la vez (escribir
// código + leer GitHub/Vercel/Supabase); apagado = nada, ni leer
// ni modificar ni subir. Los secretos nunca llegan al agente: las
// llaves viven solo en el servidor.
// §245 FULL REAL: el switch enciende lectura/búsqueda/CI, escritura,
// merge, deploy y Supabase operativo. Un FULL viejo (4 filas §162) ya
// abierto por Miguel sigue contando como FULL abierto: nadie tiene
// que volver a tocar el switch para que el acceso real aplique.
export const FULL_ACCESS_TOOLS = [
  "github.write",
  "github.read",
  "github.search",
  "github.ci",
  "github.merge",
  "vercel.deployments.read",
  "vercel.logs.read",
  "vercel.deploy",
  "supabase.schema.read",
  "supabase.query",
  "supabase.write",
] as const

export const LEGACY_FULL_ACCESS_TOOLS = [
  "github.write",
  "github.read",
  "vercel.deployments.read",
  "supabase.schema.read",
] as const

/** El switch FULL de un agente está encendido solo si las cuatro
 *  herramientas están habilitadas para ESE agente. */
export function fullAccessOn(rows: GrantRow[], agentId: string): boolean {
  const legacy = LEGACY_FULL_ACCESS_TOOLS.every((tool) =>
    tool === "github.write" ? grantAllowsWrite(rows, agentId, tool) : grantAllows(rows, agentId, tool),
  )
  const current = FULL_ACCESS_TOOLS.every((tool) =>
    GRANT_WRITE_TOOLS.has(tool) ? grantAllowsWrite(rows, agentId, tool) : grantAllows(rows, agentId, tool),
  )
  return legacy || current
}

export const SALA_SQL_FILE = "20261208_agent_threads_allow_all_agents.sql"

export type GrantRow = {
  agent_id?: unknown
  tool_key?: unknown
  access_level?: unknown
  enabled?: unknown
  approval_required?: unknown
  updated_at?: unknown
}

/**
 * §245 corrección (Miguel 2026-12-13 15:21 EST: «a Amani no le
 * puedo dar FULL, el switch no se queda»): el switch FULL es POR
 * AGENTE, no por tema. Las filas históricas viven por hilo, así
 * que la decisión vigente es la fila MÁS RECIENTE de ese agente y
 * esa herramienta entre todos los hilos del dueño. Abrir otro
 * tema o el chat privado de Amani ya no apaga el switch, y
 * apagarlo en cualquier tema lo apaga en todos (la fila apagada
 * es la más reciente y manda).
 */
export function latestGrantRows(rows: GrantRow[]): GrantRow[] {
  const byKey = new Map<string, GrantRow>()
  for (const row of rows || []) {
    if (!row || typeof row.agent_id !== "string" || typeof row.tool_key !== "string") continue
    const key = `${row.agent_id}:${row.tool_key}`
    const prev = byKey.get(key)
    const at = typeof row.updated_at === "string" ? row.updated_at : ""
    const prevAt = prev && typeof prev.updated_at === "string" ? prev.updated_at : ""
    if (!prev || at >= prevAt) byKey.set(key, row)
  }
  return [...byKey.values()]
}

/** Un grant autoriza solo si la fila es de ese agente, de esa
 *  herramienta, está habilitada, es de lectura y no espera otra
 *  aprobación: el switch de Miguel ES la aprobación. */
export function grantAllows(rows: GrantRow[], agentId: string, toolKey: string): boolean {
  return latestGrantRows(rows || []).some(
    (row) =>
      row &&
      row.agent_id === agentId &&
      row.tool_key === toolKey &&
      row.enabled === true &&
      row.access_level === "read" &&
      row.approval_required === false,
  )
}

/** §150: escritura solo con fila habilitada, nivel write, sin
 *  aprobación pendiente y para ESE agente. */
export function grantAllowsWrite(rows: GrantRow[], agentId: string, toolKey: string): boolean {
  return latestGrantRows(rows || []).some(
    (row) =>
      row &&
      row.agent_id === agentId &&
      row.tool_key === toolKey &&
      row.enabled === true &&
      row.access_level === "write" &&
      row.approval_required === false,
  )
}

/** Herramientas que ese agente puede usar según los grants guardados. */
export function allowedToolsFor(rows: GrantRow[], agentId: string): Set<string> {
  const allowed = new Set<string>()
  for (const toolKey of GRANT_READ_TOOLS) {
    if (grantAllows(rows, agentId, toolKey)) allowed.add(toolKey)
  }
  return allowed
}

type DbErrorLike = { code?: unknown; message?: unknown; details?: unknown } | null | undefined

/** El check viejo de la base admite solo los cinco agentes
 *  originales; cualquier agente nuevo choca con él (23514) hasta
 *  que Miguel corra el SQL. Ese fallo se nombra, no se esconde. */
export function isSalaSqlPendingError(error: DbErrorLike): boolean {
  if (!error || typeof error !== "object") return false
  const code = typeof error.code === "string" ? error.code : ""
  const text = [error.message, error.details]
    .filter((v): v is string => typeof v === "string")
    .join(" ")
  if (/agent_threads_participants_allowed|agent_tool_permissions_agent_id_check/.test(text)) return true
  return code === "23514" && /participant|agent/i.test(text)
}

export const SALA_SQL_PENDING_MESSAGE =
  `This agent can't be granted yet: the database still admits only the original five agents. ` +
  `Run ${SALA_SQL_FILE} in your Supabase SQL Editor first. Nothing was granted.`

/** §255 (Miguel 22:16 EST, probado contra producción): la base real
 * todavía tiene el check viejo agent_tool_permissions_tool_key_check,
 * que solo admite las 4 herramientas §162. El POST FULL de 11 filas
 * moría 23514 en producción y el switch se revertía en pantalla
 * («no quieren prenderse/apagarse»), aunque la prueba local con
 * servidor de prueba pasaba 42/42. Si el check rechaza las
 * herramientas nuevas, el mismo toque escribe las 4 legacy — que
 * fullAccessOn ya cuenta como FULL abierto — sin pedirle SQL a
 * Miguel para que el switch funcione hoy. */
export function isToolKeyConstraintError(error: DbErrorLike): boolean {
  if (!error || typeof error !== "object") return false
  const text = [error.message, error.details].filter((v): v is string => typeof v === "string").join(" ")
  return /agent_tool_permissions_tool_key_check/.test(text)
}

export function fullGrantFallbackKeys(requested: readonly string[], error: DbErrorLike): string[] | null {
  if (!isToolKeyConstraintError(error)) return null
  if (!FULL_ACCESS_TOOLS.every((k) => requested.includes(k))) return null
  return [...LEGACY_FULL_ACCESS_TOOLS]
}

/** §259 (Miguel 2026-12-14 07:14 EST, probado contra producción):
 *  la base real todavía rechaza a meta/pollinations/scaleway/
 *  alibaba/requesty/vercel-gateway/netmind con el check viejo de
 *  agent_id — esos 7 no tienen NI UNA fila FULL en producción, por
 *  eso el FULL de Meta no prendía aunque ACTIVATE sí. Sin pedirle
 *  SQL a Miguel: cada toque FULL se guarda también en el servidor
 *  (crm_settings.vehicle.salaFullSwitches) y esa decisión, con su
 *  hora, manda sobre las filas viejas en pantalla y en el ejecutor.
 *  FULL sigue siendo FULL real: el ejecutor lee estas filas igual. */
export function salaFullSwitchRows(raw: unknown): GrantRow[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return []
  const rows: GrantRow[] = []
  for (const [agentId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!isFullAgentId(agentId)) continue
    const v = value && typeof value === "object" ? (value as Record<string, unknown>) : {}
    if (typeof v.enabled !== "boolean") continue
    const at = typeof v.at === "string" ? v.at : ""
    for (const tool of LEGACY_FULL_ACCESS_TOOLS) {
      rows.push({
        agent_id: agentId,
        tool_key: tool,
        enabled: v.enabled,
        access_level: tool === "github.write" ? "write" : "read",
        approval_required: false,
        updated_at: at,
      })
    }
  }
  return rows
}
