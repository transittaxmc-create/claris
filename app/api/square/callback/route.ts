import { timingSafeEqual } from "node:crypto"
import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import {
  encryptSquareTokens,
  SQUARE_OAUTH_STATE_COOKIE,
  SQUARE_OAUTH_VERIFIER_COOKIE,
  squareSandboxConfig,
  SQUARE_SCOPES,
} from "@/lib/square/oauth"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

function finish(request: Request, result: "connected" | "error") {
  const response = NextResponse.redirect(new URL(`/?square=${result}`, request.url))
  const cookieOptions = { path: "/api/square/callback", maxAge: 0, httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production" }
  response.cookies.set(SQUARE_OAUTH_STATE_COOKIE, "", cookieOptions)
  response.cookies.set(SQUARE_OAUTH_VERIFIER_COOKIE, "", cookieOptions)
  response.headers.set("Cache-Control", "no-store")
  return response
}

export async function GET(request: Request) {
  const supabase = await crmSupabaseServer()
  if (!supabase) return NextResponse.json({ error: "crm_not_configured" }, { status: 503 })

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims()
  const userId = (claimsData?.claims as { sub?: string } | undefined)?.sub
  if (claimsError || !userId) return finish(request, "error")

  const url = new URL(request.url)
  const providerError = url.searchParams.get("error")
  const code = url.searchParams.get("code")
  const returnedState = url.searchParams.get("state")
  const cookieStore = await cookies()
  const expectedState = cookieStore.get(SQUARE_OAUTH_STATE_COOKIE)?.value || ""
  const verifier = cookieStore.get(SQUARE_OAUTH_VERIFIER_COOKIE)?.value || ""

  if (providerError || !code || !returnedState || !expectedState || !verifier || !safeEqual(returnedState, expectedState)) {
    return finish(request, "error")
  }

  let config: ReturnType<typeof squareSandboxConfig>
  try {
    config = squareSandboxConfig()
  } catch {
    return finish(request, "error")
  }

  const admin = crmSupabaseAdmin()
  if (!admin) {
    return NextResponse.json({ error: "crm_server_credentials_not_configured" }, { status: 503 })
  }

  try {
    const tokenResponse = await fetch(config.tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      cache: "no-store",
      body: JSON.stringify({
        client_id: config.applicationId,
        grant_type: "authorization_code",
        code,
        code_verifier: verifier,
        redirect_uri: config.redirectUri,
      }),
    })

    if (!tokenResponse.ok) return finish(request, "error")
    const tokenData = (await tokenResponse.json()) as {
      access_token?: string
      refresh_token?: string
      expires_at?: string
      merchant_id?: string
    }

    if (!tokenData.access_token || !tokenData.refresh_token || !tokenData.expires_at || !tokenData.merchant_id) {
      return finish(request, "error")
    }

    const encrypted = encryptSquareTokens(userId, {
      access_token: tokenData.access_token,
      refresh_token: tokenData.refresh_token,
    })
    const accessExpiry = new Date(tokenData.expires_at)
    if (!Number.isFinite(accessExpiry.getTime())) return finish(request, "error")
    // Square PKCE refresh tokens are single-use and expire after 90 days.
    const refreshExpiry = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)

    const { error: saveError } = await admin.from("crm_square_connections").upsert({
      user_id: userId,
      merchant_id: tokenData.merchant_id,
      environment: "sandbox",
      connection_status: "connected",
      ...encrypted,
      scopes: [...SQUARE_SCOPES],
      access_token_expires_at: accessExpiry.toISOString(),
      refresh_token_expires_at: refreshExpiry.toISOString(),
      connected_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" })

    if (saveError) return finish(request, "error")
    return finish(request, "connected")
  } catch {
    return finish(request, "error")
  }
}
