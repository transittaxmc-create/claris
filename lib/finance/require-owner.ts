import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"

/**
 * Finance/bank endpoints share the authenticated owner session already used
 * by the CRM. The privileged legacy finance service key remains server-only;
 * no browser-supplied user id is trusted.
 */
export async function requireCrmOwner() {
  const supabase = await crmSupabaseServer()
  if (!supabase) {
    return {
      userId: null,
      response: NextResponse.json({ error: "owner_auth_not_configured" }, { status: 503 }),
    } as const
  }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) {
    return {
      userId: null,
      response: NextResponse.json({ error: "unauthorized" }, { status: 401 }),
    } as const
  }
  return { userId, response: null } as const
}
