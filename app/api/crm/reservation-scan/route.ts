import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"

export const runtime = "nodejs"
export const maxDuration = 60

const MAX_IMAGES = 8
const MAX_IMAGE_BYTES = 6 * 1024 * 1024
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"])

export async function POST(req: Request) {
  const supabase = await crmSupabaseServer()
  if (!supabase) return NextResponse.json({ error: "crm_not_configured" }, { status: 503 })
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const key = process.env.GEMINI_API_KEY
  if (!key) return NextResponse.json({ error: "AI extraction is not configured" }, { status: 503 })

  let body: { images?: { mimeType?: string; data?: string }[] }
  let rawBody = ""
  try { rawBody = await req.text() } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }) }
  if (rawBody.length > 30 * 1024 * 1024) return NextResponse.json({ error: "request_too_large" }, { status: 413 })
  try { body = JSON.parse(rawBody) } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }) }
  const images = body.images
  if (!Array.isArray(images) || images.length < 1 || images.length > MAX_IMAGES)
    return NextResponse.json({ error: "upload_1_to_8_images" }, { status: 400 })

  const parts: Array<Record<string, unknown>> = [{
    text: `Extract transport bookings from these screenshots. The screenshots may be from Uber, Lyft, or other dispatch apps, and multiple images may be complementary screenshots of one booking or separate bookings. Return JSON only: { "bookings":[ { "sourcePlatform":string|null, "passengerName":string|null, "passengerPhone":string|null, "serviceDate":"YYYY-MM-DD"|null, "pickupTime":string|null, "onlineBy":string|null, "pickupAddress":string|null, "stopAddress":string|null, "dropoffAddress":string|null, "passengers":number|null, "fare":number|null, "tolls":number|null, "distance":string|null, "duration":string|null, "reference":string|null, "notes":string|null, "missingFields":string[], "uncertainFields":string[], "imageIndices":number[] } ] }. Use imageIndices as 1-based references. Merge images only when evidence supports the same booking; deduplicate complementary views. Do not invent or infer unsupported values. Preserve currency/units in notes if not representable. Distinguish pickup time from Online by. Include missing/ambiguous fields in arrays. Never create a booking or message.`
  }]
  for (const image of images) {
    if (!image || typeof image.data !== "string" || typeof image.mimeType !== "string" || !ALLOWED.has(image.mimeType))
      return NextResponse.json({ error: "Only JPEG, PNG and WebP images are supported." }, { status: 400 })
    const clean = image.data.replace(/^data:[^;]+;base64,/, "")
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 !== 0)
      return NextResponse.json({ error: "invalid_image_data" }, { status: 400 })
    if (clean.length > Math.ceil(MAX_IMAGE_BYTES * 4 / 3))
      return NextResponse.json({ error: "image_too_large" }, { status: 413 })
    parts.push({ inlineData: { mimeType: image.mimeType, data: clean } })
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 50000)
  let response: Response
  try {
    response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      signal: controller.signal,
      body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseMimeType: "application/json", temperature: 0.1 } })
    })
  } catch {
    return NextResponse.json({ error: "extraction_unavailable" }, { status: 502 })
  } finally { clearTimeout(timeout) }
  if (!response.ok) return NextResponse.json({ error: "AI_provider_error" }, { status: 502 })
  let payload: any
  try { payload = await response.json() } catch { return NextResponse.json({ error: "invalid_provider_response" }, { status: 502 }) }
  const raw = payload?.candidates?.[0]?.content?.parts?.[0]?.text || ""
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed.bookings) || parsed.bookings.length > MAX_IMAGES) throw new Error("invalid")
    return NextResponse.json({ ok: true, bookings: parsed.bookings })
  } catch {
    return NextResponse.json({ error: "invalid_extraction_response" }, { status: 502 })
  }
}
