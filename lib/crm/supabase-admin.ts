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
