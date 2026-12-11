import { createHash, randomBytes } from "node:crypto"
import { NextResponse } from "next/server"
import { getCrmSession } from "@/lib/crm/square"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { portalExpiresAt, portalFileVerdict, portalLinkLive } from "@/lib/crm/client-portal"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
const hash = (t: string) => createHash("sha256").update(t).digest("hex")

/** §179: Miguel crea link único por cliente (24h exactas). */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { clientId?: string; token?: string; filename?: string; mime?: string; size?: number }
  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 })

  // Subida del cliente con su link: vencido = no abre, no sube.
  if (body.token) {
    const { data: link } = await admin.from("crm_portal_links").select("*").eq("token_hash", hash(body.token)).maybeSingle()
    if (!link || !portalLinkLive(link.expires_at)) return NextResponse.json({ ok: false, error: "link_expired" }, { status: 410 })
    const v = portalFileVerdict(String(body.mime || ""), Number(body.size || 0))
    await admin.from("crm_portal_uploads").insert({
      user_id: link.user_id, client_id: link.client_id, link_id: link.id,
      filename: String(body.filename || "").slice(0, 180), mime: String(body.mime || ""), size: Number(body.size || 0),
      verdict: v.verdict, reason: v.reason,
    })
    try { await admin.from("crm_vault_audit").insert({ user_id: link.user_id, action: "portal_" + v.verdict, storage_path: "" }) } catch {}
    return NextResponse.json({ ok: true, verdict: v.verdict, note: "Received for secure review. Nothing is filed until verified safe." })
  }

  const session = await getCrmSession()
  if (!session) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 })
  const token = randomBytes(24).toString("base64url")
  const expiresAt = portalExpiresAt(Date.now())
  const { error } = await admin.from("crm_portal_links").insert({
    user_id: session.userId, client_id: body.clientId || null, token_hash: hash(token), expires_at: expiresAt,
  })
  if (error) return NextResponse.json({ ok: false, error: "portal_table_pending_migration" }, { status: 503 })
  return NextResponse.json({ ok: true, url: new URL(req.url).origin + "/portal/" + token, expiresAt })
}
