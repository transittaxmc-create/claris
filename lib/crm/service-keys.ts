import "server-only"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { allowedToolsFor, fullAccessOn, grantAllowsWrite, salaFullSwitchRows, type GrantRow } from "@/lib/crm/agent-grants"
import { FULL_TOOLS_PROMPT, isWorkInstruction } from "@/lib/crm/agent-full-tools"
import { extractAgentActions } from "@/lib/crm/agent-actions"
import { crmSupabaseAdminReady } from "@/lib/crm/supabase-admin"
import { appendAgentAudit, type AgentAuditEntry } from "@/lib/crm/agent-audit"
import { AGENT_REGISTRY_PATHS, agentInventoryContext, extractAgentInventory, extractGrantAgentIds, isAgentAuditIntent } from "@/lib/crm/agent-registry-inventory"

/**
 * CLAVES DE SERVICIO (manual §77): GitHub, Vercel y Supabase. Miguel
 * las pega en Settings → SERVICE KEYS; viven SOLO en el servidor, en
 * su fila de crm_settings, campos reservados `serviceKeys` y
 * `serviceAccess` del jsonb del vehículo (mismo patrón que
 * tomtomApiKey / agentConfig): la ruta de estado los quita de la
 * bajada y los preserva al guardar — el navegador NUNCA recibe una
 * clave de servicio, solo el estado { configured }.
 *
 * El switch «Acceso a claves de servicio» del panel del chat guarda
 * su estado en `serviceAccess.enabled` EN EL SERVIDOR (default:
 * apagado) y se verifica en el servidor en CADA consulta: apagado =
 * ninguna consulta usa las claves, existan o no.
 *
 * Alcance §245: con FULL abierto + instrucción de Miguel, el agente
 * usa herramientas reales server-side (full-tool-executor): registry,
 * buscar/leer repo, escribir rama+PR, CI, merge/deploy solo con
 * autorización de publicar, Vercel/Supabase operativos.
 */

export type ServiceKeys = {
  githubToken?: string
  vercelToken?: string
  supabaseUrl?: string
  supabaseServiceKey?: string
}

export type ServiceConfig = {
  keys: ServiceKeys
  accessEnabled: boolean
}

const EMPTY: ServiceConfig = { keys: {}, accessEnabled: false }

function sanitize(raw: unknown, rawAccess: unknown): ServiceConfig {
  const out: ServiceKeys = {}
  if (raw && typeof raw === "object") {
    const r = raw as Record<string, unknown>
    for (const f of ["githubToken", "vercelToken", "supabaseUrl", "supabaseServiceKey"] as const) {
      const v = r[f]
      if (typeof v === "string" && v.trim()) out[f] = v.trim()
    }
  }
  // §251 fallback sellado: lo pegado en Settings manda; si falta,
  // el servidor usa sus propias variables de entorno (nunca salen
  // al navegador ni al modelo). Supabase CRM ya vive en Vercel
  // (NEXT_PUBLIC_CRM_SUPABASE_URL + CRM_SUPABASE_SERVICE_ROLE_KEY,
  // verificado por nombre 2026-12-13): Miguel no tiene que pegar
  // esa llave otra vez. GitHub/Vercel no tienen variable hoy; si
  // Miguel añade GITHUB_TOKEN / VERCEL_TOKEN en Vercel, entran por
  // aquí sin pegado manual.
  if (!out.githubToken && process.env.GITHUB_TOKEN?.trim()) out.githubToken = process.env.GITHUB_TOKEN.trim()
  if (!out.vercelToken && process.env.VERCEL_TOKEN?.trim()) out.vercelToken = process.env.VERCEL_TOKEN.trim()
  if (!out.supabaseUrl && process.env.NEXT_PUBLIC_CRM_SUPABASE_URL?.trim()) out.supabaseUrl = process.env.NEXT_PUBLIC_CRM_SUPABASE_URL.trim()
  if (!out.supabaseServiceKey && process.env.CRM_SUPABASE_SERVICE_ROLE_KEY?.trim()) out.supabaseServiceKey = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY.trim()
  const accessEnabled =
    !!rawAccess && typeof rawAccess === "object" && (rawAccess as { enabled?: unknown }).enabled === true
  return { keys: out, accessEnabled }
}

