import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { squareSandboxConfig } from "@/lib/square/oauth"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function GET() {
  const supabase = await crmSupabaseServer()
  if (!supabase) return NextResponse.json({ error: "crm_not_configured" }, { status: 503 })

  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const admin = crmSupabaseAdmin()
  let oauthReady = false
  try {
    squareSandboxConfig()
    oauthReady = Boolean(process.env.SQUARE_TOKEN_ENCRYPTION_KEY)
  } catch {}

  if (!admin) {
    return NextResponse.json({
      ok: true,
      ready: false,
      connected: false,
      paymentsReady: false,
      reason: "crm_server_credentials_not_configured",
    }, { headers: { "Cache-Control": "no-store" } })
  }

  if (!oauthReady) {
    return NextResponse.json({
      ok: true,
      ready: false,
      connected: false,
      paymentsReady: false,
      reason: "square_sandbox_configuration_incomplete",
    }, { headers: { "Cache-Control": "no-store" } })
  }

  const { data: connection, error: readError } = await admin
    .from("crm_square_connections")
    .select("merchant_id,environment,connection_status,scopes,access_token_expires_at,refresh_token_expires_at,connected_at")
    .eq("user_id", userId)
    .maybeSingle()

  if (readError) {
    return NextResponse.json({ error: "square_connection_status_unavailable" }, { status: 503 })
  }

  return NextResponse.json({
    ok: true,
    ready: true,
    connected: connection?.connection_status === "connected",
    paymentsReady: Boolean(process.env.SQUARE_SANDBOX_LOCATION_ID),
    applicationId: process.env.SQUARE_SANDBOX_APPLICATION_ID || null,
    locationId: process.env.SQUARE_SANDBOX_LOCATION_ID || null,
    connection: connection ? {
      merchantId: connection.merchant_id,
      environment: connection.environment,
      status: connection.connection_status,
      scopes: connection.scopes,
      accessTokenExpiresAt: connection.access_token_expires_at,
      refreshTokenExpiresAt: connection.refresh_token_expires_at,
      connectedAt: connection.connected_at,
    } : null,
  }, { headers: { "Cache-Control": "no-store" } })
}
