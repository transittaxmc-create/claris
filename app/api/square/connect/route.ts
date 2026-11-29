import { randomBytes } from "node:crypto"
import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import {
  createOAuthState,
  createPkcePair,
  SQUARE_OAUTH_COOKIE_MAX_AGE,
  SQUARE_OAUTH_STATE_COOKIE,
  SQUARE_OAUTH_VERIFIER_COOKIE,
  SQUARE_SCOPES,
  squareSandboxConfig,
} from "@/lib/square/oauth"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function GET(request: Request) {
  const supabase = await crmSupabaseServer()
  if (!supabase) {
    return NextResponse.json({ error: "crm_not_configured" }, { status: 503 })
  }

  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  let config: ReturnType<typeof squareSandboxConfig>
  try {
    config = squareSandboxConfig()
  } catch (err) {
    const code = err instanceof Error ? err.message : "square_configuration_error"
    return NextResponse.json({ error: code }, { status: 503 })
  }

  const state = createOAuthState()
  const { verifier, challenge } = createPkcePair()
  const url = new URL(config.authorizeUrl)
  url.searchParams.set("client_id", config.applicationId)
  url.searchParams.set("scope", SQUARE_SCOPES.join(" "))
  url.searchParams.set("state", state)
  url.searchParams.set("session", "false")
  url.searchParams.set("code_challenge", challenge)
  url.searchParams.set("code_challenge_method", "S256")
  url.searchParams.set("redirect_uri", config.redirectUri)

  const response = NextResponse.redirect(url)
  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/api/square/callback",
    maxAge: SQUARE_OAUTH_COOKIE_MAX_AGE,
  }
  response.cookies.set(SQUARE_OAUTH_STATE_COOKIE, state, cookieOptions)
  response.cookies.set(SQUARE_OAUTH_VERIFIER_COOKIE, verifier, cookieOptions)
  response.headers.set("Cache-Control", "no-store")
  return response
}