/** Lee la configuración de servicio del dueño de la sesión actual.
 *  Sin sesión o ante cualquier fallo devuelve vacío (acceso apagado):
 *  el llamador niega la consulta. Nunca lanza, nunca devuelve claves
 *  a una respuesta — solo las usan las consultas server-side. */
export async function readServiceConfig(): Promise<ServiceConfig> {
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
    return sanitize(vehicle?.serviceKeys, vehicle?.serviceAccess)
  } catch {
    return EMPTY
  }
}

/** §233: constancia visible de qué hizo cada agente con las llaves
 *  (subida a PR, denegación, lectura en vivo). Sin llaves, best-effort. */
export async function recordAgentAudit(entries: AgentAuditEntry[]): Promise<void> {
  if (!entries.length) return
  try {
    const supabase = await crmSupabaseServer()
    if (!supabase) return
    const { data, error } = await supabase.auth.getClaims()
    const userId = (data?.claims as { sub?: string } | undefined)?.sub
    if (error || !userId) return
    const { data: row } = await supabase.from("crm_settings").select("vehicle").eq("user_id", userId).maybeSingle()
    const vehicle = ((row as { vehicle?: Record<string, unknown> } | null)?.vehicle || {}) as Record<string, unknown>
    vehicle.agentAudit = appendAgentAudit(vehicle.agentAudit, entries)
    await supabase.from("crm_settings").upsert({ user_id: userId, vehicle, updated_at: new Date().toISOString() }, { onConflict: "user_id" })
  } catch { /* best-effort: la línea honesta del chat manda */ }
}

/** §259: filas FULL guardadas en el servidor (vehicle.salaFullSwitches).
 *  La base de producción rechaza a 7 agentes con el check viejo; esta
 *  decisión de Miguel manda y el ejecutor la lee igual que la tabla. */
export async function readFullSwitchRows(): Promise<GrantRow[]> {
  try {
    const supabase = await crmSupabaseServer()
    if (!supabase) return []
    const { data: authData, error: authError } = await supabase.auth.getClaims()
    const userId = (authData?.claims as { sub?: string } | undefined)?.sub
    if (authError || !userId) return []
    const { data: row } = await supabase.from("crm_settings").select("vehicle").eq("user_id", userId).maybeSingle()
    const vehicle = (row as { vehicle?: Record<string, unknown> } | null)?.vehicle
    return salaFullSwitchRows(vehicle?.salaFullSwitches)
  } catch { return [] }
}

/** §259: guarda el toque FULL (uno o todos) en el servidor sin tocar
 *  llaves ni el resto del vehicle. Devuelve true solo si confirmó. */
export async function writeFullSwitches(updates: Record<string, boolean>): Promise<boolean> {
  try {
    const supabase = await crmSupabaseServer()
    if (!supabase) return false
    const { data: authData, error: authError } = await supabase.auth.getClaims()
    const userId = (authData?.claims as { sub?: string } | undefined)?.sub
    if (authError || !userId) return false
    const { data: row } = await supabase.from("crm_settings").select("vehicle").eq("user_id", userId).maybeSingle()
    const vehicle = { ...(((row as { vehicle?: Record<string, unknown> } | null)?.vehicle || {}) as Record<string, unknown>) }
    const current = vehicle.salaFullSwitches && typeof vehicle.salaFullSwitches === "object" && !Array.isArray(vehicle.salaFullSwitches)
      ? { ...(vehicle.salaFullSwitches as Record<string, unknown>) } : {}
    const at = new Date().toISOString()
    for (const [agentId, enabled] of Object.entries(updates)) current[agentId] = { enabled, at }
    vehicle.salaFullSwitches = current
    const { error } = await supabase.from("crm_settings").upsert({ user_id: userId, vehicle, updated_at: at }, { onConflict: "user_id" })
    return !error
  } catch { return false }
}

export type ServiceStatus = {
  github: { configured: boolean }
  vercel: { configured: boolean }
  supabase: { configured: boolean }
  accessEnabled: boolean
}

