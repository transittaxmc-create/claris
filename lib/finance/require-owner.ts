import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"

/**
 * Enforce the single CRM owner using the verified Auth subject claim.
 * The expected UUID is server-only configuration; never trust user_metadata,
 * request-body owner IDs, or a browser-supplied identity.
 */
export async function requireCrmOwner() {
  const expectedOwnerId = (process.env.CRM_OWNER_USER_ID || "").trim()
  if (!expectedOwnerId) {
    return {
      userId: null,
      response: NextResponse.json({ error: "owner_auth_not_configured" }, { status: 503 }),
    } as const
  }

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

  if (userId !== expectedOwnerId) {
    return {
      userId: null,
      response: NextResponse.json({ error: "forbidden" }, { status: 403 }),
    } as const
  }

  return { userId, response: null } as const
}
