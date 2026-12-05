import "server-only"
import type { BuiltInAgentId } from "@/lib/crm/agent-keys"

/**
 * EL SISTEMA DE VALIDACIÓN DE LLAVES (manual §100, orden de Miguel
 * 2026-12-05): una llave de agente NO se da por activa porque haya
 * texto guardado — se comprueba CONTRA EL PROVEEDOR y el resultado se
 * clasifica por CAUSA, nunca con un genérico "no funciona":
 *   - working             → el proveedor aceptó la llave.
 *   - replace_key         → 401/403 o error de autenticación: la llave
 *                           está vencida o es inválida → REEMPLAZARLA.
 *   - funds_or_quota      → 402, o error de cuota/créditos/facturación
 *                           (insufficient_quota, insufficient_credits,
 *                           billing, credit balance…): NO se arregla
 *                           la llave — se ponen FONDOS en el proveedor.
 *   - rate_limited        → 429 sin señal de cuota/créditos: límite de
 *                           velocidad temporal; se reintenta solo.
 *   - provider_unavailable→ 5xx o red caída: el proveedor no respondió;
 *                           no es culpa de la llave ni de los fondos.
 *   - unchecked           → hay llave guardada pero aún no se ha
 *                           verificado contra el proveedor.
 * El estado verificado vive en agentConfig.keyHealth (junto a las
 * llaves, server-side): jamás contiene la llave, solo el veredicto,
 * la hora del chequeo, el HTTP y el código de error del proveedor.
 */

export type AgentKeyHealthState =
  | "working"
  | "replace_key"
  | "funds_or_quota"
  | "rate_limited"
  | "provider_unavailable"
  | "unchecked"

export type AgentKeyHealth = {
  state: AgentKeyHealthState
  /** ISO del último chequeo real contra el proveedor ("" si nunca). */
  checkedAt: string
  httpStatus?: number
  /** Código de error del proveedor (p. ej. insufficient_quota), nunca la llave. */
  providerCode?: string
}

export const AGENT_KEY_HEALTH_STATES: AgentKeyHealthState[] = [
  "working",
  "replace_key",
  "funds_or_quota",
  "rate_limited",
  "provider_unavailable",
  "unchecked",
]

export function uncheckedHealth(): AgentKeyHealth {
  return { state: "unchecked", checkedAt: "" }
}

/** Sanea un keyHealth leído del jsonb: solo estados conocidos, hora
 *  ISO y código con forma segura. Cualquier otra cosa se descarta. */
export function sanitizeAgentKeyHealth(raw: unknown): AgentKeyHealth | null {
  if (!raw || typeof raw !== "object") return null
  const h = raw as { state?: unknown; checkedAt?: unknown; httpStatus?: unknown; providerCode?: unknown }
  if (typeof h.state !== "string" || !AGENT_KEY_HEALTH_STATES.includes(h.state as AgentKeyHealthState)) return null
  return {
    state: h.state as AgentKeyHealthState,
    checkedAt: typeof h.checkedAt === "string" ? h.checkedAt.slice(0, 40) : "",
    ...(typeof h.httpStatus === "number" && h.httpStatus >= 100 && h.httpStatus <= 599 ? { httpStatus: h.httpStatus } : {}),
    ...(typeof h.providerCode === "string" && /^[A-Za-z0-9_.\-]{1,80}$/.test(h.providerCode) ? { providerCode: h.providerCode } : {}),
  }
}

const FUNDS_PATTERN =
  /insufficient|quota|credit|billing|balance|payment_required|payment required|funds|exceeded your/i

function providerErrorCode(bodyText: string): string {
  try {
    const parsed = JSON.parse(bodyText) as {
      error?: { code?: unknown; type?: unknown }
      code?: unknown
    }
    const code = parsed?.error?.code ?? parsed?.error?.type ?? parsed?.code
    if (typeof code === "string" && /^[A-Za-z0-9_.\-]{1,80}$/.test(code)) return code
  } catch {
    /* cuerpo no-JSON: se clasifica solo por el texto */
  }
  return ""
}

/** LA CLASIFICACIÓN (§100): dado el HTTP y el cuerpo de error del
 *  proveedor, devuelve el estado con su causa. Pura y probada por la
 *  suite: ningún fallo sale como genérico. */