export function serviceStatus(cfg: ServiceConfig): ServiceStatus {
  return {
    github: { configured: !!cfg.keys.githubToken },
    vercel: { configured: !!cfg.keys.vercelToken },
    supabase: { configured: !!(cfg.keys.supabaseUrl && cfg.keys.supabaseServiceKey) },
    accessEnabled: cfg.accessEnabled,
  }
}

// ── Consultas de SOLO LECTURA ──────────────────────────────────────
// Repo y proyecto fijos: son las consultas de Copiloto sobre sí
// mismo; la clave decide si responden, no el destino.
const GITHUB_REPO = "transittaxmc-create/claris"
const VERCEL_PROJECT = "prj_EaOp8GqqgF0i4BBEp3CJSY8phcKW"

export type ConsultResult =
  | { ok: true; source: string; data: unknown }
  | { ok: false; error: string; status: number }

const timeout = (ms: number) => AbortSignal.timeout(ms)

export async function consultGithub(
  keys: ServiceKeys,
  action: string,
  path: string,
): Promise<ConsultResult> {
  if (!keys.githubToken) return { ok: false, error: "github_not_configured", status: 503 }
  const clean = (path || "").replace(/^\/+/, "")
  if (clean.includes("..")) return { ok: false, error: "invalid_path", status: 400 }
  const url =
    action === "read_file"
      ? `https://api.github.com/repos/${GITHUB_REPO}/contents/${clean}`
      : `https://api.github.com/repos/${GITHUB_REPO}/contents/${clean}`
  try {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${keys.githubToken}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      signal: timeout(10000),
    })
    if (!res.ok) return { ok: false, error: `github_http_${res.status}`, status: 502 }
    const data = (await res.json()) as Record<string, unknown>
    if (action === "read_file") {
      if (Array.isArray(data)) return { ok: false, error: "path_is_directory", status: 400 }
      const content =
        typeof data.content === "string"
          ? Buffer.from(data.content, "base64").toString("utf8")
          : ""
      return {
        ok: true,
        source: "github",
        data: { path: data.path, sha: data.sha, size: data.size, content /* §292: íntegro, sin corte — rangos en repo_read */ },
      }
    }
    const items = (Array.isArray(data) ? data : [data]).map((i) => {
      const it = i as Record<string, unknown>
      return { name: it.name, path: it.path, type: it.type }
    })
    return { ok: true, source: "github", data: { path: clean || "/", items: items.slice(0, 60) } }
  } catch {
    return { ok: false, error: "github_unreachable", status: 502 }
  }
}

export async function consultVercel(keys: ServiceKeys): Promise<ConsultResult> {
  if (!keys.vercelToken) return { ok: false, error: "vercel_not_configured", status: 503 }
  try {
    const res = await fetch(
      `https://api.vercel.com/v6/deployments?projectId=${VERCEL_PROJECT}&limit=5`,
      { headers: { Authorization: `Bearer ${keys.vercelToken}` }, signal: timeout(10000) },
    )
    if (!res.ok) return { ok: false, error: `vercel_http_${res.status}`, status: 502 }
    const data = (await res.json()) as { deployments?: Array<Record<string, unknown>> }
    const deployments = (data.deployments || []).map((d) => {
      const meta = (d.meta || {}) as Record<string, unknown>
      return {
        id: d.uid,
        state: d.state,
        target: d.target ?? null,
        url: d.url,
        sha: typeof meta.githubCommitSha === "string" ? meta.githubCommitSha.slice(0, 10) : null,
        ref: meta.githubCommitRef ?? null,
        created: d.created ? new Date(Number(d.created)).toISOString() : null,
      }
    })
    return { ok: true, source: "vercel", data: { deployments } }
  } catch {
    return { ok: false, error: "vercel_unreachable", status: 502 }
  }
}

