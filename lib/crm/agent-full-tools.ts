/**
 * §245 FULL REAL (Miguel 2026-12-13 15:14 EST: «Quiero full permiso
 * cuando tengo el switch abierto» + agentes no dummy).
 *
 * Lógica pura: intención de trabajo/publicación en la instrucción
 * normal de Miguel y parseo/validación de bloques copiloto-tool.
 * La ejecución vive en el servidor (full-tool-executor): verifica
 * master + FULL + ACTIVATE en CADA herramienta, las llaves maestras
 * nunca llegan al modelo ni al navegador.
 */

export const FULL_TOOL_NAMES = [
  "registry",
  "repo_search",
  "repo_tree",
  "repo_read",
  "repo_write",
  "repo_write_main",
  "ci_status",
  "compile_status",
  "pr_merge",
  "vercel_deployments",
  "vercel_logs",
  "vercel_deploy",
  "supabase_tables",
  "supabase_query",
  "supabase_write",
] as const
export type FullToolName = (typeof FULL_TOOL_NAMES)[number]

export type FullToolCall = { tool: FullToolName; args: Record<string, unknown> }

const WORK_RE =
  /\b(arregla|arr[eé]glalo|corrige|corregir|fix|implementa|implementar|construye|construir|modifica|modificar|cambia|cambiar|a[ñn]ade|agrega|crea|crear|audita|auditar|revisa|revisar|investiga|busca|b[uú]scalo|buscar|localiza|local[ií]zalo|encuentra|encu[eé]ntralo|lee|l[eé]elo|leer|prueba|probar|compila|compilar|sube|subir|publica|publicar|despliega|desplegar|deploy|merge|fusiona|hazlo|hacerlo|resuelve|resolver|termina|terminar|completa|completar|actualiza|actualizar|conecta|conectar|instala|configura)\b/i
const PUBLISH_RE =
  /\b(publica|publicar|publ[ií]calo|despliega|desplegar|despli[eé]galo|deploy|merge|mergea|fusiona|fusionar|a producci[oó]n|a main|aprueba y publica|aprobado.*publica|publica.*aprobado|haz deploy)\b|\b(sube|s[uú]belo|subirlo|subir)\b[^.\n]{0,40}\b(main|producci[oó]n)\b/i
const NEGATED_PUBLISH_RE =
  /\b(no publiques|no publicar|sin publicar|no despliegues|no desplegar|no merge|preview primero|solo preview|draft)\b/i

/** Instrucción normal de trabajo de Miguel en este turno. */
export function isWorkInstruction(text: string): boolean {
  return WORK_RE.test(String(text || ""))
}

/** Autorización de publicar ESE trabajo en la instrucción normal. */
export function isPublishInstruction(text: string): boolean {
  const t = String(text || "")
  if (NEGATED_PUBLISH_RE.test(t)) return false
  return PUBLISH_RE.test(t)
}

const MAX_TOOL_BLOCKS = 4

export function extractFullToolCalls(reply: string): {
  text: string
  calls: FullToolCall[]
  rejectedReasons: string[]
} {
  const calls: FullToolCall[] = []
  const rejectedReasons: string[] = []
  const text = String(reply || "").replace(/```copiloto-tool\s*\n([\s\S]*?)```/g, (_m, body: string) => {
    try {
      const parsed = JSON.parse(body) as Record<string, unknown>
      const tool = typeof parsed.tool === "string" ? parsed.tool : ""
      if (!(FULL_TOOL_NAMES as readonly string[]).includes(tool)) {
        rejectedReasons.push(`herramienta desconocida: ${tool || "(sin tool)"}`)
      } else if (calls.length >= MAX_TOOL_BLOCKS) {
        rejectedReasons.push(`maximum ${MAX_TOOL_BLOCKS} tools per reply (${tool} was left out)`)
      } else {
        const args =
          parsed.args && typeof parsed.args === "object" && !Array.isArray(parsed.args)
            ? (parsed.args as Record<string, unknown>)
            : {}
        calls.push({ tool: tool as FullToolName, args })
      }
    } catch (e) {
      rejectedReasons.push(`Invalid JSON in copiloto-tool: ${e instanceof Error ? e.message : "does not parse"}`)
    }
    return ""
  })
  return { text: text.replace(/\n{3,}/g, "\n\n").trim(), calls, rejectedReasons }
}

