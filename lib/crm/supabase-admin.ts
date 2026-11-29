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