export async function consultSupabase(
  keys: ServiceKeys,
  action: string,
  table: string,
  limit: number,
): Promise<ConsultResult> {
  if (!keys.supabaseUrl || !keys.supabaseServiceKey) {
    return { ok: false, error: "supabase_not_configured", status: 503 }
  }
  const base = keys.supabaseUrl.replace(/\/+$/, "")
  const headers = {
    apikey: keys.supabaseServiceKey,
    Authorization: `Bearer ${keys.supabaseServiceKey}`,
  }
  try {
    if (action === "query") {
      if (!/^[a-zA-Z0-9_]+$/.test(table)) return { ok: false, error: "invalid_table", status: 400 }
      const n = Math.min(Math.max(limit || 5, 1), 20)
      const res = await fetch(`${base}/rest/v1/${table}?limit=${n}`, {
        headers,
        signal: timeout(10000),
      })
      if (!res.ok) return { ok: false, error: `supabase_http_${res.status}`, status: 502 }
      const rows = (await res.json()) as unknown
      return { ok: true, source: "supabase", data: { table, rows } }
    }
    const res = await fetch(`${base}/rest/v1/`, { headers, signal: timeout(10000) })
    if (!res.ok) return { ok: false, error: `supabase_http_${res.status}`, status: 502 }
    const spec = (await res.json()) as { definitions?: Record<string, unknown>; paths?: Record<string, unknown> }
    const tables = Object.keys(spec.definitions || spec.paths || {})
      .filter((t) => !t.startsWith("/"))
      .slice(0, 80)
    return { ok: true, source: "supabase", data: { tables } }
  } catch {
    return { ok: false, error: "supabase_unreachable", status: 502 }
  }
}

/** Contexto de consulta para /api/ai-chat (§77): si el switch del
 *  servidor está ENCENDIDO y el último mensaje de Miguel pide un dato
 *  consultable (despliegues de Vercel, tablas de Supabase, o nombra
 *  una ruta de archivo del repo), corre la consulta de solo lectura
 *  y devuelve el bloque de contexto. En cualquier otro caso — switch
 *  apagado, sin clave, sin disparador, fallo — devuelve "" y el chat
 *  sigue normal: la consulta nunca rompe la conversación. */
