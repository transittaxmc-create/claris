import "server-only"
import { randomUUID } from "node:crypto"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { decryptSquareTokens, encryptSquareTokens, squareSandboxConfig } from "@/lib/square/oauth"

type ConnectionRow = {
  user_id: string
  merchant_id: string
  encrypted_tokens: string
  encryption_iv: string
  encryption_tag: string
  access_token_expires_at: string
  refresh_token_expires_at: string
  connection_status: "connected" | "revoked" | "reauth_required"
  refresh_lock_id: string | null
  refresh_lock_until: string | null
}

export type SquareTokenResult =
  | { ok: true; accessToken: string; merchantId: string }
  | { ok: false; reason: "not_connected" | "reauth_required" | "refresh_in_progress" | "server_not_configured" | "refresh_failed" }

/**
 * Returns a usable Sandbox access token to trusted server code only.
 * PKCE refresh tokens are single-use, so a short database lease serializes
 * refresh attempts across concurrent Next.js instances.
 */
export async function getSquareSandboxAccessToken(userId: string): Promise<SquareTokenResult> {
  const admin = crmSupabaseAdmin()
  if (!admin) return { ok: false, reason: "server_not_configured" }

  const { data: initial, error: readError } = await admin
    .from("crm_square_connections")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle()

  if (readError || !initial) return { ok: false, reason: "not_connected" }
  const connection = initial as ConnectionRow
  if (connection.connection_status !== "connected") return { ok: false, reason: "reauth_required" }

  const now = Date.now()
  const accessExpiry = new Date(connection.access_token_expires_at).getTime()
  if (Number.isFinite(accessExpiry) && accessExpiry > now + 5 * 60 * 1000) {
    try {
      const tokens = decryptSquareTokens(userId, connection)
      return { ok: true, accessToken: tokens.access_token, merchantId: connection.merchant_id }
    } catch {
      return { ok: false, reason: "reauth_required" }
    }
  }

  const refreshExpiry = new Date(connection.refresh_token_expires_at).getTime()
  if (!Number.isFinite(refreshExpiry) || refreshExpiry <= now) {
    await admin.from("crm_square_connections").update({ connection_status: "reauth_required" }).eq("user_id", userId)
    return { ok: false, reason: "reauth_required" }
  }

  const lockId = randomUUID()
  const lockUntil = new Date(now + 90 * 1000).toISOString()
  const selectFields = "user_id,merchant_id,encrypted_tokens,encryption_iv,encryption_tag,access_token_expires_at,refresh_token_expires_at,connection_status,refresh_lock_id,refresh_lock_until"

  // Claim an unlocked row first, then reclaim only an expired lease.
  let lockResult = await admin.from("crm_square_connections")
    .update({ refresh_lock_id: lockId, refresh_lock_until: lockUntil })
    .eq("user_id", userId)
    .eq("connection_status", "connected")
    .is("refresh_lock_until", null)
    .select(selectFields)
    .maybeSingle()

  if (!lockResult.data) {
    lockResult = await admin.from("crm_square_connections")
      .update({ refresh_lock_id: lockId, refresh_lock_until: lockUntil })
      .eq("user_id", userId)
      .eq("connection_status", "connected")
      .lt("refresh_lock_until", new Date(now).toISOString())
      .select(selectFields)
      .maybeSingle()
  }

  if (lockResult.error) return { ok: false, reason: "refresh_failed" }
  if (!lockResult.data) return { ok: false, reason: "refresh_in_progress" }

  const locked = lockResult.data as ConnectionRow
  const releaseLock = async (status?: "connected" | "reauth_required") => {
    const update: Record<string, unknown> = { refresh_lock_id: null, refresh_lock_until: null }
    if (status) update.connection_status = status
    await admin.from("crm_square_connections").update(update)
      .eq("user_id", userId)
      .eq("refresh_lock_id", lockId)
  }

  try {
    const current = decryptSquareTokens(userId, locked)
    // Another request may have refreshed immediately before this lease was acquired.
    const latestExpiry = new Date(locked.access_token_expires_at).getTime()
    if (Number.isFinite(latestExpiry) && latestExpiry > Date.now() + 5 * 60 * 1000) {
      await releaseLock()
      return { ok: true, accessToken: current.access_token, merchantId: locked.merchant_id }
    }

    const config = squareSandboxConfig()
    const response = await fetch(config.tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        client_id: config.applicationId,
        grant_type: "refresh_token",
        refresh_token: current.refresh_token,
      }),
    })

    if (!response.ok) {
      let providerCode = ""
      try {
        const body = await response.json() as { errors?: { code?: string }[] }
        providerCode = body.errors?.[0]?.code || ""
      } catch {}
      await releaseLock(providerCode.toUpperCase() === "INVALID_GRANT" ? "reauth_required" : undefined)
      return { ok: false, reason: providerCode === "INVALID_GRANT" ? "reauth_required" : "refresh_failed" }
    }

    const rotated = await response.json() as {
      access_token?: string
      refresh_token?: string
      expires_at?: string
    }
    if (!rotated.access_token || !rotated.refresh_token || !rotated.expires_at) {
      await releaseLock("reauth_required")
      return { ok: false, reason: "reauth_required" }
    }

    const nextExpiry = new Date(rotated.expires_at)
    if (!Number.isFinite(nextExpiry.getTime())) {
      await releaseLock("reauth_required")
      return { ok: false, reason: "reauth_required" }
    }

    const encrypted = encryptSquareTokens(userId, {
      access_token: rotated.access_token,
      refresh_token: rotated.refresh_token,
    })
    const { data: saved, error: saveError } = await admin.from("crm_square_connections")
      .update({
        ...encrypted,
        access_token_expires_at: nextExpiry.toISOString(),
        refresh_token_expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
        refresh_lock_id: null,
        refresh_lock_until: null,
      })
      .eq("user_id", userId)
      .eq("refresh_lock_id", lockId)
      .select("user_id")
      .maybeSingle()

    if (saveError || !saved) return { ok: false, reason: "refresh_failed" }
    return { ok: true, accessToken: rotated.access_token, merchantId: locked.merchant_id }
  } catch {
    await releaseLock()
    return { ok: false, reason: "refresh_failed" }
  }
}
