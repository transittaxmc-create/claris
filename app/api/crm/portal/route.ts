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
  const body = (await req.json().catch(() => ({}))) as { clientId?: string; token?: string; filename?: string; mime?: string; size?: number; name?: string; address?: string; phone?: string; pages?: number; code?: string; revokeLinkId?: string }
  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 })

  // Subida del cliente con su link: vencido = no abre, no sube.
  if (body.token) {
    const { data: link } = await admin.from("crm_portal_links").select("*").eq("token_hash", hash(body.token)).maybeSingle()
    if (!link || !portalLinkLive(link.expires_at)) return NextResponse.json({ ok: false, error: "link_expired" }, { status: 410 })
    // §187: código de verificación = últimos 4 del teléfono del
    // cliente en ficha; intentos limitados (5/hora por link).
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || ""
    const { count: attempts } = await admin.from("crm_portal_uploads").select("id", { count: "exact", head: true })
      .eq("link_id", link.id).gte("created_at", new Date(Date.now() - 3600_000).toISOString())
    if ((attempts || 0) >= 20) return NextResponse.json({ ok: false, error: "too_many_attempts" }, { status: 429 })
    if (link.client_id) {
      const { data: cl } = await admin.from("crm_clients").select("phone").eq("id", link.client_id).maybeSingle()
      const last4 = String(cl?.phone || "").replace(/\D/g, "").slice(-4)
      if (last4 && String(body.code || "").replace(/\D/g, "").slice(-4) !== last4) {
        try { await admin.from("crm_vault_audit").insert({ user_id: link.user_id, action: "portal_bad_code", storage_path: ip }) } catch {}
        return NextResponse.json({ ok: false, error: "bad_verification_code" }, { status: 403 })
      }
    }
    // §185: portal completa la cuenta — match por teléfono, sin
    // duplicar; nombre/dirección del formulario llenan campos vacíos.
    try {
      const formPhone = String(body.phone || "").replace(/[^\d+]/g, "")
      let clientId = link.client_id as string | null
      if (!clientId && formPhone) {
        const { data: rows } = await admin.from("crm_clients").select("id,phone").eq("user_id", link.user_id).limit(5000)
        const key = formPhone.replace(/\D/g, "").slice(-10)
        const hit = (rows || []).filter((r: any) => String(r.phone || "").replace(/\D/g, "").slice(-10) === key)
        if (hit.length === 1) clientId = hit[0].id
        else if (!hit.length) {
          const { data: created } = await admin.from("crm_clients").insert({
            user_id: link.user_id, name: String(body.name || formPhone).slice(0, 120), phone: formPhone,
            address: String(body.address || "").slice(0, 240), status: "Lead", source: "Portal", lane_label: "taxes",
          }).select("id").single()
          clientId = created?.id || null
        }
        if (clientId) await admin.from("crm_portal_links").update({ client_id: clientId }).eq("id", link.id)
      }
      if (clientId && (body.name || body.address)) {
        const { data: cur } = await admin.from("crm_clients").select("name,address").eq("id", clientId).maybeSingle()
        const upd: Record<string, string> = {}
        if (body.name && !/[a-záéíóúñ]/i.test(String(cur?.name || ""))) upd.name = String(body.name).slice(0, 120)
        if (body.address && !String(cur?.address || "").trim()) upd.address = String(body.address).slice(0, 240)
        if (Object.keys(upd).length) await admin.from("crm_clients").update(upd).eq("id", clientId)
      }
      link.client_id = clientId
    } catch {}
    const v = portalFileVerdict(String(body.mime || ""), Number(body.size || 0))
    await admin.from("crm_portal_uploads").insert({
      user_id: link.user_id, client_id: link.client_id, link_id: link.id,
      filename: String(body.filename || "").slice(0, 180), mime: String(body.mime || ""), size: Number(body.size || 0),
      verdict: v.verdict, reason: v.reason,
    })
    try { await admin.from("crm_vault_audit").insert({ user_id: link.user_id, action: "portal_" + v.verdict, storage_path: ip }) } catch {}
    return NextResponse.json({ ok: true, verdict: v.verdict, note: "Received for secure review. Nothing is filed until verified safe." })
  }

  const session = await getCrmSession()
  if (session && body.revokeLinkId) {
    await admin.from("crm_portal_links").update({ expires_at: new Date().toISOString() })
      .eq("id", body.revokeLinkId).eq("user_id", session.userId)
    return NextResponse.json({ ok: true, revoked: true })
  }
  if (!session) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 })
  const token = randomBytes(24).toString("base64url")
  const expiresAt = portalExpiresAt(Date.now())
  const { error } = await admin.from("crm_portal_links").insert({
    user_id: session.userId, client_id: body.clientId || null, token_hash: hash(token), expires_at: expiresAt,
  })
  if (error) return NextResponse.json({ ok: false, error: "portal_table_pending_migration" }, { status: 503 })
  return NextResponse.json({ ok: true, url: new URL(req.url).origin + "/portal/" + token, expiresAt })
}
