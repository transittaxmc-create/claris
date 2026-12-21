import "server-only"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { fullAccessOn, type GrantRow } from "@/lib/crm/agent-grants"
import { validWritePath } from "@/lib/crm/agent-actions"
import { auditRangeEvidence, CRM_CHAT_AUDIT_BATCH, extractFileInventory, isAuditReadablePath, redactAuditSecrets, sliceRepoReadRange, type AuditTarget, type FullToolCall } from "@/lib/crm/agent-full-tools"
import { consultGithub, consultSupabase, consultVercel, readFullSwitchRows, readServiceConfig, recordAgentAudit, type ServiceKeys } from "@/lib/crm/service-keys"
import { AGENT_REGISTRY_PATHS, agentInventoryContext, extractAgentInventory, extractGrantAgentIds } from "@/lib/crm/agent-registry-inventory"

/**
 * §245 FULL REAL — ejecutor server-side de herramientas de agente.
 * Cada llamada reverifica: sesión del dueño, hilo propio, agente
 * ACTIVATE/participante, FULL abierto de ESE agente y master switch.
 * Revocar FULL o el master corta la siguiente herramienta al momento.
 * Las llaves maestras viven solo aquí; al modelo vuelven resultados.
 */

const REPO = "transittaxmc-create/claris"
const VERCEL_PROJECT = "prj_EaOp8GqqgF0i4BBEp3CJSY8phcKW"
const timeout = (ms: number) => AbortSignal.timeout(ms)

export type FullGate =
  | { ok: true; keys: ServiceKeys; userId: string; grantThreadId: string }
  | { ok: false; reason: string }

export async function verifyFullGate(agentId: string, threadId: string): Promise<FullGate> {
  const cfg = await readServiceConfig()
  if (!cfg.accessEnabled) {
    return { ok: false, reason: "master service-access switch is OFF (Sala → Access → Service keys). FULL alone cannot use master keys until Miguel turns the master ON." }
  }
  const supabase = await crmSupabaseServer()
  if (!supabase) return { ok: false, reason: "CRM server auth is not configured." }
  const { data: authData, error: authError } = await supabase.auth.getClaims()
  const userId = (authData?.claims as { sub?: string } | undefined)?.sub
  if (authError || !userId) return { ok: false, reason: "owner session required." }
  const { data: thread } = await supabase.from("agent_threads")
    .select("id,participant_ids,topic_memory").eq("id", threadId).eq("user_id", userId).maybeSingle()
  if (!thread) return { ok: false, reason: "topic thread not found for this owner." }
  const tm = (thread.topic_memory || {}) as Record<string, unknown>
  // §294: ACTIVE manda sobre FULL. Si el tema guarda roster
  // ACTIVATE, solo ese roster accede; participant_ids histórico no
  // resucita a un INACTIVE. Chat directo: channelAgentId activo.
  const active = Array.isArray(tm.activeAgentIds)
    ? tm.activeAgentIds.includes(agentId) || tm.channelAgentId === agentId
    : (Array.isArray(thread.participant_ids) && thread.participant_ids.includes(agentId)) || tm.channelAgentId === agentId
  if (!active) return { ok: false, reason: `agent ${agentId} is not ACTIVATE/participant in this topic.` }
  const parentId = typeof tm.parentThreadId === "string" && /^[0-9a-f-]{36}$/i.test(tm.parentThreadId) ? tm.parentThreadId : null
  const grantThreadId = parentId || threadId
  // §245: FULL por agente — decisión más reciente entre hilos.
  // §252: mismo límite que la pantalla (2000). Con 200, un agente
  // con filas viejas en muchos hilos quedaba fuera de la lectura y
  // el servidor veía FULL OFF mientras Miguel veía el switch ON.
  const { data: grants } = await supabase.from("agent_tool_permissions")
    .select("agent_id,tool_key,access_level,enabled,approval_required,updated_at")
    .eq("user_id", userId).eq("agent_id", agentId)
    .order("updated_at", { ascending: false }).limit(2000)
  const allGrants = [...((grants || []) as GrantRow[]), ...(await readFullSwitchRows()).filter((r) => r.agent_id === agentId)]
  if (!fullAccessOn(allGrants, agentId)) {
    return { ok: false, reason: `PERMISSIONS FULL is OFF for ${agentId} in this topic. ACTIVATE alone is opinion only.` }
  }
  return { ok: true, keys: cfg.keys, userId, grantThreadId }
}

