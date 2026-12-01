import "server-only"
import { createClient } from "@supabase/supabase-js"

/**
 * CRM-only service-role client for the authenticated phone dispatcher.
 * Never falls back to generic/legacy finance Supabase environment variables.
 */
export function crmSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_CRM_SUPABASE_URL || process.env.CRM_SUPABASE_URL || ""
  const serviceRoleKey = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY || ""
  if (!url || !serviceRoleKey) return null
  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  })
}
