import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"

export const runtime = "nodejs"
export const maxDuration = 60

const MAX_IMAGES = 8
const MAX_IMAGE_BYTES = 6 * 1024 * 1024
const MAX_REQUEST_BYTES = 30 * 1024 * 1024
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"])
const TEXT_FIELDS = ["sourcePlatform","passengerName","passengerPhone","serviceDate","pickupTime","onlineBy","pickupAddress","stopAddress","dropoffAddress","distance","duration","reference","notes"] as const
const NUM_FIELDS = ["passengers","fare","tolls"] as const

function matchesSignature(bytes: Uint8Array, mime: string) {
  if (mime === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  if (mime === "image/png") return bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)
  if (mime === "image/webp") return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0,4)) === "RIFF" && String.fromCharCode(...bytes.slice(8,12)) === "WEBP"
  return false
}
function boundedText(value: unknown, max = 1000): string | null {
  if (value == null) return null
  if (typeof value !== "string") return null
  return value.trim().slice(0,max) || null
}
function cleanBooking(value: unknown, imageCount: number) {
  if (!value || typeof value !== "object") return null
  const source = value as Record<string,unknown>
  const booking: Record<string,unknown> = {}
  for (const field of TEXT_FIELDS) booking[field] = boundedText(source[field], field==="notes"?2000:1000)
  for (const field of NUM_FIELDS) {
    const n=source[field]
    booking[field]=typeof n==="number" && Number.isFinite(n) && n>=0 && n<=1000000 ? n : null
  }
  booking.missingFields=Array.isArray(source.missingFields)?source.missingFields.filter((x):x is string=>typeof x==="string").slice(0,30).map(x=>x.slice(0,120)):[]
  booking.uncertainFields=Array.isArray(source.uncertainFields)?source.uncertainFields.filter((x):x is string=>typeof x==="string").slice(0,30).map(x=>x.slice(0,120)):[]
  booking.imageIndices=Array.isArray(source.imageIndices)?source.imageIndices.filter((x):x is number=>Number.isInteger(x)&&x>=1&&x<=imageCount).slice(0,imageCount):[]
  return booking
}

export async function POST(req: Request) {
  const supabase = await crmSupabaseServer()
  if (!supabase) return NextResponse.json({ error: "crm_not_configured" }, { status: 503 })
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const key = process.env.GEMINI_API_KEY
  if (!key) return NextResponse.json({ error: "AI extraction is not configured" }, { status: 503 })

  let rawBody = ""
  try { rawBody = await req.text() } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }) }
  if (rawBody.length > MAX_REQUEST_BYTES) return NextResponse.json({ error: "request_too_large" }, { status: 413 })
  let body: { images?: { mimeType?: string; data?: string }[] }
  try { body = JSON.parse(rawBody) } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }) }
  const images = body.images
  if (!Array.isArray(images) || images.length < 1 || images.length > MAX_IMAGES)
    return NextResponse.json({ error: "upload_1_to_8_images" }, { status: 400 })

  const parts: Array<Record<string, unknown>> = [{
    text: `Extract transport bookings from screenshots. Screenshots may be Uber, Lyft or other dispatch apps, and multiple images may be complementary views of one booking or separate bookings. Return JSON only: { "bookings":[ { "sourcePlatform":string|null, "passengerName":string|null, "passengerPhone":string|null, "serviceDate":"YYYY-MM-DD"|null, "pickupTime":string|null, "onlineBy":string|null, "pickupAddress":string|null, "stopAddress":string|null, "dropoffAddress":string|null, "passengers":number|null, "fare":number|null, "tolls":number|null, "distance":string|null, "duration":string|null, "reference":string|null, "notes":string|null, "missingFields":string[], "uncertainFields":string[], "imageIndices":number[] } ] }. imageIndices are 1-based. Merge only when evidence supports the same booking. Do not invent values. Preserve units/currency in notes. Distinguish pickup time from Online by. Include uncertain/missing fields. Never create a booking or message.`
  }]
  for (const image of images) {
    if (!image || typeof image.data !== "string" || typeof image.mimeType !== "string" || !ALLOWED.has(image.mimeType))
      return NextResponse.json({ error: "Only JPEG, PNG and WebP images are supported." }, { status: 400 })
    const clean = image.data.replace(/^data:[^;]+;base64,/, "")
    if (!clean || !/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 !== 0)
      return NextResponse.json({ error: "invalid_image_data" }, { status: 400 })
    if (clean.length > Math.ceil(MAX_IMAGE_BYTES * 4 / 3))
      return NextResponse.json({ error: "image_too_large" }, { status: 413 })
    let bytes: Uint8Array
    try { bytes = Uint8Array.from(atob(clean),c=>c.charCodeAt(0)) } catch { return NextResponse.json({ error: "invalid_image_data" }, { status: 400 }) }
    if (bytes.length > MAX_IMAGE_BYTES || !matchesSignature(bytes,image.mimeType))
      return NextResponse.json({ error: "image_type_or_size_invalid" }, { status: 400 })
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
  let payload: unknown
  try { payload = await response.json() } catch { return NextResponse.json({ error: "invalid_provider_response" }, { status: 502 }) }
  const raw = (payload as any)?.candidates?.[0]?.content?.parts?.[0]?.text || ""
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed.bookings) || parsed.bookings.length > MAX_IMAGES) throw new Error("invalid")
    const bookings = parsed.bookings.map((b:unknown)=>cleanBooking(b,images.length)).filter(Boolean)
    return NextResponse.json({ ok: true, bookings })
  } catch {
    return NextResponse.json({ error: "invalid_extraction_response" }, { status: 502 })
  }
}
