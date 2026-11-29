import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { syncSquareCustomer } from "@/lib/square/customer-sync"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(request: Request) {
  const supabase = await crmSupabaseServer()
  if (!supabase) return NextResponse.json({ error: "crm_not_configured" }, { status: 503 })

  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  let body: { clientId?: unknown }
  try {
    body = await request.json() as { clientId?: unknown }
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 })
  }

  if (typeof body.clientId !== "string" || !UUID_RE.test(body.clientId)) {
    return NextResponse.json({ error: "invalid_client_id" }, { status: 400 })
  }

  // Read the client with the user's cookie-backed RLS session. Never accept
  // customer fields or user_id from the request body.
  const { data: client, error: clientError } = await supabase
    .from("crm_clients")
    .select("id,name,company,email,phone,square_customer_id")
    .eq("id", body.clientId)
    .eq("user_id", userId)
    .maybeSingle()

  if (clientError) return NextResponse.json({ error: "crm_client_read_failed" }, { status: 502 })
  if (!client) return NextResponse.json({ error: "client_not_found" }, { status: 404 })

  const result = await syncSquareCustomer(userId, client)
  if (!result.ok) {
    const status = result.reason === "server_not_configured" ? 503
      : result.reason === "not_connected" ? 409
      : result.reason === "multiple_matches" ? 409
      : result.reason === "save_failed" ? 502
      : 502
    return NextResponse.json({ error: result.reason }, { status })
  }

  return NextResponse.json({
    ok: true,
    squareCustomerId: result.squareCustomerId,
    outcome: result.outcome,
  }, { headers: { "Cache-Control": "no-store" } })
}