export async function buildServiceContext(lastUserText: string, agentId: string, threadId: string): Promise<string> {
  try {
    const cfg = await readServiceConfig()
    const auditIntent = isAgentAuditIntent(lastUserText)
    if (!threadId || !/^[0-9a-f-]{36}$/i.test(threadId)) return ""
    if (!cfg.accessEnabled) {
      // §240: auditoría pedida y master OFF = causa exacta en el hilo,
      // nunca plantilla vacía ni pedir rutas a Miguel.
      return auditIntent
        ? "\n\nAUDIT ACCESS DENIED — exact cause: the master service-access switch is OFF, so the server cannot read the agent registry. Report THIS cause in the thread; do not ask Miguel for any file path and do not return an empty template as a report."
        : ""
    }
    const supabase = await crmSupabaseServer()
    if (!supabase) return ""
    const { data: authData, error: authError } = await supabase.auth.getClaims()
    const userId = (authData?.claims as { sub?: string } | undefined)?.sub
    if (authError || !userId) return ""
    const { data: ownedThread } = await supabase.from("agent_threads")
      .select("id,participant_ids,topic_memory").eq("id", threadId).eq("user_id", userId).maybeSingle()
    const tm = (ownedThread?.topic_memory || {}) as Record<string, unknown>
    const isChannel = tm.channelAgentId === agentId
    const isActive = Array.isArray(tm.activeAgentIds) && tm.activeAgentIds.includes(agentId)
    if (!ownedThread || !((ownedThread.participant_ids || []).includes(agentId) || isChannel || isActive)) return ""
    // §233: FULL vive en el tema padre; el chat directo hereda ese grant.
    const parentId = typeof tm.parentThreadId === "string" && /^[0-9a-f-]{36}$/i.test(tm.parentThreadId) ? tm.parentThreadId : null
    const grantThreadId = parentId || threadId
    // §148: el grant se aplica por agente con la lógica pura de
    // agent-grants — sin fila habilitada para ESTE agente y ESA
    // herramienta no hay contexto de servicio; el grant de otro
    // agente nunca presta acceso.
    // §245: FULL por agente — decisión más reciente entre hilos.
    const { data: grants } = await supabase.from("agent_tool_permissions")
      .select("agent_id,tool_key,access_level,enabled,approval_required,updated_at")
      .eq("user_id", userId)
      .eq("agent_id", agentId)
      .order("updated_at", { ascending: false })
      .limit(200)
    const allGrants = [...(grants || []), ...(await readFullSwitchRows()).filter((r) => r.agent_id === agentId)]
    const allowed = allowedToolsFor(allGrants, agentId)
    const canWrite = grantAllowsWrite(allGrants, agentId, "github.write")
    // §162: el switch FULL es acceso completo — quien puede
    // modificar tambien puede leer (GitHub/Vercel/Supabase), para
    // que nunca escriba a ciegas. Apagado sigue siendo nada.
    if (canWrite) {
      allowed.add("github.read")
      allowed.add("vercel.deployments.read")
      allowed.add("supabase.schema.read")
    }
    const text = lastUserText || ""
    const blocks: string[] = []
    if (allowed.has("vercel.deployments.read") && /vercel|despliegue|deployment|producci[oó]n/i.test(text)) {
      const r = await consultVercel(cfg.keys)
      if (r.ok) blocks.push(`Vercel deployments (live read): ${JSON.stringify(r.data)}`)
    }
    if (allowed.has("supabase.schema.read") && /supabase|base de datos|tablas?/i.test(text)) {
      const r = await consultSupabase(cfg.keys, "tables", "", 0)
      if (r.ok) blocks.push(`Supabase tables (live read): ${JSON.stringify(r.data)}`)
    }
    // §240: auditoría/inventario con FULL abierto — el servidor
    // encuentra y lee el registro él mismo; el agente recibe IDs
    // reales con evidencia y nunca pide la ruta a Miguel.
    if (auditIntent && !allowed.has("github.read")) {
      blocks.push("AUDIT ACCESS DENIED — exact cause: this agent's FULL/github.read grant is OFF in this thread, so the server cannot read the agent registry for it. Report THIS cause; do not ask Miguel for any file path and do not return an empty template as a report.")
    }
    if (auditIntent && allowed.has("github.read")) {
      const reads = await Promise.all(AGENT_REGISTRY_PATHS.map((p) => consultGithub(cfg.keys, "read_file", p)))
      const byPath = new Map(AGENT_REGISTRY_PATHS.map((p, i) => [p, reads[i]]))
      const reg = byPath.get("components/copiloto/agent-workspace.tsx")
      const grantsRead = byPath.get("lib/crm/agent-grants.ts")
      const rows = reg?.ok ? extractAgentInventory(String((reg.data as { content?: string }).content || ""), "components/copiloto/agent-workspace.tsx") : []
      if (rows.length) {
        const grantIds = grantsRead?.ok ? extractGrantAgentIds(String((grantsRead.data as { content?: string }).content || "")) : []
        blocks.push(agentInventoryContext(rows, grantIds) + " (live read)")
      } else {
        const causes = AGENT_REGISTRY_PATHS.map((p) => { const r = byPath.get(p); return r && !r.ok ? `${p}: ${r.error}` : `${p}: no AGENTS rows in the read` }).join("; ")
        blocks.push(`AUDIT REGISTRY READ FAILED — exact causes: ${causes}. Report these causes in the thread; do not ask Miguel for any file path and do not return an empty template as a report.`)
      }
    }
    const pathMatch = text.match(/\b((?:app|components|lib|docs)\/[\w./-]+\.(?:ts|tsx|md|json))\b/)
    if (allowed.has("github.read") && pathMatch) {
      const r = await consultGithub(cfg.keys, "read_file", pathMatch[1])
      if (r.ok) blocks.push(`GitHub file ${pathMatch[1]} (live read): ${JSON.stringify(r.data)}`)
    }
    // §245 FULL REAL: switch abierto = herramientas reales del
    // servidor en este mismo turno. Sin FULL y con instrucción de
    // trabajo, la causa exacta entra al hilo (nunca dummy mudo).
    if (fullAccessOn(allGrants, agentId)) {
      blocks.push(FULL_TOOLS_PROMPT)
    } else if (isWorkInstruction(text)) {
      blocks.push(
        "FULL ACCESS IS OFF for you in this topic: you may opine (ACTIVATE) but the server will deny every repo/service tool. " +
        "Tell Miguel exactly that — PERMISSIONS FULL must be opened for you in this topic — and do not pretend you read code you did not read.",
      )
    }
    if (!blocks.length) return ""
    const readBlocks = blocks.filter((b) => b.includes("(live read)"))
    if (readBlocks.length) void recordAgentAudit(readBlocks.map((b) => ({ at: new Date().toISOString(), agent: agentId, kind: "read" as const, text: b.split(":")[0].slice(0, 300) })))
    return (
      "\n\nLive read-only service context (Miguel turned service-key access ON; " +
      "this data was just consulted server-side — use it to answer, and say plainly that it is a live read):\n" +
      blocks.join("\n")
    )
  } catch {
    return ""
  }
}