export function classifyAgentKeyHttp(status: number, bodyText = ""): AgentKeyHealth {
  const checkedAt = new Date().toISOString()
  const code = providerErrorCode(bodyText)
  const haystack = `${code} ${bodyText.slice(0, 600)}`
  const withCode = (state: AgentKeyHealthState): AgentKeyHealth => ({
    state,
    checkedAt,
    httpStatus: status,
    ...(code ? { providerCode: code } : {}),
  })
  if (status >= 200 && status < 300) return { state: "working", checkedAt, httpStatus: status }
  // Fondos/cuota manda sobre el resto: 402 siempre es dinero, y un
  // 401/429 cuyo error habla de cuota o créditos también.
  if (status === 402 || FUNDS_PATTERN.test(haystack)) return withCode("funds_or_quota")
  if (status === 401 || status === 403) return withCode("replace_key")
  if (status === 429) return withCode("rate_limited")
  if (status >= 500) return withCode("provider_unavailable")
  if (status === 400 && /api.?key|auth|invalid|unauthor/i.test(haystack)) return withCode("replace_key")
  if (status >= 400 && status < 500) return withCode("replace_key")
  return withCode("provider_unavailable")
}

/** Las sondas por proveedor — las MISMAS que ya usaba la ruta de
 *  Settings (§75): endpoints de metadatos sin costo; Z.AI no publica
 *  uno y su sonda es una corrida mínima contra su modelo gratis. */
export const AGENT_KEY_PROBES: Record<BuiltInAgentId, (key: string) => Promise<Response>> = {
  gemini: (key) =>
    fetch("https://generativelanguage.googleapis.com/v1beta/models", {
      headers: { "x-goog-api-key": key },
      signal: AbortSignal.timeout(8000),
    }),
  deepseek: (key) =>
    fetch("https://api.deepseek.com/models", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    }),
  anthropic: (key) =>
    fetch("https://api.anthropic.com/v1/models", {
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
      signal: AbortSignal.timeout(8000),
    }),
  openai: (key) =>
    fetch("https://api.openai.com/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    }),
  xai: (key) =>
    fetch("https://api.x.ai/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    }),
  openrouter: (key) =>
    fetch("https://openrouter.ai/api/v1/auth/key", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    }),
  zai: (key) =>
    fetch("https://api.z.ai/api/paas/v4/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        model: "glm-4.5-flash",
        messages: [{ role: "user", content: "hi" }],
        max_tokens: 1,
      }),
    }),
  groq: (key) =>
    fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    }),
  cloudflare: (key) =>
    fetch("https://api.cloudflare.com/client/v4/user/tokens/verify", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    }),
  siliconflow: (key) =>
    fetch("https://api.siliconflow.com/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    }),
  mistral: (key) =>
    fetch("https://api.mistral.ai/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    }),
  cohere: (key) =>
    fetch("https://api.cohere.com/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    }),
  pollinations: (key) =>
    fetch("https://gen.pollinations.ai/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    }),
  scaleway: (key) =>
    fetch("https://api.scaleway.ai/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    }),
  alibaba: (key) =>
    fetch("https://dashscope-intl.aliyuncs.com/compatible-mode/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    }),
  requesty: (key) =>
    fetch("https://router.requesty.ai/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    }),
  vercelGateway: (key) =>
    fetch("https://ai-gateway.vercel.sh/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    }),
  netmind: (key) =>
    fetch("https://api.netmind.ai/inference-api/openai/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    }),
}

/** Comprueba UNA llave contra su proveedor y devuelve el veredicto
 *  clasificado por causa. Nunca lanza; la red caída es
 *  provider_unavailable, no un error genérico. */
export async function probeAgentKey(id: BuiltInAgentId, key: string): Promise<AgentKeyHealth> {
  try {
    const res = await AGENT_KEY_PROBES[id](key)
    if (res.ok) return classifyAgentKeyHttp(res.status)
    const body = await res.text().catch(() => "")
    return classifyAgentKeyHttp(res.status, body)
  } catch {
    return { state: "provider_unavailable", checkedAt: new Date().toISOString() }
  }
}
