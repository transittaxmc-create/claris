import { NextResponse } from "next/server"
import { crmSupabaseAdminReady } from "@/lib/crm/supabase-admin"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * Buzón de fotos para el escáner (§298, Miguel 2026-12-25: la reserva
 * no salía en Copiloto porque el screenshot no tenía puerta de entrada).
 *
 * El atajo de iPhone (Take Screenshot, SIN Save to Photo Album) manda el
 * screenshot por POST con la llave SCAN_INBOX_KEY en el header
 * x-scan-key; la app lo recoge al abrir: GET sin id lista lo pendiente
 * y GET ?id=<uuid> entrega la foto UNA sola vez (recoger = borrar).
 *
 * ALMACÉN (§298): el store de Vercel Blob "copiloto-scan-inbox" está
 * suspendido por límites de la cuenta — probado en vivo 2026-12-25:
 * POST con llave → 502 write_failed. El buzón vive ahora en la tabla
 * bank_state del Supabase CRM (fila id='scan_inbox', RLS sin políticas,
 * solo service_role), el mismo patrón que la marca sync_request.
 * Sin compra nueva y sin tocar el documento de finanzas.
 * Higiene: nada dura más de 20 minutos ni se acumulan más de 3 fotos.
 *
 * POST {image: dataURL} con header x-scan-key → {ok:true}
 * GET → {pending:[{id, uploadedAt}]} (más vieja primero)
 * GET ?id=<uuid> → bytes de la foto (y se borra del buzón)
 */

const TABLE = "bank_state"
const ROW_ID = "scan_inbox"
const MAX_IMAGE_CHARS = 6_000_000
const MAX_AGE_MS = 20 * 60 * 1000
const MAX_KEEP = 3

type InboxPhoto = {
  id: string
  image: string
  contentType: string
  uploadedAt: string
}

type Admin = NonNullable<Awaited<ReturnType<typeof crmSupabaseAdminReady>>>

/** The iPhone shortcut may upload with its dedicated secret, but only the
 * configured CRM owner may list or consume screenshots from the inbox. */
async function requireInboxOwner() {
  const supabase = await crmSupabaseServer()
  if (!supabase) return { error: NextResponse.json({ error: "crm_not_configured" }, { status: 503 }) }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub || ""
  if (error || !/^[0-9a-f-]{36}$/i.test(userId)) {
    return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) }
  }
  const ownerId = process.env.CRM_WEBHOOK_OWNER_ID || process.env.CRM_PHONE_DISPATCH_OWNER_ID || process.env.CRM_OWNER_USER_ID || ""
  if (!/^[0-9a-f-]{36}$/i.test(ownerId)) {
    return { error: NextResponse.json({ error: "inbox_owner_not_configured" }, { status: 503 }) }
  }
  if (userId !== ownerId) {
    return { error: NextResponse.json({ error: "owner_only" }, { status: 403 }) }
  }
  return { userId }
}

function freshPhotos(photos: InboxPhoto[]): InboxPhoto[] {
  const now = Date.now()
  const sorted = [...photos]
    .filter((p) => p && typeof p.id === "string" && typeof p.image === "string")
    .sort((a, b) => new Date(a.uploadedAt).getTime() - new Date(b.uploadedAt).getTime())
    .filter((p) => now - new Date(p.uploadedAt).getTime() <= MAX_AGE_MS)
  return sorted.slice(Math.max(0, sorted.length - MAX_KEEP))
}

async function readPhotos(admin: Admin): Promise<InboxPhoto[] | null> {
  const { data, error } = await admin.from(TABLE).select("data").eq("id", ROW_ID).maybeSingle()
  if (error) return null
  const photos = (data?.data as { photos?: unknown } | null)?.photos
  return Array.isArray(photos) ? (photos as InboxPhoto[]) : []
}

async function writePhotos(admin: Admin, photos: InboxPhoto[]): Promise<boolean> {
  const now = new Date().toISOString()
  const { error } = await admin
    .from(TABLE)
    .upsert({ id: ROW_ID, data: { photos }, updated_at: now }, { onConflict: "id" })
  return !error
}

export async function POST(req: Request) {
  const key = req.headers.get("x-scan-key") || ""
  if (!process.env.SCAN_INBOX_KEY || key !== process.env.SCAN_INBOX_KEY) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }
  let body: any = null
  try {
    body = await req.json()
  } catch {}
  const image = String(body?.image || "")
  if (!image.startsWith("data:image/") || image.length > MAX_IMAGE_CHARS) {
    return NextResponse.json({ error: "invalid_image" }, { status: 400 })
  }
  const m = image.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i)
  if (!m) return NextResponse.json({ error: "invalid_image" }, { status: 400 })
  const admin = await crmSupabaseAdminReady()
  if (!admin) {
    return NextResponse.json({ error: "inbox_not_configured" }, { status: 503 })
  }
  const current = await readPhotos(admin)
  if (current === null) {
    return NextResponse.json({ error: "write_failed" }, { status: 502 })
  }
  const photo: InboxPhoto = {
    id: crypto.randomUUID(),
    image,
    contentType: m[1],
    uploadedAt: new Date().toISOString(),
  }
  const next = freshPhotos([...current, photo])
  if (!(await writePhotos(admin, next))) {
    return NextResponse.json({ error: "write_failed" }, { status: 502 })
  }
  return NextResponse.json({ ok: true })
}

export async function GET(req: Request) {
  const owner = await requireInboxOwner()
  if ("error" in owner) return owner.error

  const admin = await crmSupabaseAdminReady()
  if (!admin) {
    return NextResponse.json({ error: "inbox_not_configured" }, { status: 503 })
  }
  const id = String(new URL(req.url).searchParams.get("id") || "").trim()
  const current = await readPhotos(admin)
  if (current === null) {
    return NextResponse.json({ error: "read_failed" }, { status: 502 })
  }
  const fresh = freshPhotos(current)

  if (id) {
    if (!/^[a-f0-9-]{36}$/.test(id)) {
      return NextResponse.json({ error: "invalid_id" }, { status: 400 })
    }
    const photo = fresh.find((p) => p.id === id)
    if (!photo) {
      if (fresh.length !== current.length) await writePhotos(admin, fresh).catch(() => false)
      return NextResponse.json({ error: "not_found" }, { status: 404 })
    }
    const m = photo.image.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i)
    if (!m) return NextResponse.json({ error: "read_failed" }, { status: 502 })
    const bytes = Buffer.from(m[2], "base64")
    await writePhotos(admin, fresh.filter((p) => p.id !== id)).catch(() => false)
    return new Response(bytes, {
      headers: {
        "Content-Type": photo.contentType || m[1],
        "Content-Length": String(bytes.length),
        "Cache-Control": "no-store",
      },
    })
  }

  if (fresh.length !== current.length) await writePhotos(admin, fresh).catch(() => false)
  return NextResponse.json({
    pending: fresh.map((p) => ({ id: p.id, uploadedAt: p.uploadedAt })),
  })
}