/** §150: sube UN archivo al repo con la llave de servicio de
 *  Miguel (Settings §77). Lee el SHA actual y hace PUT a main;
 *  Vercel despliega solo. Nunca devuelve la llave. */
export async function writeGithubFile(
  keys: ServiceKeys,
  path: string,
  content: string,
  message: string,
): Promise<{ ok: true; commit: string; pullRequestNumber: number; pullRequestUrl: string } | { ok: false; error: string }> {
  if (!keys.githubToken) return { ok: false, error: "GitHub key is not in Settings → SERVICE KEYS" }
  const headers = {
    Authorization: `Bearer ${keys.githubToken}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  }
  try {
    // Every agent edit is isolated from main. Vercel production cannot
    // deploy this change until Miguel reviews and merges its Pull Request.
    const baseRef = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/git/ref/heads/main`, {
      headers, signal: timeout(10000),
    })
    if (!baseRef.ok) return { ok: false, error: `GitHub main ref read failed (HTTP ${baseRef.status})` }
    const baseData = (await baseRef.json()) as { object?: { sha?: string } }
    const baseSha = baseData.object?.sha
    if (!baseSha) return { ok: false, error: "GitHub main ref returned no commit SHA" }

    const slug = path.split("/").pop()?.replace(/[^a-zA-Z0-9-]/g, "-").slice(0, 32) || "file"
    const branch = `agents/review-${Date.now()}-${slug}`
    const createRef = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/git/refs`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: baseSha }),
      signal: timeout(15000),
    })
    if (!createRef.ok) return { ok: false, error: `GitHub review branch creation failed (HTTP ${createRef.status})` }

    let fileSha: string | undefined
    const current = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/contents/${path}?ref=${encodeURIComponent(branch)}`, {
      headers, signal: timeout(10000),
    })
    if (current.ok) {
      const data = (await current.json()) as Record<string, unknown>
      if (typeof data.sha === "string") fileSha = data.sha
    } else if (current.status !== 404) {
      return { ok: false, error: `GitHub review-branch file read failed (HTTP ${current.status})` }
    }

    const write = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/contents/${path}`, {
      method: "PUT",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        message,
        content: Buffer.from(content, "utf8").toString("base64"),
        branch,
        ...(fileSha ? { sha: fileSha } : {}),
      }),
      signal: timeout(20000),
    })
    if (!write.ok) return { ok: false, error: `GitHub review-branch upload failed (HTTP ${write.status})` }
    const writeData = (await write.json()) as { commit?: { sha?: string } }
    const commit = String(writeData.commit?.sha || "").slice(0, 8)

    const pr = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/pulls`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: message.slice(0, 240) || "Copiloto agent change",
        head: branch,
        base: "main",
        body: "Prepared by an individually authorized Copiloto agent. This change is isolated in a review branch. It has NOT been merged or deployed. Miguel must review and approve before production.",
      }),
      signal: timeout(15000),
    })
    if (!pr.ok) return { ok: false, error: `Change committed to review branch ${branch}, but Pull Request creation failed (HTTP ${pr.status}); main was not changed` }
    const prData = (await pr.json()) as { number?: number; html_url?: string }
    if (!prData.number || !prData.html_url) return { ok: false, error: `Review branch ${branch} created, but GitHub returned no Pull Request reference; main was not changed` }
    return { ok: true, commit, pullRequestNumber: prData.number, pullRequestUrl: prData.html_url }
  } catch {
    return { ok: false, error: "GitHub unreachable; main was not changed" }
  }
}

