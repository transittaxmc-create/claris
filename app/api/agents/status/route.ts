import { NextResponse } from "next/server"
import { getAgentsStatus } from "@/lib/crm/agent-keys"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { readServiceConfig, serviceStatus } from "@/lib/crm/service-keys"

export const runtime = "nodejs"

export async function GET() {
  const supabase = await crmSupabaseServer()
  if (!supabase) {
    return NextResponse.json({ error: "crm_auth_not_configured" }, { status: 503 })
  }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) {
    return NextResponse.json({ error: "authentication_required" }, { status: 401 })
  }

  // Public status only: provider names and configured booleans, never key values.
  return NextResponse.json({ agents: await getAgentsStatus(), services: serviceStatus(await readServiceConfig()) })
}
