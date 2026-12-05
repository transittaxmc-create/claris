import { NextResponse } from "next/server"
import { timingSafeEqual } from "node:crypto"
import {
  BUILT_IN_AGENT_IDS,
  applyAgentConfig,
  getEnvAgentKey,
  parseAgentConfig,
  type BuiltInAgentId,
} from "@/lib/crm/agent-keys"
import { probeAgentKey, type AgentKeyHealth } from "@/lib/crm/agent-key-health"
import { crmSupabaseAdminReady } from "@/lib/crm/supabase-admin"
import { sendCrmPushToUser } from "@/lib/crm-push"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * EL RE-CHEQUEO DIARIO DE LLAVES (manual §100, orden de Miguel
 * 2026-12-05): Vercel Cron llama esta ruta una vez al día
 * (vercel.json → 12:00 UTC). Comprueba contra el proveedor TODAS las
 * llaves vigentes del dueño, guarda el veredicto clasificado por
 * causa en agentConfig.keyHealth y — SOLO si alguna llave CAMBIÓ de
 * estado a un estado malo — avisa al dueño por push con la causa:
 * fondos/cuota → poner fondos; llave inválida → reemplazar la llave.
 * Sin cambios, silencio: no se manda nada.
 * Protegida por CRON_SECRET (Vercel Cron lo manda como
 * Authorization: Bearer …). Sin secreto configurado, 503 y no toca nada.
 */

const NAMES: Record<BuiltInAgentId, string> = {
  gemini: "Gemini",
  deepseek: "DeepSeek",
  anthropic: "Claude",
  openai: "ChatGPT",
  xai: "Grok",
  openrouter: "OpenRouter",
  zai: "Z.AI",
  groq: "Groq",
  cloudflare: "Cloudflare",
  siliconflow: "SiliconFlow",
  mistral: "Mistral",
  cohere: "Cohere",
  pollinations: "Pollinations",
  scaleway: "Scaleway",
  alibaba: "Alibaba",
  requesty: "Requesty",
  vercelGateway: "Vercel AI Gateway",
  netmind: "NetMind",
}

const CAUSE_TEXT: Record<string, string> = {
  replace_key: "its key was rejected (expired or invalid) — replace the key in Settings → AGENTS — API KEYS",
  funds_or_quota: "the provider reports no funds or quota left — add funds at the provider; the key itself is fine",
  rate_limited: "the provider is rate-limiting right now — it will be rechecked tomorrow",
  provider_unavailable: "the provider did not answer — it will be rechecked tomorrow",
}

function authorized(request: Request): boolean {
  const secret = (process.env.CRON_SECRET || "").trim()
  if (!secret) return false
  const header = request.headers.get("authorization") || ""
  const expected = `Bearer ${secret}`
  if (header.length !== expected.length) return false
  try {
    return timingSafeEqual(Buffer.from(header), Buffer.from(expected))
  } catch {
    return false
  }
}

async function run(request: Request) {
  if (!(process.env.CRON_SECRET || "").trim()) {
    return NextResponse.json({ error: "cron_not_configured" }, { status: 503 })
  }
  if (!authorized(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }
  const ownerId = (process.env.CRM_OWNER_USER_ID || "").trim()
  if (!ownerId) {
    return NextResponse.json({ error: "owner_not_configured" }, { status: 503 })
  }
  const admin = await crmSupabaseAdminReady()
  if (!admin) {
    return NextResponse.json({ error: "crm_admin_not_configured" }, { status: 503 })
  }
  const { data: row, error: readError } = await admin
    .from("crm_settings")
    .select("vehicle")
    .eq("user_id", ownerId)
    .maybeSingle()
  if (readError) {
    return NextResponse.json({ error: "settings_read_failed" }, { status: 502 })
  }
  const vehicle = (row as { vehicle?: Record<string, unknown> } | null)?.vehicle || {}
  const cfg = parseAgentConfig(vehicle)
  const changes: Array<{ provider: BuiltInAgentId; from: string; to: string }> = []
  const states: Partial<Record<BuiltInAgentId, string>> = {}
  let checked = 0
  await Promise.all(
    BUILT_IN_AGENT_IDS.map(async (id) => {
      const key = cfg.keys[id] || getEnvAgentKey(id)
      if (!key) return
      if (id === "cloudflare" && !(cfg.cloudflareAccountId || (process.env.CLOUDFLARE_ACCOUNT_ID || "").trim())) return
      const before = cfg.keyHealth[id]?.state || "unchecked"
      const health: AgentKeyHealth = await probeAgentKey(id, key)
      cfg.keyHealth[id] = health
      states[id] = health.state
      checked += 1
      if (health.state !== before) changes.push({ provider: id, from: before, to: health.state })
    }),
  )
  const nextVehicle = applyAgentConfig(vehicle, cfg)
  const { error: writeError } = await admin
    .from("crm_settings")
    .upsert({ user_id: ownerId, vehicle: nextVehicle, updated_at: new Date().toISOString() }, { onConflict: "user_id" })
  if (writeError) {
    return NextResponse.json({ error: "settings_write_failed" }, { status: 502 })
  }
  // Aviso SOLO cuando una llave cambió a un estado malo (§100): el
  // texto dice la causa y qué hacer — nunca un genérico "no funciona".
  const bad = changes.filter((c) => c.to !== "working")
  let alert: { sent: number } | null = null
  if (bad.length) {
    const lines = bad.map((c) => `${NAMES[c.provider]}: ${CAUSE_TEXT[c.to] || c.to}.`)
    try {
      const res = await sendCrmPushToUser(ownerId, {
        title: "Agent key check — action needed",
        body: lines.join(" ").slice(0, 240),
        tag: "agent-key-health",
      })
      alert = { sent: res.sent }
    } catch {
      alert = { sent: 0 }
    }
  }
  return NextResponse.json({ ok: true, checked, changes, states, alert })
}

export async function GET(request: Request) {
  return run(request)
}

export async function POST(request: Request) {
  return run(request)
}
