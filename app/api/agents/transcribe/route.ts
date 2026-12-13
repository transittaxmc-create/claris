import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { getBuiltInAgentKey } from "@/lib/crm/agent-keys"

export const runtime = "nodejs"

/** §234 micrófono de la Sala: respaldo cuando el navegador no trae
 *  SpeechRecognition (iPhone/PWA). Graba solo al tocar el micrófono;
 *  el audio se transcribe con la llave Gemini del servidor y NO se
 *  guarda. Sin llave = error honesto, nunca texto inventado. */
export async function POST(req: Request) {
  const supabase = await crmSupabaseServer()
  if (!supabase) return NextResponse.json({ error: "crm_auth_not_configured" }, { status: 503 })
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return NextResponse.json({ error: "authentication_required" }, { status: 401 })
  let body: { audio?: unknown; mimeType?: unknown }
  try { body = await req.json() } catch { return NextResponse.json({ error: "invalid_json" }, { status: 400 }) }
  const audio = typeof body.audio === "string" ? body.audio : ""
  const mimeType = typeof body.mimeType === "string" && /^audio\/[\w.+-]+$/.test(body.mimeType) ? body.mimeType : "audio/webm"
  if (!audio || audio.length > 8_000_000) return NextResponse.json({ error: "audio_missing_or_too_large" }, { status: 400 })
  const key = await getBuiltInAgentKey("gemini")
  if (!key) return NextResponse.json({ error: "gemini_key_missing_for_transcription" }, { status: 503 })
  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify({ contents: [{ role: "user", parts: [
        { text: "Transcribe this voice message exactly, in its original language (Spanish or English). Output only the transcription." },
        { inlineData: { mimeType, data: audio } },
      ] }] }),
    })
    if (!res.ok) return NextResponse.json({ error: "transcription_failed_" + res.status }, { status: 502 })
    const data = await res.json()
    const text = (data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("") || "").trim()
    if (!text) return NextResponse.json({ error: "transcription_empty" }, { status: 502 })
    return NextResponse.json({ text })
  } catch { return NextResponse.json({ error: "transcription_unreachable" }, { status: 502 }) }
}
