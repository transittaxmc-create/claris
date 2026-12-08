import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { parseContactsXlsx } from "@/lib/crm/contact-import-xlsx"
import { CONTACT_DOC_PROMPT, parseContactDocResponse } from "@/lib/crm/contact-doc"

/**
 * §125 — Puerta de lectura de documentos para la importación de
 * contactos (completa las fichas de la lista de clientes actuales).
 * Dos clases de documento:
 *   - kind "xlsx": un Excel de contactos; se lee en el servidor con
 *     el lector mínimo de contact-import-xlsx.ts (sin proveedor).
 *   - kind "doc": un PDF o una foto/screenshot de la lista; lo lee
 *     el MISMO proveedor de visión del escáner de reservas (Gemini
 *     con GEMINI_API_KEY) y su respuesta pasa por el parser con la
 *     lista blanca de contact-doc.ts — sin Social, jamás.
 * El CSV no pasa por aquí: se lee en el propio teléfono con el
 * mismo mapeo (lib/crm/contact-import.ts). Esta ruta SOLO extrae:
 * no crea ni toca ninguna ficha — el cruce y la aplicación viven
 * en la app, tras la confirmación de Miguel en la vista previa.
 */
export const runtime = "nodejs"
export const maxDuration = 60

const MAX_BYTES = 10 * 1024 * 1024
const DOC_MIMES = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"])

function decodeBase64(data: string): Uint8Array | null {
  const clean = String(data ?? "").replace(/^data:[^;]+;base64,/, "")
  if (!clean || !/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 !== 0) return null
  if (clean.length > Math.ceil(MAX_BYTES * 4 / 3)) return null
  try {
    const bytes = Uint8Array.from(atob(clean), (c) => c.charCodeAt(0))
    return bytes.length <= MAX_BYTES ? bytes : null
  } catch {
    return null
  }
}

export async function POST(req: Request) {
  const supabase = await crmSupabaseServer()
  if (!supabase) return NextResponse.json({ error: "crm_not_configured" }, { status: 503 })
  const { data: claims, error } = await supabase.auth.getClaims()
  const userId = (claims?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  let body: { kind?: string; mimeType?: string; data?: string }
  try { body = await req.json() } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }) }
  if (typeof body.data !== "string") return NextResponse.json({ error: "invalid_body" }, { status: 400 })
  const bytes = decodeBase64(body.data)
  if (!bytes) return NextResponse.json({ error: "file_too_large_or_invalid" }, { status: 400 })

  if (body.kind === "xlsx") {
    try {
      const contacts = parseContactsXlsx(bytes)
      return NextResponse.json({ ok: true, contacts })
    } catch {
      return NextResponse.json({ error: "xlsx_unreadable" }, { status: 400 })
    }
  }

  if (body.kind === "doc") {
    const mimeType = String(body.mimeType ?? "")
    if (!DOC_MIMES.has(mimeType))
      return NextResponse.json({ error: "unsupported_document_type" }, { status: 400 })
    const key = process.env.GEMINI_API_KEY
    if (!key) return NextResponse.json({ error: "AI extraction is not configured" }, { status: 503 })
    const clean = Buffer.from(bytes).toString("base64")
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 50000)
    let response: Response
    try {
      response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: CONTACT_DOC_PROMPT }, { inlineData: { mimeType, data: clean } }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.1 },
        }),
      })
    } catch {
      return NextResponse.json({ error: "extraction_unavailable" }, { status: 502 })
    } finally { clearTimeout(timeout) }
    if (!response.ok) return NextResponse.json({ error: "AI_provider_error" }, { status: 502 })
    let payload: unknown
    try { payload = await response.json() } catch { return NextResponse.json({ error: "invalid_provider_response" }, { status: 502 }) }
    const raw = (payload as any)?.candidates?.[0]?.content?.parts?.[0]?.text || ""
    try {
      const contacts = parseContactDocResponse(raw)
      return NextResponse.json({ ok: true, contacts })
    } catch {
      return NextResponse.json({ error: "invalid_extraction_response" }, { status: 502 })
    }
  }

  return NextResponse.json({ error: "invalid_kind" }, { status: 400 })
}
