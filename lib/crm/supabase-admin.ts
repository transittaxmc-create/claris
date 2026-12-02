import "server-only"
import { createClient } from "@supabase/supabase-js"

/**
 * Privileged CRM-only client. Call only from server routes after verifying
 * the caller with crmSupabaseServer().auth.getClaims(). Never import into
 * client components. This intentionally uses a distinct server-only key
 * name so the legacy finance Supabase credentials cannot be reused by mistake.
 */
export function crmSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_CRM_SUPABASE_URL
  const serviceRoleKey = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceRoleKey) return null

  // Hard stop if the configured URL is not the dedicated Copiloto V7 CRM.
  // This prevents an accidental credential mix-up from targeting legacy finance.
  let parsedUrl: URL
  try {
    parsedUrl = new URL(url)
  } catch {
    return null
  }
  if (parsedUrl.hostname !== "mimgwleghecseoymgdug.supabase.co") return null

  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: { "X-Client-Info": "claris-square-server" },
    },
  })
}

/** Prefer the CRM key. If Supabase rejects it, try the existing service role against the same CRM host. Never changes the database. */
export async function crmSupabaseAdminReady() {
  const url = process.env.NEXT_PUBLIC_CRM_SUPABASE_URL
  if (!url) return null
  let parsedUrl: URL
  try {
    parsedUrl = new URL(url)
  } catch {
    return null
  }
  if (parsedUrl.hostname !== "mimgwleghecseoymgdug.supabase.co") return null

  const keys = [process.env.CRM_SUPABASE_SERVICE_ROLE_KEY, process.env.SUPABASE_SERVICE_ROLE_KEY]
    .map((key) => (key || "").trim())
    .filter((key, index, all) => key.length > 0 && all.indexOf(key) === index)

  for (const key of keys) {
    const probe = await fetch(`${url}/rest/v1/`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    }).catch(() => null)
    if (!probe || probe.status === 401) continue
    return createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
      global: {
        headers: { "X-Client-Info": "claris-square-server" },
      },
    })
  }
  return null
}