/** §150: ejecuta los bloques de acción de la respuesta de UN
 *  agente, solo si TODO está encendido: switch maestro de
 *  servicio, el agente es participante del hilo y su grant de
 *  escritura está habilitado. Las ediciones van a rama + PR, nunca
 *  a main; devuelve el resultado verificable sin JSON. */
export type AgentActionApprovalContext = {
  userId: string
  turnNonce: string
  targets: string[]
}

/** Execute only when an owner-authored command from this exact chat turn
 *  authorized this exact path. The SQL RPC atomically consumes the grant
 *  and rechecks owner, thread, participant, individual switch and master
 *  service switch immediately before the GitHub write. */
export async function executeAgentActions(
  reply: string,
  agentId: string,
  threadId: string,
  approval: AgentActionApprovalContext | null,
): Promise<string> {
  const { text, actions, rejected, rejectedReasons } = extractAgentActions(reply)
  if (!actions.length && !rejected) return reply
  const lines: string[] = []
  if (actions.length) {
    const cfg = await readServiceConfig()
    if (!cfg.accessEnabled) {
      lines.push("⚠️ Change NOT uploaded: the master service-access switch is OFF.")
      void recordAgentAudit(actions.map((a) => ({ at: new Date().toISOString(), agent: agentId, kind: "denied" as const, text: "Change denied (master switch OFF): " + a.path })))
    } else if (!approval) {
      for (const action of actions) {
        lines.push(`⚠️ NOT submitted: ${action.path}. To authorize only this agent and this exact file for this chat turn, add this exact line to your message: AUTHORIZE AGENT ${agentId} FOR github_write_file IN ${action.path}`)
        void recordAgentAudit([{ at: new Date().toISOString(), agent: agentId, kind: "denied", text: "Change denied (no exact owner authorization this turn): " + action.path }])
      }
    } else {
      const admin = await crmSupabaseAdminReady()
      if (!admin) {
        lines.push("⚠️ Change NOT uploaded: server authorization service is unavailable; the action was denied.")
      } else {
        for (const action of actions) {
          if (!approval.targets.includes(action.path)) {
            lines.push(`⚠️ NOT submitted: ${action.path} — no matching owner authorization for this exact file in this chat turn.`)
            continue
          }
          const { data: consumed, error } = await admin.rpc("consume_agent_action_authorization", {
            p_user_id: approval.userId,
            p_thread_id: threadId,
            p_agent_id: agentId,
            p_action_key: "github.write_file",
            p_target: action.path,
            p_turn_nonce: approval.turnNonce,
          })
          if (error || consumed !== true) {
            lines.push(`⚠️ NOT submitted: ${action.path} — authorization expired, was already used/revoked, or an access switch/grant is OFF.`)
            continue
          }
          const result = await writeGithubFile(cfg.keys, action.path, action.content, action.message)
          lines.push(result.ok
            ? `✅ Review PR #${result.pullRequestNumber} opened for ${action.path} (commit ${result.commit}): ${result.pullRequestUrl}. Not merged; not deployed.`
            : `⚠️ NOT submitted: ${action.path} — ${result.error}.`)
          void recordAgentAudit([{ at: new Date().toISOString(), agent: agentId, kind: result.ok ? "upload" : "failed", text: result.ok ? `Review PR #${result.pullRequestNumber} opened: ${action.path} (commit ${result.commit})` : `Change failed: ${action.path} — ${result.error}` }])
        }
      }
    }
  }
  for (const reason of rejectedReasons) lines.push(`⚠️ Change block NOT uploaded — causa: ${reason}.`)
  return [text, ...lines].filter(Boolean).join("\n\n")
}
