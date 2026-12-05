import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { BUILT_IN_AGENT_IDS, getAgentsStatus, getEnvAgentKey, type AgentConfig, type BuiltInAgentId, type CustomAgent } from "@/lib/crm/agent-keys"
import { probeAgentKey, sanitizeAgentKeyHealth, uncheckedHealth, type AgentKeyHealth } from "@/lib/crm/agent-key-health"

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
  vehicle.agentConfig = {
    keys: cfg.keys,
    keyHealth: cfg.keyHealth,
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
  const raw = (vehicle.agentConfig || {}) as { keys?: Record<string, unknown>; keyHealth?: Record<string, unknown>; custom?: unknown; cloudflareAccountId?: unknown }
  const keys: AgentConfig["keys"] = {}
  const keyHealth: AgentConfig["keyHealth"] = {}
  if (raw.keyHealth && typeof raw.keyHealth === "object") {
    for (const id of BUILT_IN_AGENT_IDS) {
      const h = sanitizeAgentKeyHealth(raw.keyHealth[id])
      if (h) keyHealth[id] = h
    }
  }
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
    keyHealth,
    custom,
    ...(typeof raw.cloudflareAccountId === "string" && raw.cloudflareAccountId.trim()
      ? { cloudflareAccountId: raw.cloudflareAccountId.trim() }
      : {}),
  }
}

const validKeyShape = (key: string) => key.length >= 10 && key.length <= 512 && !/\s/.test(key)

/** §100: el veredicto de guardar una llave sale de LA SONDA COMPARTIDA
 *  (lib/crm/agent-key-health): la llave solo se guarda si el proveedor
 *  la acepta (state "working"); cualquier otro estado NO se guarda y
 *  la respuesta lleva la CAUSA clasificada (replace_key /
 *  funds_or_quota / rate_limited / provider_unavailable). */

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
        if (!cfg.keyHealth[id]) cfg.keyHealth[id] = uncheckedHealth()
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
  // RE-CHEQUEO A DEMANDA (§100): comprueba AHORA contra el proveedor
  // TODAS las llaves vigentes (Settings primero, variable de entorno
  // de respaldo) y guarda el veredicto clasificado por causa. Es el
  // mismo chequeo que el diario programado, disparado a mano.
  if ((body as { recheck?: unknown }).recheck === true) {
    const vehicle0 = await readVehicle(s.supabase, s.userId)
    const cfg0 = readConfig(vehicle0)
    const rechecked: Array<{ provider: BuiltInAgentId; health: AgentKeyHealth }> = []
    await Promise.all(
      BUILT_IN_AGENT_IDS.map(async (id) => {
        const key = cfg0.keys[id] || getEnvAgentKey(id)
        if (!key) return
        if (id === "cloudflare" && !(cfg0.cloudflareAccountId || (process.env.CLOUDFLARE_ACCOUNT_ID || "").trim())) return
        const health = await probeAgentKey(id, key)
        cfg0.keyHealth[id] = health
        rechecked.push({ provider: id, health })
      }),
    )
    const error = await writeConfig(s.supabase, s.userId, vehicle0, cfg0)
    if (error) return NextResponse.json({ error: "save_failed" }, { status: 502 })
    return NextResponse.json({ ...(await getAgentsStatus()), rechecked })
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
    const health = await probeAgentKey("cloudflare", token)
    if (health.state !== "working") {
      // §100: no responde bien → NO se guarda; la causa va en la respuesta.
      return NextResponse.json({ error: "key_not_active", provider: "cloudflare", health }, { status: 422 })
    }
    cfg.keys.cloudflare = token
    cfg.cloudflareAccountId = accountId
    cfg.keyHealth.cloudflare = health
    const error = await writeConfig(s.supabase, s.userId, vehicle, cfg)
    if (error) return NextResponse.json({ error: "save_failed" }, { status: 502 })
    return NextResponse.json({ ...(await getAgentsStatus()), verified: true, health })
  }

  // ── Llave de un agente integrado (§75–§76) ────────────────────────
  if (typeof body.provider === "string") {
    const id = body.provider as BuiltInAgentId
    if (!BUILT_IN_AGENT_IDS.includes(id)) {
      return NextResponse.json({ error: "unknown_provider" }, { status: 400 })
    }
    const key = typeof body.key === "string" ? body.key.trim() : ""
    if (!validKeyShape(key)) return NextResponse.json({ error: "invalid_key" }, { status: 400 })
    const health = await probeAgentKey(id, key)
    if (health.state !== "working") {
      // §100: no responde bien → NO se guarda ni se da por activa; la
      // respuesta lleva la causa (fondos/cuota vs llave mala vs temporal).
      return NextResponse.json({ error: "key_not_active", provider: id, health }, { status: 422 })
    }
    cfg.keys[id] = key
    cfg.keyHealth[id] = health
    const error = await writeConfig(s.supabase, s.userId, vehicle, cfg)
    if (error) return NextResponse.json({ error: "save_failed" }, { status: 502 })
    return NextResponse.json({ ...(await getAgentsStatus()), verified: true, health })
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
    delete cfg.keyHealth[body.provider as BuiltInAgentId]
    // §83: borrar Cloudflare quita también su Account ID guardado.
    if (body.provider === "cloudflare") delete cfg.cloudflareAccountId
  } else if (typeof body.customId === "string") {
    cfg.custom = cfg.custom.filter((a) => a.id !== body.customId)
  } else {
    return NextResponse.json({ error: "nothing_to_delete" }, { status: 400 })
  }
  const error = await writeConfig(s.supabase, s.userId, vehicle, cfg)
  if (error) return NextResponse.json({ error: "save_failed" }, { status: 502 })
  return NextResponse.json(await getAgentsStatus())
}