function ghHeaders(keys: ServiceKeys) {
  return {
    Authorization: `Bearer ${keys.githubToken}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  }
}

async function gh(keys: ServiceKeys, path: string, init?: RequestInit) {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: { ...ghHeaders(keys), ...(init?.body ? { "Content-Type": "application/json" } : {}) },
    signal: timeout(20000),
  })
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  return { status: res.status, ok: res.ok, data }
}

const clip = (v: unknown, n = 9000) => JSON.stringify(v).slice(0, n)

/**
 * §257 precarga del servidor: resuelto el tema a su archivo, el
 * servidor lo lee COMPLETO por rangos antes de que el agente
 * redacte y firma la evidencia de tramos + inventario extraído.
 * El agente no elige otro archivo ni afirma lectura no ocurrida.
 */
export async function preloadAuditTarget(
  target: AuditTarget,
  agentId: string,
  threadId: string,
): Promise<{ ok: true; evidence: string; totalLines: number } | { ok: false; reason: string }> {
  const gate = await verifyFullGate(agentId, threadId)
  if (!gate.ok) return { ok: false, reason: gate.reason }
  if (!gate.keys.githubToken) return { ok: false, reason: "GitHub master key missing in Settings → SERVICE KEYS." }
  if (!isAuditReadablePath(target.path)) return { ok: false, reason: `DENIED repo_read ${target.path}: outside audit allowlist (secrets/env never read).` }
  const r = await consultGithub(gate.keys, "read_file", target.path)
  if (!r.ok) return { ok: false, reason: `FAILED repo_read ${target.path}: ${r.error}` }
  const content = redactAuditSecrets(String((r.data as { content?: string }).content || ""))
  if (!content) return { ok: false, reason: `FAILED repo_read ${target.path}: empty content` }
  const totalLines = content.split("\n").length
  void recordAgentAudit([{ at: new Date().toISOString(), agent: agentId, kind: "read", text: `FULL audit preload ${target.path} ${totalLines} lines` }])
  return {
    ok: true,
    totalLines,
    evidence: `${auditRangeEvidence(content, target.path)}\n${extractFileInventory(content, target.path)}`,
  }
}

/**
 * §292 lote 1 auditoría: árbol recursivo (rutas/pantallas/
 * componentes) + Chat de CRM precargado por rangos con evidencia
 * firmada. Miguel 2026-12-21 14:47 EST «All agente»: todo agente
 * configurado/activo con FULL verificado por su ID.
 */
export async function preloadCodeAuditBatch(
  agentId: string,
  threadId: string,
): Promise<{ ok: true; evidence: string } | { ok: false; reason: string }> {
  const gate = await verifyFullGate(agentId, threadId)
  if (!gate.ok) return { ok: false, reason: gate.reason }
  if (!gate.keys.githubToken) return { ok: false, reason: "GitHub master key missing in Settings → SERVICE KEYS." }
  const tree = await executeFullTool({ tool: "repo_tree", args: { offset: 0, limit: 400 } }, agentId, threadId, { workAuthorized: true, publishAuthorized: false })
  const parts: string[] = [tree]
  for (const path of CRM_CHAT_AUDIT_BATCH) {
    const pre = await preloadAuditTarget({ path, label: path }, agentId, threadId)
    parts.push(pre.ok ? pre.evidence : `FAILED preload ${path}: ${pre.reason}`)
  }
  void recordAgentAudit([{ at: new Date().toISOString(), agent: agentId, kind: "read", text: "FULL §292 code audit batch 1 CRM Chat preloaded" }])
  return { ok: true, evidence: parts.join("\n") }
}

export async function executeFullTool(
  call: FullToolCall,
  agentId: string,
  threadId: string,
  opts: { workAuthorized: boolean; publishAuthorized: boolean },
): Promise<string> {
  const gate = await verifyFullGate(agentId, threadId)
  const audit = (kind: "read" | "upload" | "denied" | "failed", text: string) =>
    void recordAgentAudit([{ at: new Date().toISOString(), agent: agentId, kind, text: text.slice(0, 300) }])
  if (!gate.ok) {
    audit("denied", `FULL tool ${call.tool} denied: ${gate.reason}`)
    return `DENIED ${call.tool}: ${gate.reason}`
  }
  const keys = gate.keys
  const args = call.args
  const needWork = ["repo_write", "repo_write_main", "supabase_write"].includes(call.tool)
  const needPublish = ["pr_merge", "vercel_deploy", "repo_write_main"].includes(call.tool)
  if (needWork && !opts.workAuthorized) {
    audit("denied", `FULL tool ${call.tool} denied: no work instruction this turn`)
    return `DENIED ${call.tool}: Miguel gave no work instruction in this turn. FULL is access, not permission to act unasked.`
  }
  if (needPublish && !opts.publishAuthorized) {
    audit("denied", `FULL tool ${call.tool} denied: no publish authorization this turn`)
    return `DENIED ${call.tool}: Miguel did not authorize publishing this work in this turn. Prepare the PR/preview and ask for his publish word.`
  }
  try {
    switch (call.tool) {
      case "registry": {
        if (!keys.githubToken) return "DENIED registry: GitHub master key missing in Settings → SERVICE KEYS."
        const reads = await Promise.all(AGENT_REGISTRY_PATHS.map((p) => consultGithub(keys, "read_file", p)))
        const reg = reads[AGENT_REGISTRY_PATHS.indexOf("components/copiloto/agent-workspace.tsx")]
        const grantsRead = reads[AGENT_REGISTRY_PATHS.indexOf("lib/crm/agent-grants.ts")]
        const rows = reg?.ok ? extractAgentInventory(String((reg.data as { content?: string }).content || ""), "components/copiloto/agent-workspace.tsx") : []
        if (!rows.length) return `FAILED registry: ${reads.map((r, i) => `${AGENT_REGISTRY_PATHS[i]}: ${r.ok ? "no rows" : r.error}`).join("; ")}`
        const grantIds = grantsRead?.ok ? extractGrantAgentIds(String((grantsRead.data as { content?: string }).content || "")) : []
        audit("read", "FULL registry read")
        return `OK registry (live read, agent ${agentId}):\n${agentInventoryContext(rows, grantIds)}`
      }
      case "repo_search": {
        if (!keys.githubToken) return "DENIED repo_search: GitHub master key missing in Settings → SERVICE KEYS."
        const q = String(args.query || "").slice(0, 200)
        if (!q) return "FAILED repo_search: empty query."
        const r = await gh(keys, `/search/code?q=${encodeURIComponent(q)}+repo:${REPO}&per_page=20`)
        if (!r.ok) return `FAILED repo_search: GitHub HTTP ${r.status} ${clip(r.data, 400)}`
        const items = ((r.data.items as Array<Record<string, unknown>>) || []).map((i) => String(i.path || "")).filter((x) => isAuditReadablePath(x))
        audit("read", `FULL repo_search: ${q}`)
        return `OK repo_search "${q}" (${r.data.total_count} hits): ${clip(items)}`
      }
      case "repo_tree": {
        if (!keys.githubToken) return "DENIED repo_tree: GitHub master key missing in Settings → SERVICE KEYS."
        // §292: árbol RECURSIVO real (rutas/pantallas/componentes)
        // por lotes con nextOffset; antes solo un nivel/60 ítems.
        const prefix = String(args.path || "").replace(/^\/+/, "").replace(/\/$/, "")
        if (prefix && (prefix.includes("..") || prefix.includes("\\"))) return "DENIED repo_tree: invalid path."
        const ref = await gh(keys, `/repos/${REPO}/git/ref/heads/main`)
        const sha = (ref.data.object as { sha?: string } | undefined)?.sha
        if (!ref.ok || !sha) return `FAILED repo_tree: main ref HTTP ${ref.status}`
        const commit = await gh(keys, `/repos/${REPO}/git/commits/${sha}`)
        const treeSha = (commit.data.tree as { sha?: string } | undefined)?.sha
        if (!treeSha) return "FAILED repo_tree: base tree missing."
        const treeRes = await gh(keys, `/repos/${REPO}/git/trees/${treeSha}?recursive=1`)
        if (!treeRes.ok) return `FAILED repo_tree: GitHub HTTP ${treeRes.status}`
        const all = ((treeRes.data.tree as Array<Record<string, unknown>>) || [])
          .filter((i) => i.type === "blob")
          .map((i) => String(i.path || ""))
          .filter((x) => isAuditReadablePath(x) && (!prefix || x.startsWith(prefix + "/")))
          .sort()
        const offset = Math.max(0, Math.floor(Number(args.offset) || 0))
        const limit = Math.min(600, Math.max(50, Math.floor(Number(args.limit) || 400)))
        const batch = all.slice(offset, offset + limit)
        const nextOffset = offset + limit < all.length ? offset + limit : null
        audit("read", `FULL repo_tree recursive ${prefix || "/"} ${offset}-${offset + batch.length}/${all.length}`)
        return `OK repo_tree recursive ${prefix || "/"} · files ${offset + (batch.length ? 1 : 0)}–${offset + batch.length} of ${all.length} · nextOffset=${nextOffset === null ? "null (COMPLETE)" : nextOffset} · main ${sha.slice(0, 8)}:\n${batch.join("\n")}`
      }
      case "repo_read": {
        if (!keys.githubToken) return "DENIED repo_read: GitHub master key missing in Settings → SERVICE KEYS."
        const paths = (Array.isArray(args.paths) ? args.paths : [args.path]).map(String).slice(0, 6)
        const out: string[] = []
        for (const p of paths) {
          if (!isAuditReadablePath(p)) { out.push(`--- ${p}: DENIED outside audit allowlist (secrets/env/binaries never read) ---`); continue }
          const r = await consultGithub(keys, "read_file", p)
          if (!r.ok) { out.push(`--- ${p}: FAILED ${r.error} ---`); continue }
          // §256: lectura por rangos con evidencia de tramo. Un
          // archivo grande ya no llega «truncado» en silencio: cada
          // lectura dice líneas X–Y de Z y el siguiente tramo exacto.
          const range = sliceRepoReadRange(redactAuditSecrets(String((r.data as { content?: string }).content || "")), args)
          const next = range.nextStartLine
            ? `nextStartLine=${range.nextStartLine} (sigue leyendo repo_read {paths:["${p}"], startLine:${range.nextStartLine}} hasta completar)`
            : "COMPLETO (nextStartLine=null)"
          out.push(`--- ${p} · lines ${range.startLine}–${range.endLine} of ${range.totalLines} · ${next} ---\n${range.text}`)
        }
        audit("read", `FULL repo_read: ${paths.join(", ")}`)
        return `OK repo_read (live):\n${out.join("\n")}`
      }
      case "repo_write":
      case "repo_write_main": {
        if (!keys.githubToken) return "DENIED repo_write: GitHub master key missing in Settings → SERVICE KEYS."
        const files = (Array.isArray(args.files) ? args.files : []) as Array<Record<string, unknown>>
        const valid = files.filter((f) => typeof f.path === "string" && validWritePath(f.path) && typeof f.content === "string" && f.content.length > 0 && f.content.length <= 200000).slice(0, 12)
        if (!valid.length) return "FAILED repo_write: no valid files (paths app/ components/ lib/ docs/ tests/ public/ supabase/, complete content)."
        const message = String(args.message || `Sala FULL change by ${agentId}`).slice(0, 200)
        const toMain = call.tool === "repo_write_main"
        const branch = toMain
          ? "main"
          : typeof args.branch === "string" && /^[a-z0-9][a-z0-9/_-]{2,80}$/i.test(args.branch)
            ? args.branch
            : `agents/full-${agentId}-${Date.now()}`
        if (!toMain && branch === "main") return "FAILED repo_write: direct main is repo_write_main and needs Miguel's publish word (subir a main/publica/deploy) this turn. Use a review branch + PR, or repo_write_main when authorized." 
        const mainRef = await gh(keys, `/repos/${REPO}/git/ref/heads/main`)
        const mainSha = (mainRef.data.object as { sha?: string } | undefined)?.sha
        if (!mainRef.ok || !mainSha) return `FAILED repo_write: main ref HTTP ${mainRef.status}`
        const existing = await gh(keys, `/repos/${REPO}/git/ref/heads/${branch}`)
        let baseSha = mainSha
        if (existing.ok) baseSha = (existing.data.object as { sha?: string })?.sha || mainSha
        else {
          const created = await gh(keys, `/repos/${REPO}/git/refs`, { method: "POST", body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: mainSha }) })
          if (!created.ok) return `FAILED repo_write: branch create HTTP ${created.status} ${clip(created.data, 300)}`
        }
        const baseCommit = await gh(keys, `/repos/${REPO}/git/commits/${baseSha}`)
        const baseTree = (baseCommit.data.tree as { sha?: string } | undefined)?.sha
        if (!baseTree) return "FAILED repo_write: base tree missing."
        const tree = await gh(keys, `/repos/${REPO}/git/trees`, {
          method: "POST",
          body: JSON.stringify({ base_tree: baseTree, tree: valid.map((f) => ({ path: f.path, mode: "100644", type: "blob", content: f.content })) }),
        })
        if (!tree.ok) return `FAILED repo_write: tree HTTP ${tree.status} ${clip(tree.data, 300)}`
        const commit = await gh(keys, `/repos/${REPO}/git/commits`, {
          method: "POST",
          body: JSON.stringify({ message: `${message}\n\nAgent: ${agentId} (Copiloto Sala FULL, server-executed)`, tree: tree.data.sha, parents: [baseSha] }),
        })
        if (!commit.ok) return `FAILED repo_write: commit HTTP ${commit.status} ${clip(commit.data, 300)}`
        const upd = await gh(keys, `/repos/${REPO}/git/refs/heads/${branch}`, { method: "PATCH", body: JSON.stringify({ sha: commit.data.sha }) })
        if (!upd.ok) return `FAILED repo_write: ref update HTTP ${upd.status}`
        if (toMain) {
          audit("upload", `FULL repo_write_main ${valid.length} files commit ${String(commit.data.sha).slice(0, 8)}`)
          return `OK repo_write_main: ${valid.length} file(s) [${valid.map((f) => f.path).join(", ")}] committed ${String(commit.data.sha).slice(0, 8)} DIRECTLY to main by ${agentId}. Vercel production deploy triggers from main; verify with vercel_deployments + vercel_logs (compile/build evidence).`
        }
        let prNumber: unknown = null
        let prUrl: unknown = null
        const open = await gh(keys, `/repos/${REPO}/pulls?head=${encodeURIComponent(REPO.split("/")[0] + ":" + branch)}&state=open`)
        const openList = Array.isArray(open.data) ? (open.data as Array<Record<string, unknown>>) : []
        if (openList.length) { prNumber = openList[0].number; prUrl = openList[0].html_url }
        else {
          const pr = await gh(keys, `/repos/${REPO}/pulls`, {
            method: "POST",
            body: JSON.stringify({ title: message.slice(0, 240), head: branch, base: "main", body: `Prepared by agent ${agentId} with FULL open in Copiloto Sala, server-executed under Miguel's instruction. CI/preview on this PR is the compile+test evidence. Merge/deploy only with Miguel's publish authorization.` }),
          })
          if (pr.ok) { prNumber = pr.data.number; prUrl = pr.data.html_url }
        }
        audit("upload", `FULL repo_write ${valid.length} files branch ${branch} PR #${prNumber}`)
        return `OK repo_write: ${valid.length} file(s) [${valid.map((f) => f.path).join(", ")}] committed ${String(commit.data.sha).slice(0, 8)} on branch ${branch}, PR #${prNumber} ${prUrl}. Next: ci_status {pr:${prNumber}} for compile/test evidence. Not merged, not deployed.`
      }
      case "ci_status":
      case "compile_status": {
        if (!keys.githubToken) return "DENIED ci_status: GitHub master key missing in Settings → SERVICE KEYS."
        const pr = Number(args.pr)
        if (!pr) return "FAILED ci_status: pr number required."
        const prRes = await gh(keys, `/repos/${REPO}/pulls/${pr}`)
        if (!prRes.ok) return `FAILED ci_status: PR HTTP ${prRes.status}`
        const sha = (prRes.data.head as { sha?: string } | undefined)?.sha || ""
        const checks = await gh(keys, `/repos/${REPO}/commits/${sha}/check-runs?per_page=30`)
        const runs = ((checks.data.check_runs as Array<Record<string, unknown>>) || []).map((c) => ({
          name: c.name, status: c.status, conclusion: c.conclusion,
          summary: String(((c.output as Record<string, unknown>)?.summary) || "").slice(0, 500),
        }))
        audit("read", `FULL ci_status PR #${pr}`)
        return `OK ${call.tool} PR #${pr} head ${sha.slice(0, 8)} mergeable=${prRes.data.mergeable} state=${prRes.data.state}: ${clip(runs, 6000)}`
      }
      case "pr_merge": {
        if (!keys.githubToken) return "DENIED pr_merge: GitHub master key missing in Settings → SERVICE KEYS."
        const pr = Number(args.pr)
        if (!pr) return "FAILED pr_merge: pr number required."
        const r = await gh(keys, `/repos/${REPO}/pulls/${pr}/merge`, { method: "PUT", body: JSON.stringify({ merge_method: "squash" }) })
        audit(r.ok ? "upload" : "failed", `FULL pr_merge #${pr} HTTP ${r.status}`)
        return r.ok
          ? `OK pr_merge: PR #${pr} merged, commit ${String(r.data.sha || "").slice(0, 8)}. Vercel production deploy triggers from main; verify with vercel_deployments.`
          : `FAILED pr_merge: GitHub HTTP ${r.status} ${clip(r.data, 500)}`
      }
      case "vercel_deployments": {
        const r = await consultVercel(keys)
        audit("read", "FULL vercel_deployments")
        return r.ok ? `OK vercel_deployments (live): ${clip(r.data, 6000)}` : `FAILED vercel_deployments: ${r.error} (Vercel master key in Settings → SERVICE KEYS)`
      }
      case "vercel_logs": {
        if (!keys.vercelToken) return "DENIED vercel_logs: Vercel master key missing in Settings → SERVICE KEYS."
        const id = String(args.deploymentId || "")
        if (!id) return "FAILED vercel_logs: deploymentId required."
        const res = await fetch(`https://api.vercel.com/v2/deployments/${encodeURIComponent(id)}/events?limit=60`, {
          headers: { Authorization: `Bearer ${keys.vercelToken}` }, signal: timeout(15000),
        })
        const data = (await res.json().catch(() => [])) as Array<Record<string, unknown>>
        const lines = (Array.isArray(data) ? data : []).map((e) => String((e.payload as Record<string, unknown>)?.text || e.text || "")).filter(Boolean).slice(-60)
        audit("read", `FULL vercel_logs ${id}`)
        return res.ok ? `OK vercel_logs ${id}:\n${lines.join("\n").slice(0, 8000)}` : `FAILED vercel_logs: HTTP ${res.status}`
      }
      case "vercel_deploy": {
        if (!keys.vercelToken) return "DENIED vercel_deploy: Vercel master key missing in Settings → SERVICE KEYS."
        const ref = String(args.ref || "main")
        const res = await fetch("https://api.vercel.com/v13/deployments", {
          method: "POST",
          headers: { Authorization: `Bearer ${keys.vercelToken}`, "Content-Type": "application/json" },
          body: JSON.stringify({ name: "claris", project: VERCEL_PROJECT, target: "production", gitSource: { type: "github", repo: REPO, ref } }),
          signal: timeout(20000),
        })
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
        audit(res.ok ? "upload" : "failed", `FULL vercel_deploy ${ref} HTTP ${res.status}`)
        return res.ok
          ? `OK vercel_deploy: deployment ${data.id} state ${data.readyState} url ${data.url}. Verify with vercel_deployments.`
          : `FAILED vercel_deploy: HTTP ${res.status} ${clip(data, 500)}`
      }
      case "supabase_tables": {
        const r = await consultSupabase(keys, "tables", "", 0)
        audit("read", "FULL supabase_tables")
        return r.ok ? `OK supabase_tables (live): ${clip(r.data, 6000)}` : `FAILED supabase_tables: ${r.error} (Supabase URL+service key in Settings → SERVICE KEYS)`
      }
      case "supabase_query": {
        // §292: datos de clientes/dinero fuera de la auditoría de
        // código salvo orden expresa concreta de Miguel. Esquema/
        // policies: supabase_tables + repo_read supabase/migrations.
        audit("denied", `FULL supabase_query denied (data out of audit scope) ${String(args.table || "")}`)
        return "DENIED supabase_query: client/money data is out of code-audit scope without Miguel express order. Schema/policies: supabase_tables + repo_read supabase/migrations/*.sql."
      }
      case "supabase_write": {
        if (!keys.supabaseUrl || !keys.supabaseServiceKey) return "DENIED supabase_write: Supabase URL+service key missing in Settings → SERVICE KEYS."
        const table = String(args.table || "")
        const op = String(args.op || "")
        if (!/^[a-zA-Z0-9_]+$/.test(table) || !["insert", "update", "delete"].includes(op)) return "FAILED supabase_write: valid table and op insert|update|delete required."
        const match = (args.match && typeof args.match === "object" ? args.match : {}) as Record<string, unknown>
        const qs = Object.entries(match).map(([k, v]) => `${encodeURIComponent(k)}=eq.${encodeURIComponent(String(v))}`).join("&")
        if (op !== "insert" && !qs) return "FAILED supabase_write: update/delete need match filters (no unfiltered writes)."
        const base = keys.supabaseUrl.replace(/\/+$/, "")
        const res = await fetch(`${base}/rest/v1/${table}${qs ? "?" + qs : ""}`, {
          method: op === "insert" ? "POST" : op === "update" ? "PATCH" : "DELETE",
          headers: { apikey: keys.supabaseServiceKey, Authorization: `Bearer ${keys.supabaseServiceKey}`, "Content-Type": "application/json", Prefer: "return=representation" },
          body: op === "delete" ? undefined : JSON.stringify(args.row || {}),
          signal: timeout(15000),
        })
        const data = (await res.json().catch(() => null)) as unknown
        audit(res.ok ? "upload" : "failed", `FULL supabase_write ${op} ${table} HTTP ${res.status}`)
        return res.ok ? `OK supabase_write ${op} ${table}: ${clip(data, 4000)}` : `FAILED supabase_write: HTTP ${res.status} ${clip(data, 500)}`
      }
    }
  } catch (e) {
    audit("failed", `FULL tool ${call.tool} error`)
    return `FAILED ${call.tool}: ${e instanceof Error ? e.message : "unreachable"}`
  }
  return `FAILED ${call.tool}: unhandled`
}
