import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { BUILT_IN_AGENT_IDS, customNameAliasId, getAgentsStatus, getEnvAgentKey, type AgentConfig, type BuiltInAgentId, type CustomAgent } from "@/lib/crm/agent-keys"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * SETTINGS → AGENTS — API KEYS (manual §75): Miguel pega las llaves de
 * los agentes en Settings, igual que la de TomTom (§67). Viven en su
 * fila de crm_settings, campo reservado `agentConfig` dentro del
 * jsonb del vehículo; la ruta de estado lo quita de la bajada y lo
 * preserva al guardar, así que el navegador nunca recibe una llave.
 * - GET devuelve SOLO el estado { configured } por agente y la lista
 *   pública de agentes personalizados (sin llaves).
 * - POST guarda la llave de un agente integrado (validándola contra
 *   el proveedor antes de guardarla, como TomTom) o agrega/edita un
 *   agente personalizado (nombre + llave + modelo/endpoint opcionales,
 *   endpoint compatible con OpenAI).
 * - DELETE quita la llave de un agente integrado o borra un agente
 *   personalizado, según el cuerpo.
 */

async function session() {
  const supabase = await crmSupabaseServer()
  if (!supabase) return { error: NextResponse.json({ error: "crm_cloud_not_configured" }, { status: 503 }) }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) }
  return { supabase, userId }
}

async function readVehicle(
  supabase: Awaited<ReturnType<typeof crmSupabaseServer>>,
  userId: string,
): Promise<Record<string, unknown>> {
  if (!supabase) return {}
  const { data } = await supabase.from("crm_settings").select("vehicle").eq("user_id", userId).maybeSingle()
  const vehicle = (data as { vehicle?: Record<string, unknown> } | null)?.vehicle
  return vehicle && typeof vehicle === "object" ? vehicle : {}
}

async function writeConfig(
  supabase: Awaited<ReturnType<typeof crmSupabaseServer>>,
  userId: string,
  vehicle: Record<string, unknown>,
  cfg: AgentConfig,
) {
  // §117: el agentConfig se reescribe ENTERO en cada guardado — si
  // cloudflareAccountId no viaja aquí, cualquier guardado (de
  // cualquier llave) lo BORRA en silencio. Viaja siempre que exista.
  vehicle.agentConfig = {
    keys: cfg.keys,
    custom: cfg.custom,
    ...(cfg.cloudflareAccountId ? { cloudflareAccountId: cfg.cloudflareAccountId } : {}),
  }
  const { error } = await supabase!.from("crm_settings").upsert(
    { user_id: userId, vehicle, updated_at: new Date().toISOString() },
    { onConflict: "user_id" },
  )
  return error
}

function readConfig(vehicle: Record<string, unknown>): AgentConfig {
  const raw = (vehicle.agentConfig || {}) as { keys?: Record<string, unknown>; custom?: unknown; cloudflareAccountId?: unknown }
  const keys: AgentConfig["keys"] = {}
  if (raw.keys && typeof raw.keys === "object") {
    for (const id of BUILT_IN_AGENT_IDS) {
      const v = raw.keys[id]
      if (typeof v === "string" && v.trim()) keys[id] = v.trim()
    }
  }
  const custom: CustomAgent[] = []
  if (Array.isArray(raw.custom)) {
    for (const c of raw.custom as Array<Record<string, unknown>>) {
      if (!c || typeof c !== "object") continue
      const id = typeof c.id === "string" ? c.id : ""
      const name = typeof c.name === "string" ? c.name.trim() : ""
      if (!id || !name) continue
      custom.push({
        id,
        name,
        apiKey: typeof c.apiKey === "string" ? c.apiKey.trim() : "",
        ...(typeof c.model === "string" && c.model.trim() ? { model: c.model.trim() } : {}),
        ...(typeof c.endpoint === "string" && c.endpoint.trim() ? { endpoint: c.endpoint.trim() } : {}),
      })
    }
  }
  return {
    keys,
    custom,
    ...(typeof raw.cloudflareAccountId === "string" && raw.cloudflareAccountId.trim()
      ? { cloudflareAccountId: raw.cloudflareAccountId.trim() }
      : {}),
  }
}

const validKeyShape = (key: string) => key.length >= 10 && key.length <= 512 && !/\s/.test(key)

