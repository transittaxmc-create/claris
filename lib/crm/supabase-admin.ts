import "server-only"
import { createClient } from "@supabase/supabase-js"

const CRM_HOST = "mimgwleghecseoymgdug.supabase.co"

function crmUrl(): string | null {
  const url = process.env.NEXT_PUBLIC_CRM_SUPABASE_URL
  if (!url) return null
  try {
    if (new URL(url).hostname !== CRM_HOST) return null
  } catch {
    return null
  }
  return url
}

function clientFor(url: string, key: string) {
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { headers: { "X-Client-Info": "claris-square-server" } },
  })
}

/**
 * Privileged CRM-only client. Call only from server routes after verifying
 * the caller with crmSupabaseServer().auth.getClaims(). Never import into
 * client components. This intentionally uses a distinct server-only key
 * name so the legacy finance Supabase credentials cannot be reused by mistake.
 */
export function crmSupabaseAdmin() {
  const url = crmUrl()
  const serviceRoleKey = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceRoleKey) return null
  return clientFor(url, serviceRoleKey)
}

/** Prefer the CRM key. If Supabase rejects it, try the existing service role against the same CRM host. Never changes the database. */
export async function crmSupabaseAdminReady() {
  const url = crmUrl()
  if (!url) return null
  const keys = [process.env.CRM_SUPABASE_SERVICE_ROLE_KEY, process.env.SUPABASE_SERVICE_ROLE_KEY]
    .map((key) => (key || "").trim())
    .filter((key, index, all) => key.length > 0 && all.indexOf(key) === index)
  for (const key of keys) {
    const probe = await fetch(`${url}/rest/v1/`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    }).catch(() => null)
    if (!probe || probe.status === 401) continue
    return clientFor(url, key)
  }
  return null
}

function keyShape(key: string): string {
  const value = key.trim()
  if (value.startsWith("sb_secret_")) return "new_secret"
  if (value.startsWith("sb_publishable_")) return "publishable_not_service"
  if (!value.startsWith("eyJ")) return "unknown_shape"
  try {
    const payload = JSON.parse(Buffer.from(value.split(".")[1] || "", "base64url").toString("utf8")) as { role?: unknown; ref?: unknown }
    const role = payload.role === "service_role" || payload.role === "anon" || payload.role === "authenticated" ? payload.role : "other"
    const project = payload.ref === "mimgwleghecseoymgdug" ? "this_project" : "other_project"
    return `jwt_${role}_${project}`
  } catch {
    return "jwt_unreadable"
  }
}

export type CrmKeyProbe = { slot: "crm" | "legacy"; shape: string; http: number | "network"; verdict: "accepted" | "rejected" | "other" }

/** Classifies the stored keys without returning them. A 401 from this host is a rejection. */
export async function diagnoseCrmKeys(): Promise<CrmKeyProbe[]> {
  const url = crmUrl() || ""
  const slots = [
    ["crm", process.env.CRM_SUPABASE_SERVICE_ROLE_KEY || ""],
    ["legacy", process.env.SUPABASE_SERVICE_ROLE_KEY || ""],
  ] as const
  const seen = new Set<string>()
  const out: CrmKeyProbe[] = []
  for (const [slot, key] of slots) {
    const value = key.trim()
    if (!value || seen.has(value) || !url) continue
    seen.add(value)
    const probe = await fetch(`${url}/rest/v1/`, {
      headers: { apikey: value, Authorization: `Bearer ${value}` },
    }).catch(() => null)
    const text = probe ? await probe.text().catch(() => "") : ""
    const http = probe ? probe.status : "network"
    const verdict = probe && probe.status !== 401 ? "accepted" : /invalid api key/i.test(text) || !probe ? "rejected" : "other"
    out.push({ slot, shape: keyShape(value), http, verdict })
  }
  return out
}