/**
 * §245 guard server-side (Miguel 2026-12-13 18:02 EST): un agente
 * con «FULL CODE ACCESS ON» respondió que no tenía lectura
 * automática del repo y pidió a Miguel la ruta del Chat de CRM o
 * el error de consola. Eso NO sale como respuesta final: el
 * servidor lo detecta, fuerza herramientas en la misma petición y
 * solo entrega evidencia o la causa exacta DENIED/FAILED.
 */
const ASK_PATH_RE =
  /(dime|p[áa]same|ind[íi]came|dame|necesito|cu[áa]l es|tell me|give me|what is|what's|which|p[ée]gues|p[ée]ga|p[ée]game)\b[^.\n]{0,90}\b(ruta|path|archivo|file|componente|component)\b/i
const ASK_CONSOLE_RE =
  /(p[ée]game|p[ée]gues|p[ée]ga|p[áa]same|dime|manda|env[íi]ame|paste|send me|give me)\b[^.\n]{0,90}\b(consola|console)\b/i
// §251 (Miguel 2026-12-13 21:13 EST): «Que me pegues la ruta del
// componente o el error de consola» escapó del guard. Cualquier
// oferta de avanzar si Miguel pega ruta/consola es respuesta
// prohibida con FULL, venga como venga redactada.
const OFFER_PASTE_RE =
  /\b(ruta del componente|error de consola|console error|component path)\b/i
const NO_REPO_ACCESS_RE =
  /(no tengo|no cuento con|sin|i (don'?t|do not) have|no)\b[^.\n]{0,60}\b(lectura autom[áa]tica|acceso|lectura|automatic (repo )?read|access)\b[^.\n]{0,60}\b(repo|repositorio|c[óo]digo|archivos|code|files)\b/i
const NO_FILE_ARRIVED_RE =
  /(no me lleg[óo] ning[úu]n archivo|ning[úu]n archivo en el contexto|no file(s)? (was|were) (provided|included|in (the )?context)|no automatic repo read)/i

/** Respuesta final prohibida con FULL: pide ruta/archivo/consola o
 *  dice no tener acceso/lectura del repo. La causa exacta DENIED/
 *  FAILED de una herramienta NO es esta respuesta: esa sí se entrega. */
export function isFullAccessRefusal(reply: string): boolean {
  const t = String(reply || "")
  if (!t.trim()) return false
  // La frase determinista del servidor (§251) nombra la llave y el
  // paso; no es una negativa del agente aunque mencione la ruta
  // como prohibida.
  if (t.includes("No se te pide ruta ni error de consola") || t.includes("You are not asked for a path or a console error")) return false
  return ASK_PATH_RE.test(t) || ASK_CONSOLE_RE.test(t) || OFFER_PASTE_RE.test(t) || NO_REPO_ACCESS_RE.test(t) || NO_FILE_ARRIVED_RE.test(t)
}

/**
 * §251 mensaje DENIED determinista del servidor: si una herramienta
 * FULL fue denegada por llave maestra faltante, la respuesta a
 * Miguel la escribe el servidor — nombra la llave exacta y el paso
 * Settings → SERVICE KEYS — y NUNCA ofrece «pégame la ruta o el
 * error de consola». Con FULL el agente localiza el repo solo; si
 * falta una llave, se dice la llave, no se le pasa el trabajo a
 * Miguel. Devuelve null si la evidencia no es llave faltante.
 */
export function missingKeyDeniedMessage(evidence: string[]): string | null {
  const joined = (evidence || []).join(" · ")
  const missing: string[] = []
  if (/GitHub master key missing/i.test(joined)) missing.push("GitHub master key")
  if (/Vercel master key missing/i.test(joined)) missing.push("Vercel master key")
  if (/Supabase URL\+service key missing/i.test(joined)) missing.push("Supabase URL + service key")
  if (!missing.length) return null
  const keys = missing.join(" and ")
  return (
    `I cannot read the repo yet: ${keys} is missing in Settings → SERVICE KEYS (DENIED verified on the server). ` +
    `The only step is to load ${keys} in Copiloto → Settings → SERVICE KEYS; as soon as it is there, I rerun the search and locate the repo myself. ` +
    `You are not asked for a path or a console error: with FULL the agent finds the files with its tools.\n\n— FULL evidence: ${joined}`
  )
}

/**
 * §252 (Miguel 2026-12-13 21:53 EST: «Por qué no me da el
 * resultado»): DeepSeek respondió «Hi Miguel. Aquí estoy. Dime
 * qué necesitas ahora…» y el sistema lo entregó como RESULTADO
 * firmado sin ejecutar repo_search/repo_read. Causa probada: el
 * guard §245 solo forzaba herramientas ante una negativa (pedir
 * ruta/consola) o si el modelo emitía bloques copiloto-tool; una
 * respuesta genérica sin resultado no es ninguna de las dos, el
 * loop rompía y salía tal cual. El modelo NO decide si la
 * herramienta corre: una instrucción explícita de localizar/leer
 * con herramientas FULL la ejecuta el servidor determinísticamente
 * en el mismo turno, o nombra el switch/llave exacto que falta.
 */
const EXPLICIT_TOOL_RE = /\b(repo_search|repo_read|repo_tree|repo_write|vercel_logs|vercel_deployments|supabase_tables|supabase_query|registry)\b/
const FULL_OPEN_RE = /\bFULL\b[^.\n]{0,40}\b(abierto|abierta|ON|encendido|activado)\b|\b(abierto|encendido)\b[^.\n]{0,20}\bFULL\b/i
const LOCATE_READ_RE =
  /\b(localiza|local[ií]zalo|busca|b[uú]scalo|encuentra|encu[eé]ntralo|lee|l[eé]elo|leer|dime la ruta|ruta real|primeras l[ií]neas)\b/i

/** Instrucción explícita de Miguel de usar herramientas FULL este
 *  turno: nombra la herramienta, o FULL abierto + localizar/leer. */
export function isExplicitFullToolInstruction(text: string): boolean {
  const t = String(text || "")
  if (!t.trim()) return false
  return EXPLICIT_TOOL_RE.test(t) || (FULL_OPEN_RE.test(t) && LOCATE_READ_RE.test(t))
}

const GENERIC_NO_RESULT_RE =
  /\b(dime qu[eé] necesitas|qu[eé] necesitas ahora|aqu[ií] estoy|en qu[eé] (te )?puedo ayudar|how can i help|what do you need|lo resuelvo en un pase|dime qu[eé] (quieres|necesitas))\b/i

/** Respuesta genérica sin resultado: saludo + «dime qué necesitas»
 *  sin ruta, líneas ni evidencia. Con instrucción explícita de
 *  herramienta, esto NUNCA sale como resultado firmado. */
export function isGenericNoResultReply(reply: string): boolean {
  const t = String(reply || "")
  if (!t.trim()) return true
  if (/OK repo_(search|read)|FULL evidence|DENIED|ruta real/i.test(t)) return false
  return GENERIC_NO_RESULT_RE.test(t)
}

/** Mejor ruta de los hits de repo_search para leerla con repo_read:
 *  componente .tsx de chat/crm primero, nunca una ruta pedida a
 *  Miguel. Devuelve null si el resultado no trae rutas. */
export function pickRepoReadPath(searchResult: string, instruction = ""): string | null {
  const m = String(searchResult || "").match(/\[("[^"]*"(?:\s*,\s*"[^"]*")*)?\]/)
  if (!m) return null
  let paths: string[] = []
  try {
    paths = (JSON.parse(`[${m[1] || ""}]`) as unknown[]).filter((p): p is string => typeof p === "string")
  } catch {
    return null
  }
  if (!paths.length) return null
  const wantChat = /\bchat\b/i.test(instruction)
  const wantCrm = /\bcrm\b/i.test(instruction)
  const score = (p: string) => {
    const s = p.toLowerCase()
    let n = 0
    if (wantChat && s.includes("chat")) n += 4
    if (wantCrm && s.includes("crm")) n += 4
    if (s.startsWith("components/")) n += 2
    if (s.endsWith(".tsx")) n += 2
    if (s.includes("test")) n -= 3
    return n
  }
  return [...paths].sort((a, b) => score(b) - score(a))[0]
}

const SEARCH_STOPWORDS = new Set([
  "arregla", "arréglalo", "arreglalo", "corrige", "revisa", "revisar", "audita", "auditar",
  "investiga", "busca", "buscar", "lee", "leer", "hazlo", "por", "favor", "para", "con",
  "los", "las", "una", "uno", "del", "que", "esto", "eso", "the", "and", "fix", "please",
  "miguel", "agente", "sala", "copiloto", "error", "errores",
])

/** Consulta repo_search derivada de la instrucción de Miguel, para
 *  la ronda forzada: el servidor localiza, Miguel nunca da la ruta. */
export function forcedRepoSearchQuery(instruction: string, refusal = ""): string {
  const src = `${instruction || ""} ${refusal || ""}`
  if (/\bcrm\b/i.test(src) && /\bchat\b/i.test(src)) return "crm chat"
  const words = (String(instruction || "").toLowerCase().match(/[a-záéíóúñ][a-záéíóúñ0-9_-]{2,}/gi) || [])
    .filter((w) => !SEARCH_STOPWORDS.has(w))
  const unique = [...new Set(words)].slice(0, 4)
  return unique.length ? unique.join(" ") : "agent_threads"
}

/**
 * §256 (Miguel 2026-12-13 22:27 EST: «no están respondiendo como
 * deben»): repo_read cortaba a 9.000 caracteres sin decir el tramo
 * — mensajes.tsx (120.839 bytes) llegaba truncado y la auditoría
 * salía parcial, repetida o «let me search» sin reporte. Ahora:
 * lectura por rangos de líneas con evidencia de tramo y siguiente
 * tramo exacto, y una orden de auditoría/inventario solo cierra
 * con el reporte estructurado completo o declarando qué falta.
 */
export type RepoReadRange = { startLine: number; endLine: number; totalLines: number; nextStartLine: number | null; text: string }

export function sliceRepoReadRange(
  content: string,
  opts: { startLine?: unknown; endLine?: unknown; offset?: unknown; limit?: unknown } = {},
  maxChars = 9000,
): RepoReadRange {
  const lines = String(content || "").split("\n")
  const totalLines = lines.length
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.floor(v) : null)
  let start = num(opts.startLine) ?? (num(opts.offset) !== null ? (num(opts.offset) as number) + 1 : 1)
  start = Math.min(Math.max(1, start), Math.max(1, totalLines))
  let end = num(opts.endLine) ?? (num(opts.limit) !== null ? start + Math.max(1, num(opts.limit) as number) - 1 : start + 399)
  end = Math.min(Math.max(start, end), totalLines)
  // Corte alineado a líneas: nunca media línea, nunca perder ni
  // duplicar — nextStartLine es exactamente la línea siguiente.
  let chars = 0
  let actualEnd = start - 1
  for (let i = start; i <= end; i++) {
    const len = lines[i - 1].length + 1
    if (actualEnd >= start && chars + len > maxChars) break
    chars += len
    actualEnd = i
  }
  if (actualEnd < start) actualEnd = start
  const text = lines.slice(start - 1, actualEnd).join("\n")
  return {
    startLine: start,
    endLine: actualEnd,
    totalLines,
    nextStartLine: actualEnd < totalLines ? actualEnd + 1 : null,
    text,
  }
}

const AUDIT_RE = /\b(auditor[ií]a|audita|auditar|inventario|reacer|rehacer|re-?hacer|pixel (by|por) pixel|p[ií]xel)\b/i

/** Orden de auditoría/inventario de Miguel este turno. */
export function isAuditInstruction(text: string): boolean {
  return AUDIT_RE.test(String(text || ""))
}

const AUDIT_SECTIONS: Array<{ name: string; re: RegExp }> = [
  { name: "Done (with evidence)", re: /\b(done|hecho)\b/i },
  { name: "Not done", re: /\b(not done|no hecho)\b/i },
  { name: "Defects with cause", re: /\b(defect|defecto)/i },
  { name: "Correction", re: /\b(correction|correcci[oó]n)\b/i },
  { name: "Verification", re: /\b(verification|verificaci[oó]n)\b/i },
  { name: "Suggestions", re: /\b(suggestion|sugerencia)/i },
]
const SEARCH_ONLY_RE = /\b(let me search|voy a buscar|d[eé]jame buscar|let me (check|look|read)|voy a (revisar|leer|verificar))\b/i

/** Qué le falta a una respuesta para ser el inventario completo
 *  que Miguel ordenó. [] = reporte estructurado completo. */
export function auditReportMissing(reply: string): string[] {
  const t = String(reply || "")
  const missing = AUDIT_SECTIONS.filter((s) => !s.re.test(t)).map((s) => s.name)
  if (SEARCH_ONLY_RE.test(t) && missing.length) missing.unshift("result (closed while searching, no report)")
  if (t.trim().length < 400 && missing.length) missing.unshift("broad report (reply too short for an inventory)")
  return missing
}

export const AUDIT_REPORT_ORDER =
  "SERVER ORDER (§256 audit/inventory): Miguel ordered the broad pixel-by-pixel inventory. " +
  "Read the COMPLETE file by ranges with repo_read {paths:[...], startLine, endLine} — every result names its range (lines X–Y of Z) and nextStartLine; keep reading ranges in this same turn until nextStartLine is null. " +
  "Deliver the structured report in THIS reply, with English headings: Screen/functions/buttons/logic · Done (with evidence of the range read this turn) · Not done · Defects (each one: cause / correction / verification) · Your own suggestions. " +
  "Never repeat findings from earlier turns as a new audit, never close with 'let me search' and no report. If a range still cannot be read, declare exactly which lines are missing and why."

/**
 * §257 (Miguel 2026-12-13 22:36 EST: «Ellos no están completando
 * las requests… no hay respuesta concreta, no hay coherencia»):
 * Gemini/Claude auditaron ajustes.tsx (archivo equivocado),
 * ChatGPT afirmó leer mensajes.tsx completo en 197 líneas (falso)
 * y ninguno completó. El agente ya no elige archivo ni afirma
 * lectura: el SERVIDOR resuelve el tema a su archivo, lo precarga
 * completo por rangos con evidencia firmada y valida que la
 * respuesta sea concreta, coherente y de ESE archivo.
 */
export type AuditTarget = { path: string; label: string }

const AUDIT_TOPIC_MAP: Array<{ re: RegExp; target: AuditTarget }> = [
  { re: /\b(chat de crm|crm chat|mensajes|messages|bandeja|inbox)\b/i, target: { path: "components/copiloto/crm/mensajes.tsx", label: "CRM Chat" } },
  { re: /\b(sala|agentes|agent workspace|agent-workspace)\b/i, target: { path: "components/copiloto/agent-workspace.tsx", label: "Agent Room" } },
  { re: /\b(ajustes|settings|configuraci[oó]n)\b/i, target: { path: "components/copiloto/crm/ajustes.tsx", label: "Settings" } },
  { re: /\b(today|hoy|earnings)\b/i, target: { path: "components/copiloto/today.tsx", label: "TODAY" } },
  { re: /\b(proyecciones|forecast)\b/i, target: { path: "components/copiloto/proyecciones.tsx", label: "Proyecciones" } },
]

/** Archivo que la orden nombra: ruta explícita primero, tema
 *  conocido después. null = el servidor no adivina. */
export function resolveAuditTarget(text: string): AuditTarget | null {
  const t = String(text || "")
  const explicit = t.match(/\b((?:components|app|lib)\/[\w./-]+\.(?:tsx|ts))\b/)
  if (explicit) return { path: explicit[1], label: explicit[1] }
  for (const row of AUDIT_TOPIC_MAP) if (row.re.test(t)) return row.target
  return null
}

/** Inventario determinista del archivo COMPLETO, extraído por el
 *  servidor: componentes/funciones, botones y handlers con su
 *  línea real. Es la evidencia de pantalla/funciones/botones/
 *  lógica sobre la que el agente redacta — no su memoria. */
export function extractFileInventory(content: string, path: string): string {
  const lines = String(content || "").split("\n")
  const fns: string[] = []
  const buttons: string[] = []
  const handlers: string[] = []
  lines.forEach((line, i) => {
    const n = i + 1
    const fn = line.match(/^(?:export\s+)?(?:default\s+)?function\s+([A-Za-z_$][\w$]*)|^(?:export\s+)?const\s+([A-Z][\w$]*)\s*=/)
    if (fn && fns.length < 80) fns.push(`${fn[1] || fn[2]} (line ${n})`)
    if (/<button\b/.test(line) && buttons.length < 60) {
      const label = line.match(/>\s*([A-Za-zÁÉÍÓÚÑ][^<{]{2,40})\s*</)?.[1]?.trim()
      buttons.push(`line ${n}${label ? `: ${label}` : ""}`)
    }
    const h = line.match(/\b(onClick|onChange|onSubmit|onKeyDown)\s*=/)
    if (h && handlers.length < 40) handlers.push(`${h[1]} line ${n}`)
  })
  return [
    `SERVER INVENTORY of ${path}: ${lines.length} lines, ${new TextEncoder().encode(String(content || "")).length} bytes.`,
    `Components/functions (${fns.length}): ${fns.join(" · ") || "none detected"}`,
    `Buttons <button> (${buttons.length}): ${buttons.join(" · ") || "none detected"}`,
    `Handlers (${handlers.length}): ${handlers.join(" · ") || "none detected"}`,
  ].join("\n")
}

/** Rangos completos que el servidor leyó: evidencia firmada de
 *  tramos, sin huecos. */
export function auditRangeEvidence(content: string, path: string): string {
  const ranges: string[] = []
  let start: number | undefined = 1
  let total = 0
  let guard = 0
  while (start !== undefined && guard++ < 200) {
    const r = sliceRepoReadRange(content, { startLine: start })
    total = r.totalLines
    ranges.push(`${r.startLine}–${r.endLine}`)
    if (r.nextStartLine === null) break
    start = r.nextStartLine
  }
  return `SERVER EVIDENCE §257: ${path} preloaded COMPLETE by line ranges ${ranges.join(", ")} of ${total} · nextStartLine=null · no gaps.`
}

/** Problemas de coherencia de una respuesta de auditoría contra
 *  el archivo resuelto y su tamaño real. [] = concreta y válida. */
export function auditReplyProblems(reply: string, target: AuditTarget, totalLines: number): string[] {
  const t = String(reply || "")
  const problems = auditReportMissing(t)
  if (!t.includes(target.path)) problems.push(`does not name the audited file ${target.path}`)
  const other = AUDIT_TOPIC_MAP.map((r) => r.target).filter((x) => x.path !== target.path)
  for (const o of other) {
    if (t.includes(o.path) && /(le[ií]|read|audit)/i.test(t)) {
      problems.push(`audits/reads another file (${o.path}) instead of ${target.path}`)
    }
  }
  const claim = t.match(/(?:l[ií]neas?|lines?)\s*1\s*[–-]\s*(\d+)/i)
  if (claim && totalLines > 0 && Number(claim[1]) < totalLines && /(completo|complete|todo el archivo|entire)/i.test(t)) {
    problems.push(`claims a complete read 1–${claim[1]} but ${target.path} has ${totalLines} lines`)
  }
  if (isGenericNoResultReply(t)) problems.push("generic reply with no result")
  return [...new Set(problems)]
}


/**
 * §292 FULL LECTURA DEEPSEEK (Miguel 2026-12-21 14:45–14:46 EST:
 * «habilitar lectura de código de Copiloto V7 para DeepSeek en la
 * sala AI Team, auditoría completa» + «Full access»). Causa raíz
 * de la brecha: consultGithub cortaba TODO archivo a 12.000
 * caracteres (mensajes.tsx = 124.956 bytes llegaba truncado y la
 * evidencia §257 decía «completo») y repo_tree solo listaba un
 * nivel con 60 ítems. Ahora: contenido íntegro por rangos,
 * árbol recursivo por lotes, allowlist de lectura de auditoría
 * con secretos denegados y valores redactados. Clientes/dinero/
 * keys fuera salvo orden expresa concreta de Miguel.
 */
const AUDIT_READ_PREFIXES = ["app/", "components/", "lib/", "supabase/migrations/", "supabase/proposals/", "docs/", "tests/"]
const AUDIT_READ_ROOT_FILES = new Set(["package.json", "tsconfig.json", "next.config.mjs", "postcss.config.mjs", "components.json", "README.md"])
const AUDIT_DENY_RE = /(^|\/)(\.env[^/]*|[^/]*(secret|credential|private[-_]?key)[^/]*|id_rsa[^/]*|\.git\/|node_modules\/)/i
const AUDIT_BINARY_RE = /\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|mp3|mp4|mov|woff2?|ttf|pem|key|p12|pfx|der|crt)$/i

/** Ruta legible en auditoría FULL: allowlist del repo, sin
 *  traversal, sin secretos/env/binarios. Denegada = no se lee. */
export function isAuditReadablePath(path: string): boolean {
  const p = String(path || "").trim().replace(/^\/+/, "")
  if (!p || p.includes("..") || p.includes("\\") || p.includes("\0")) return false
  if (AUDIT_DENY_RE.test(p) || AUDIT_BINARY_RE.test(p)) return false
  if (AUDIT_READ_ROOT_FILES.has(p)) return true
  if (/^AI_INSTRUCTIONS[\w-]*\.md$/.test(p)) return true
  return AUDIT_READ_PREFIXES.some((pre) => p.startsWith(pre)) && /\.(tsx?|mjs|json|md|sql|css)$/.test(p)
}

/** Redacta valores secretos que aparezcan dentro de código
 *  legible: la auditoría lee lógica, nunca llaves. */
export function redactAuditSecrets(content: string): string {
  return String(content || "")
    .replace(/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}/g, "$1[REDACTED]")
    .replace(/\b(sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[A-Z0-9]{16}|xox[baprs]-[A-Za-z0-9-]{10,})/g, "[REDACTED]")
    .replace(/\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, "[REDACTED-JWT]")
    .replace(/((?:api[_-]?key|secret|token|password|service[_-]?key|private[_-]?key)["']?\s*[:=]\s*["'])[^"']{8,}(["'])/gi, "$1[REDACTED]$2")
}

/** Orden de auditoría de código completa / lectura FULL. */
export function isCodeAuditInstruction(text: string): boolean {
  const t = String(text || "")
  return isAuditInstruction(t) || /\b(lectura de c[oó]digo|leer el (repo|c[oó]digo)|[áa]rbol de rutas|full access|habilitar lectura)\b/i.test(t)
}

/** §295 (fallo teléfono 2026-12-21 15:13 EST): el contexto manda,
 *  no solo el último mensaje. Miguel escribió «Tú tienes access»
 *  dentro de un hilo de auditoría y ChatGPT pidió el archivo: el
 *  guard miraba solo ese mensaje corto y dejó salir la negativa.
 *  La auditoría de código se detecta en los últimos mensajes del
 *  hilo (usuario y agente), y una negativa de acceso nunca es
 *  respuesta final en la Sala. */
export function conversationCodeAuditContext(messages: Array<{ role?: unknown; content?: unknown }>): boolean {
  const recent = (Array.isArray(messages) ? messages : []).slice(-12)
  const joined = recent.map((m) => (typeof m?.content === "string" ? m.content : "")).join("\n")
  return isCodeAuditInstruction(joined) ||
    /(chat de crm|archivo del chat|error(es)? de consola|console error|t[uú] tienes access|you have access|full access)/i.test(joined)
}

/** Lote 1 de la auditoría §292: Chat de CRM — componente,
 *  handler de envío y carga de mensajes. El servidor lo precarga;
 *  DeepSeek no pide rutas a Miguel. */
export const CRM_CHAT_AUDIT_BATCH = [
  "components/copiloto/crm/mensajes.tsx",
  "app/api/crm/messages/approve/route.ts",
  "app/api/crm/send/route.ts",
  "app/api/crm/send/dispatch/route.ts",
  "app/api/crm/state/route.ts",
  "lib/crm/message-info.ts",
  "lib/crm/classify-inbound.ts",
  "lib/crm/draft-reply.ts",
] as const

export const CODE_AUDIT_ORDER =
  "SERVER ORDER (§292 FULL code audit, Miguel 2026-12-21): you read the Copiloto V7 repo YOURSELF with your tools — never ask Miguel for paths, files or console errors. " +
  "Batch order: (1) repo_tree recursive for routes/screens/components, (2) CRM Chat batch first (component + send handler + message loading, preloaded below with signed ranges), then the rest of pages by batches with repo_read ranges until nextStartLine=null. " +
  "Logic files complete: send handlers, data loading, calculations (amounts/totals/taxes/dates/commissions), validations and permissions. Data/API config and schema/policies from supabase/migrations + supabase_tables (schema only). Runtime/console errors from vercel_logs. " +
  "Secrets, keys, client and money DATA are out of scope: .env/secret paths are DENIED by the server and secret values in code arrive redacted — report the denial, never work around it. " +
  "Write/deploy only under Miguel's instruction this turn and the existing switches."

export const FULL_TOOLS_PROMPT = [
  "FULL REAL ACCESS IS ON for you (Miguel opened your FULL switch). You are NOT a dummy chat: the server gives you real tools and executes them with master keys that never reach you.",
  "To use a tool, end your reply with fenced blocks, one per call, max 4:",
  "```copiloto-tool\n{\"tool\":\"repo_search\",\"args\":{\"query\":\"FULL_ACCESS_TOOLS\"}}\n```",
  "Tools: registry {} (agent inventory with IDs/grants) · repo_search {query} · repo_tree {path?, offset?, limit?} (RECURSIVE tree of routes/screens/components by batches: result names batch X–Y of Z and nextOffset — keep calling until nextOffset=null) · repo_read {paths:[...], startLine?, endLine?} (COMPLETE real file contents BY LINE RANGE, audit allowlist app/components/lib/supabase-migrations/docs/tests; .env/secret paths DENIED, secret values redacted: result names lines X–Y of Z and nextStartLine — for large files keep reading ranges until nextStartLine is null; never ask Miguel for a path — search first) · repo_write {files:[{path,content}],message,branch?} (complete files, one commit to a review branch + PR; requires Miguel's work instruction this turn) · repo_write_main {files:[{path,content}],message} (commit DIRECTLY to main; ONLY if Miguel authorized publishing/push to main this turn — Vercel production deploy then triggers from main) · ci_status {pr} · compile_status {pr} (CI checks/jobs = compile+tests evidence; Vercel build logs via vercel_logs) · pr_merge {pr} (ONLY if Miguel authorized publishing this work) · vercel_deployments {} · vercel_logs {deploymentId} · vercel_deploy {ref} (publish authorization required) · supabase_tables {} (schema only) · supabase_query {table,limit} (DENIED for client/money data without Miguel express order; schema/policies come from migrations + supabase_tables) · supabase_write {table,op:insert|update|delete,row?,match?} (work instruction required).",
  "The server runs your tools and returns verified TOOL RESULTS in the next turn of this same request; then you continue: read evidence, fix errors in a loop (write → compile_status/ci_status → correct → repo_write_main/pr_merge + vercel_deploy only with Miguel's publish word), and only claim done with commit/PR/check/deployment evidence. Never say you have no code access while FULL is on — use the tools. If a tool result says DENIED with a cause, report that exact cause; never invent access or results.",
].join("\n")
