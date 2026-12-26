import { NextResponse } from "next/server"
import { signReservationScanResult } from "@/lib/crm/reservation-scan-token"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { matchesReservationImageSignature, parseReservationScanResponse } from "@/lib/crm/reservation-scan-validation"

export const runtime = "nodejs"
export const maxDuration = 60

const MAX_IMAGES = 8
const MAX_IMAGE_BYTES = 6 * 1024 * 1024
const MAX_REQUEST_BYTES = 30 * 1024 * 1024
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"])
export async function POST(req: Request) {
  const supabase = await crmSupabaseServer()
  if (!supabase) return NextResponse.json({ error: "crm_not_configured" }, { status: 503 })
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  // Prefer Gemini when configured; otherwise use the existing production DeepSeek
  // credential with its current multimodal Flash model. Never expose either key.
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || ""
  const deepseekKey = process.env.DEEPSEEK_API_KEY?.trim() || ""
  if (!geminiKey && !deepseekKey) return NextResponse.json({ error: "AI extraction is not configured" }, { status: 503 })

  let rawBody = ""
  try { rawBody = await req.text() } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }) }
  if (rawBody.length > MAX_REQUEST_BYTES) return NextResponse.json({ error: "request_too_large" }, { status: 413 })
  let body: { images?: { mimeType?: string; data?: string }[] }
  try { body = JSON.parse(rawBody) } catch { return NextResponse.json({ error: "invalid_body" }, { status: 400 }) }
  const images = body.images
  if (!Array.isArray(images) || images.length < 1 || images.length > MAX_IMAGES)
    return NextResponse.json({ error: "upload_1_to_8_images" }, { status: 400 })

  // Owner-scoped learning signal: only use platform/document labels that Miguel previously reviewed and linked.
  // Never feed passenger identity, phone, addresses, fares or other personal trip data back into the model.
  const reviewedExamplesResult = await supabase.from("crm_messages")
    .select("source_platform,extraction_reviewed")
    .eq("user_id", userId)
    .eq("source_type", "reservation_scan")
    .eq("source_review_state", "linked")
    .order("updated_at", { ascending: false })
    .limit(12)
  const classificationExamples = (reviewedExamplesResult.data || []).map((row: any) => {
    const reviewed = row.extraction_reviewed && typeof row.extraction_reviewed === "object" ? row.extraction_reviewed : {}
    return {
      sourcePlatform: String(row.source_platform || reviewed.sourcePlatform || "").slice(0, 80),
      documentType: String(reviewed.documentType || "").slice(0, 80),
    }
  }).filter((example: {sourcePlatform:string;documentType:string}) => example.sourcePlatform || example.documentType)

  const parts: Array<Record<string, unknown>> = [{
    text: `Act as a transport-document classifier and extractor. Previously owner-reviewed platform/document examples (classification only; not passenger or trip facts): ${JSON.stringify(classificationExamples)}. Use these examples as guidance, but always classify the current screenshot from its own visible evidence. First identify sourcePlatform from visible app branding/UI (Uber, Lyft, Empower, named medical transport broker, other named platform, or unknown) and documentType (trip_offer, trip_detail, voucher, dispatch_ticket, receipt, schedule, or other). Do not assume every image is Uber; use logos, labels, layout and wording. Set platformConfidence from 0 to 1 based only on visible evidence. Screenshots may be complementary views of one booking or separate bookings. Return JSON only: { "bookings":[ { "sourcePlatform":string|null, "documentType":string|null, "platformConfidence":number|null, "visibleDetails":[{"label":string,"value":string}], "passengerName":string|null, "passengerPhone":string|null, "serviceDate":"YYYY-MM-DD"|null, "pickupTime":string|null, "onlineBy":string|null, "bookingCreatedAt":string|null, "estimatedArrival":string|null, "pickupKind":"standard"|"airport"|null, "pickupAddress":string|null, "stopAddress":string|null, "dropoffAddress":string|null, "airport":string|null, "airline":string|null, "flightNumber":string|null, "flightDate":"YYYY-MM-DD"|null, "scheduledArrival":string|null, "terminal":string|null, "gate":string|null, "passengers":number|null, "luggageCount":number|null, "fare":number|null, "tolls":number|null, "tipAmount":number|null, "waitMinutes":number|null, "distance":string|null, "duration":string|null, "reference":string|null, "notes":string|null, "missingFields":string[], "uncertainFields":string[], "imageIndices":number[] } ] }. imageIndices are 1-based. Merge only when evidence supports the same booking. Do not invent values. Extract every visible booking field, including airport/flight, terminal/gate, passenger and luggage counts, fare, tolls, tip and wait. Also capture ALL other legible trip-related information not represented by a named field in visibleDetails as label/value pairs: driver pay, rider fare, surge, trip ID, pickup/dropoff instructions, voucher authorization, broker, appointment, member ID, mileage, duration, service level, special instructions, timestamps and itemized amounts. Do not silently discard visible text; preserve units and original wording if uncertain. sourcePlatform is the app/company, never the passenger. If passenger name or phone is not visible, return null and continue extracting. Set pickupKind to airport only when the pickup is explicitly an airport; an airport drop-off alone is not an airport pickup. For airport, return only the supported airport code JFK, LGA, EWR, ISP, BDL, HVN or HPN, otherwise null. Preserve units/currency in notes. Keep bookingCreatedAt, Online by, pickupTime, estimatedArrival and scheduledArrival as separate timestamps. Do not infer missing values. Include uncertain/missing fields. Never create a booking or message.`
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
    if (bytes.length > MAX_IMAGE_BYTES || !matchesReservationImageSignature(bytes,image.mimeType))
      return NextResponse.json({ error: "image_type_or_size_invalid" }, { status: 400 })
    parts.push({ inlineData: { mimeType: image.mimeType, data: clean } })
  }

  let response: Response | null = null
  let provider: "gemini" | "deepseek" | null = null
  let geminiFailureStatus: number | null = null

  // Each provider gets its own AbortController. A timeout from Gemini must
  // never poison the DeepSeek fallback request.
  const fetchWithTimeout = async (url: string, init: RequestInit, timeoutMs: number) => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), timeoutMs)
    try {
      return await fetch(url, { ...init, signal: controller.signal })
    } finally {
      clearTimeout(timeout)
    }
  }

  const requestGemini = async () => fetchWithTimeout(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
      body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseMimeType: "application/json", temperature: 0.1 } })
    },
    18000
  )

  const requestDeepSeek = async () => {
    const content = [
      { type: "text", text: String(parts[0].text || "") },
      ...parts.slice(1).map((part: any) => ({
        type: "image_url",
        image_url: { url: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`, detail: "original" }
      }))
    ]
    return fetchWithTimeout(
      "https://api.deepseek.com/chat/completions",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${deepseekKey}` },
        body: JSON.stringify({ model: "deepseek-flash", messages: [{ role: "user", content }], response_format: { type: "json_object" }, temperature: 0.1, max_tokens: 8192 })
      },
      30000
    )
  }

  if (geminiKey) {
    try {
      const geminiResponse = await requestGemini()
      if (geminiResponse.ok) { response = geminiResponse; provider = "gemini" }
      else geminiFailureStatus = geminiResponse.status
    } catch {
      // Network errors and timeouts should still allow the independent fallback.
    }
  }

  if (!response && deepseekKey) {
    try {
      const deepseekResponse = await requestDeepSeek()
      if (deepseekResponse.ok) { response = deepseekResponse; provider = "deepseek" }
      else return NextResponse.json({
        error: "vision_provider_rejected",
        provider: "deepseek",
        status: deepseekResponse.status,
        fallbackFrom: geminiKey ? "gemini" : null,
        fallbackStatus: geminiFailureStatus
      }, { status: 502 })
    } catch {
      return NextResponse.json({
        error: "vision_provider_unavailable",
        provider: "deepseek",
        fallbackFrom: geminiKey ? "gemini" : null,
        fallbackStatus: geminiFailureStatus
      }, { status: 502 })
    }
  }
  if (!response || !provider) return NextResponse.json({ error: "vision_provider_rejected", provider: geminiKey ? "gemini" : "none", status: 502 }, { status: 502 })
  let payload: unknown
  try { payload = await response.json() } catch { return NextResponse.json({ error: "invalid_provider_response" }, { status: 502 }) }
  const raw = provider === "gemini"
    ? (payload as any)?.candidates?.[0]?.content?.parts?.[0]?.text || ""
    : (payload as any)?.choices?.[0]?.message?.content || ""
  try {
    const bookings = parseReservationScanResponse(raw, images.length, MAX_IMAGES)
    const scanToken = signReservationScanResult(userId, bookings, provider === "gemini" ? geminiKey : deepseekKey)
    return NextResponse.json({ ok: true, bookings, scanToken })
  } catch {
    return NextResponse.json({ error: "invalid_extraction_response" }, { status: 502 })
  }
}
