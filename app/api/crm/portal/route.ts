import { createHash, randomBytes } from "node:crypto"
import { NextResponse } from "next/server"
import { getCrmSession } from "@/lib/crm/square"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { portalExpiresAt, portalFileVerdict, portalLinkLive, PORTAL_UPLOAD_ENABLED, portalOtpBlocked, portalClientBelongsToOwner } from "@/lib/crm/client-portal"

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
    // Auditoría integral 2026-12-12: cuentan los intentos FALLIDOS
    // (crm_vault_audit portal_bad_code, por link+IP), máximo 5/hora.
    // Antes se contaban subidas exitosas y adivinar era ilimitado.
    const auditKey = `portal:${link.id}:${ip}`
    const { count: failed } = await admin.from("crm_vault_audit").select("id", { count: "exact", head: true })
      .eq("user_id", link.user_id).eq("action", "portal_bad_code").eq("storage_path", auditKey)
      .gte("created_at", new Date(Date.now() - 3600_000).toISOString())
    if (portalOtpBlocked(failed || 0)) return NextResponse.json({ ok: false, error: "too_many_attempts" }, { status: 429 })
    if (link.client_id) {
      const { data: cl } = await admin.from("crm_clients").select("phone,user_id").eq("id", link.client_id).eq("user_id", link.user_id).maybeSingle()
      const last4 = String(cl?.phone || "").replace(/\D/g, "").slice(-4)
      if (last4 && String(body.code || "").replace(/\D/g, "").slice(-4) !== last4) {
        try { await admin.from("crm_vault_audit").insert({ user_id: link.user_id, action: "portal_bad_code", storage_path: auditKey }) } catch {}
        return NextResponse.json({ ok: false, error: "bad_verification_code" }, { status: 403 })
      }
    }
    // Portal cerrado hasta upload real + bóveda elegida: ningún
    // documento se acepta ni se dice «Received» sin archivo.
    if (!PORTAL_UPLOAD_ENABLED) return NextResponse.json({ ok: false, error: "portal_not_available" }, { status: 503 })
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
        if (clientId) await admin.from("crm_portal_links").update({ client_id: clientId }).eq("id", link.id).eq("user_id", link.user_id)
      }
      if (clientId && (body.name || body.address)) {
        const { data: cur } = await admin.from("crm_clients").select("name,address,user_id").eq("id", clientId).eq("user_id", link.user_id).maybeSingle()
        const upd: Record<string, string> = {}
        if (body.name && !/[a-záéíóúñ]/i.test(String(cur?.name || ""))) upd.name = String(body.name).slice(0, 120)
        if (body.address && !String(cur?.address || "").trim()) upd.address = String(body.address).slice(0, 240)
        if (Object.keys(upd).length) await admin.from("crm_clients").update(upd).eq("id", clientId).eq("user_id", link.user_id)
      }
      link.client_id = clientId
    } catch {}
    const v = portalFileVerdict(String(body.mime || ""), Number(body.size || 0))
    await admin.from("crm_portal_uploads").insert({
      user_id: link.user_id, client_id: link.client_id, link_id: link.id,
      filename: String(body.filename || "").slice(0, 180), mime: String(body.mime || ""), size: Number(body.size || 0),
      verdict: v.verdict, reason: v.reason,
    })
    try { await admin.from("crm_vault_audit").insert({ user_id: link.user_id, action: "portal_" + v.verdict, storage_path: auditKey }) } catch {}
    return NextResponse.json({ ok: true, verdict: v.verdict, note: "Received for secure review. Nothing is filed until verified safe." })
  }

  const session = await getCrmSession()
  if (session && body.revokeLinkId) {
    await admin.from("crm_portal_links").update({ expires_at: new Date().toISOString() })
      .eq("id", body.revokeLinkId).eq("user_id", session.userId)
    return NextResponse.json({ ok: true, revoked: true })
  }
  if (!session) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 })
  if (body.clientId) {
    const { data: owned } = await admin.from("crm_clients").select("id,user_id")
      .eq("id", body.clientId).eq("user_id", session.userId).maybeSingle()
    if (!portalClientBelongsToOwner(owned, session.userId))
      return NextResponse.json({ ok: false, error: "client_not_owned" }, { status: 403 })
  }
  if (!PORTAL_UPLOAD_ENABLED) return NextResponse.json({ ok: false, error: "portal_not_available" }, { status: 503 })
  const token = randomBytes(24).toString("base64url")
  const expiresAt = portalExpiresAt(Date.now())
  const { error } = await admin.from("crm_portal_links").insert({
    user_id: session.userId, client_id: body.clientId || null, token_hash: hash(token), expires_at: expiresAt,
  })
  if (error) return NextResponse.json({ ok: false, error: "portal_table_pending_migration" }, { status: 503 })
  return NextResponse.json({ ok: true, url: new URL(req.url).origin + "/portal/" + token, expiresAt })
}