/** Validación EN VIVO de la llave contra el proveedor antes de
 *  guardarla (patrón TomTom): rechazo del proveedor (401/403, y 400 en
 *  Gemini) = no se guarda; red caída = se guarda sin verificar. */
const KEY_PROBES: Record<BuiltInAgentId, (key: string) => Promise<Response>> = {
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
  // §83: Z.AI no publica un endpoint de metadatos sin costo; la sonda
  // es una corrida mínima (1 token) contra su modelo gratis más
  // ligero — cuesta $0 porque el modelo es gratis.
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
  // §83: verificación oficial del token contra la API de Cloudflare
  // (el Account ID se guarda junto al token; ver el caso especial en
  // el POST).
  cloudflare: (key) =>
    fetch("https://api.cloudflare.com/client/v4/user/tokens/verify", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    }),
  // §85: los tres proveedores publican su catálogo de modelos sin
  // costo; la sonda es ese GET con la llave (401/403 = rechazada).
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
  // §86: Pollinations y Scaleway también publican su catálogo de
  // modelos; la sonda es ese GET con la llave (401/403 = rechazada).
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
  // §87: Alibaba Model Studio (Singapur) publica su catálogo de
  // modelos en el endpoint compatible con OpenAI; la sonda es ese
  // GET con la llave (401/403 = rechazada).
  alibaba: (key) =>
    fetch("https://dashscope-intl.aliyuncs.com/compatible-mode/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    }),
  // §88: Requesty y Vercel AI Gateway también publican su catálogo
  // de modelos; la sonda es ese GET con la llave (401/403 =
  // rechazada).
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
  // §89: NetMind publica su catálogo de modelos en el endpoint
  // compatible con OpenAI; la sonda es ese GET con la llave
  // (401/403 = rechazada).
  netmind: (key) =>
    fetch("https://api.netmind.ai/inference-api/openai/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    }),
}

async function verifyBuiltInKey(id: BuiltInAgentId, key: string): Promise<"ok" | "rejected" | "unknown"> {
  try {
    const res = await KEY_PROBES[id](key)
    if (res.ok) return "ok"
    if (res.status === 401 || res.status === 403) return "rejected"
    if (id === "gemini" && res.status === 400) return "rejected"
    return "unknown"
  } catch {
    return "unknown"
  }
}

/** §117: la sonda de Cloudflare necesita LOS DOS valores — prueba el
 *  token contra la lista de modelos de Workers AI de ESA cuenta:
 *  200 = ok; 401/403 = rechazada (no se guarda); cualquier otra cosa
 *  o red caída = unknown (se guarda sin verificar, como las demás).
 *  Cloudflare NO está en KEY_PROBES porque su sonda lleva el Account
 *  ID además de la llave. */
async function verifyCloudflareCredentials(accountId: string, token: string): Promise<"ok" | "rejected" | "unknown"> {
  try {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/models/search`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
    })
    if (res.ok) return "ok"
    if (res.status === 401 || res.status === 403) return "rejected"
    return "unknown"
  } catch {
    return "unknown"
  }
}

/** SIEMBRA (§77, orden de Miguel): las llaves que ya existen como
 *  variable del servidor se copian DIRECTAMENTE a Settings, en el
 *  servidor, sin que el valor pase por el navegador ni por ningún
 *  chat: campo vacío + variable presente → se escribe la variable
 *  en el campo. Lo ya guardado en Settings nunca se sobrescribe. */
async function seedFromEnv(
  supabase: Awaited<ReturnType<typeof crmSupabaseServer>>,
  userId: string,
): Promise<BuiltInAgentId[]> {
  const vehicle = await readVehicle(supabase, userId)
  const cfg = readConfig(vehicle)
  const seeded: BuiltInAgentId[] = []
  for (const id of BUILT_IN_AGENT_IDS) {
    if (!cfg.keys[id]) {
      const envKey = getEnvAgentKey(id)
      if (envKey) {
        cfg.keys[id] = envKey
        seeded.push(id)
      }
    }
  }
  // §83: el Account ID de Cloudflare acompaña al token sembrado.
  if (cfg.keys.cloudflare && !cfg.cloudflareAccountId) {
    const envAccount = (process.env.CLOUDFLARE_ACCOUNT_ID || "").trim()
    if (envAccount) {
      cfg.cloudflareAccountId = envAccount
      if (!seeded.includes("cloudflare")) seeded.push("cloudflare")
    }
  }
  if (seeded.length) {
    await writeConfig(supabase, userId, vehicle, cfg)
  }
  return seeded
}

export async function GET() {
  const s = await session()
  if ("error" in s) return s.error
  const seeded = await seedFromEnv(s.supabase, s.userId)
  const vehicle = await readVehicle(s.supabase, s.userId)
  const rawBrief = vehicle.agentBrief as { text?: unknown; updatedAt?: unknown } | undefined
  const brief =
    rawBrief && typeof rawBrief.text === "string" && rawBrief.text.trim()
      ? {
          present: true,
          updatedAt: typeof rawBrief.updatedAt === "string" ? rawBrief.updatedAt : "",
          chars: rawBrief.text.length,
        }
      : { present: false, updatedAt: "", chars: 0 }
  return NextResponse.json({ ...(await getAgentsStatus()), seeded, brief })
}

export async function POST(request: Request) {
  const s = await session()
  if ("error" in s) return s.error
  let body: { provider?: unknown; key?: unknown; accountId?: unknown; custom?: Record<string, unknown>; seed?: unknown; brief?: unknown } = {}
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 })
  }
  // Siembra explícita (§77): la misma que corre sola en el GET.
  if (body.seed === true) {
    const seeded = await seedFromEnv(s.supabase, s.userId)
    return NextResponse.json({ ...(await getAgentsStatus()), seeded })
  }
  const vehicle = await readVehicle(s.supabase, s.userId)
  const cfg = readConfig(vehicle)
  // El BRIEF del proyecto (§78): documento editable que Amani
  // mantiene al día sin redesplegar; /api/ai-chat lo inyecta a los
  // agentes del panel. Vive en el campo reservado agentBrief.
  if (typeof body.brief === "string") {
    const text = body.brief.trim()
    if (text.length < 50 || text.length > 20000) {
      return NextResponse.json({ error: "invalid_brief" }, { status: 400 })
    }
    vehicle.agentBrief = { text, updatedAt: new Date().toISOString() }
    const error = await writeConfig(s.supabase, s.userId, vehicle, cfg)
    if (error) return NextResponse.json({ error: "save_failed" }, { status: 502 })
    return NextResponse.json({
      ...(await getAgentsStatus()),
      brief: { present: true, updatedAt: (vehicle.agentBrief as { updatedAt: string }).updatedAt, chars: text.length },
    })
  }

  // ── Cloudflare Workers AI (§83): DOS valores — Account ID + API
  // Token. El token se valida contra la API de Cloudflare antes de
  // guardar; ambos viven en el mismo agentConfig (el token en keys,
  // el ID en cloudflareAccountId).
  if (body.provider === "cloudflare") {
    const token = typeof body.key === "string" ? body.key.trim() : ""
    const accountId = typeof body.accountId === "string" ? body.accountId.trim() : ""
    if (!validKeyShape(token) || !accountId || accountId.length > 64 || /\s/.test(accountId)) {
      return NextResponse.json({ error: "invalid_key" }, { status: 400 })
    }
    const verdict = await verifyBuiltInKey("cloudflare", token)
    if (verdict === "rejected") {
      return NextResponse.json({ error: "key_rejected_by_cloudflare" }, { status: 422 })
    }
    // §117: además del token solo, se prueba el PAR (token + Account
    // ID) contra la cuenta — un token válido de OTRA cuenta no activa
    // Workers AI en esta.
    const pair = await verifyCloudflareCredentials(accountId, token)
    if (pair === "rejected") {
      return NextResponse.json({ error: "key_rejected_by_cloudflare" }, { status: 422 })
    }
    cfg.keys.cloudflare = token
    cfg.cloudflareAccountId = accountId
    const error = await writeConfig(s.supabase, s.userId, vehicle, cfg)
    if (error) return NextResponse.json({ error: "save_failed" }, { status: 502 })
    return NextResponse.json({ ...(await getAgentsStatus()), verified: verdict === "ok" })
  }

  // ── Llave de un agente integrado (§75–§76) ────────────────────────
  if (typeof body.provider === "string") {
    const id = body.provider as BuiltInAgentId
    if (!BUILT_IN_AGENT_IDS.includes(id)) {
      return NextResponse.json({ error: "unknown_provider" }, { status: 400 })
    }
    const key = typeof body.key === "string" ? body.key.trim() : ""
    if (!validKeyShape(key)) return NextResponse.json({ error: "invalid_key" }, { status: 400 })
    const verdict = await verifyBuiltInKey(id, key)
    if (verdict === "rejected") {
      return NextResponse.json({ error: `key_rejected_by_${id}` }, { status: 422 })
    }
    cfg.keys[id] = key
    const error = await writeConfig(s.supabase, s.userId, vehicle, cfg)
    if (error) return NextResponse.json({ error: "save_failed" }, { status: 502 })
    return NextResponse.json({ ...(await getAgentsStatus()), verified: verdict === "ok" })
  }

  // ── Agente personalizado (agregar o editar) ───────────────────────
  if (body.custom && typeof body.custom === "object") {
    const c = body.custom
    const name = typeof c.name === "string" ? c.name.trim() : ""
    if (!name || name.length > 60) return NextResponse.json({ error: "invalid_name" }, { status: 400 })
    const model = typeof c.model === "string" ? c.model.trim().slice(0, 80) : ""
    const endpoint = typeof c.endpoint === "string" ? c.endpoint.trim() : ""
    if (endpoint) {
      try {
        const u = new URL(endpoint)
        if (u.protocol !== "https:") throw new Error("https only")
      } catch {
        return NextResponse.json({ error: "invalid_endpoint" }, { status: 400 })
      }
    }
    const idIn = typeof c.id === "string" ? c.id : ""
    const existing = idIn ? cfg.custom.find((a) => a.id === idIn) : undefined
    let apiKey = existing?.apiKey || ""
    if (typeof c.apiKey === "string" && c.apiKey.trim()) {
      const k = c.apiKey.trim()
      if (!validKeyShape(k)) return NextResponse.json({ error: "invalid_key" }, { status: 400 })
      apiKey = k
    }
    if (!existing && !apiKey) return NextResponse.json({ error: "invalid_key" }, { status: 400 })
    const agent: CustomAgent = {
      id: existing ? existing.id : `agt_${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`,
      name,
      apiKey,
      ...(model ? { model } : {}),
      ...(endpoint ? { endpoint } : {}),
    }
    cfg.custom = existing
      ? cfg.custom.map((a) => (a.id === existing.id ? agent : a))
      : [...cfg.custom, agent].slice(0, 12)
    const error = await writeConfig(s.supabase, s.userId, vehicle, cfg)
    if (error) return NextResponse.json({ error: "save_failed" }, { status: 502 })
    return NextResponse.json(await getAgentsStatus())
  }

  return NextResponse.json({ error: "nothing_to_save" }, { status: 400 })
}

export async function DELETE(request: Request) {
  const s = await session()
  if ("error" in s) return s.error
  let body: { provider?: unknown; customId?: unknown } = {}
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 })
  }
  const vehicle = await readVehicle(s.supabase, s.userId)
  const cfg = readConfig(vehicle)
  if (typeof body.provider === "string" && BUILT_IN_AGENT_IDS.includes(body.provider as BuiltInAgentId)) {
    delete cfg.keys[body.provider as BuiltInAgentId]
    // §83: borrar Cloudflare quita también su Account ID guardado.
    if (body.provider === "cloudflare") delete cfg.cloudflareAccountId
    // §117: borrar la llave de un integrado borra también el
    // personalizado que hacía las veces de ese proveedor (alias de
    // nombre en agent-keys) — si no, el estado seguiría encendido
    // por el alias y el «Remove» parecería no funcionar.
    cfg.custom = cfg.custom.filter((a) => customNameAliasId(a.name) !== body.provider)
  } else if (typeof body.customId === "string") {
    cfg.custom = cfg.custom.filter((a) => a.id !== body.customId)
  } else {
    return NextResponse.json({ error: "nothing_to_delete" }, { status: 400 })
  }
  const error = await writeConfig(s.supabase, s.userId, vehicle, cfg)
  if (error) return NextResponse.json({ error: "save_failed" }, { status: 502 })
  return NextResponse.json(await getAgentsStatus())
}
