import { NextResponse } from "next/server"
import { getCrmSession } from "@/lib/crm/square"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { getBuiltInAgentKey } from "@/lib/crm/agent-keys"
import { CRM_MESSAGE_MEDIA_BUCKET } from "@/lib/crm/message-media"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * §175 (Miguel 2026-12-11 12:06–12:07 EST): la sugerencia de bandeja
 * es un mensaje PROPIO al mensaje que hay que retornar — nada
 * genérico. Este endpoint lee el mensaje real (texto, hilo reciente
 * del mismo contacto/carril, cliente y reserva enlazada) y, si es un
 * audio con bytes en storage privado, lo transcribe con Gemini y
 * compone la respuesta desde la transcripción. Si el audio no llegó
 * a storage (storage_status failed, medido en los audios 8109), lo
 * dice honesto: transcript=null, sin inventar contenido.
 * Nada se envía: solo devuelve el borrador para que Miguel edite y
 * apruebe en la hoja de siempre.
 */
export async function POST(req: Request) {
  const session = await getCrmSession()
  if (!session) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 })
  const { messageId } = (await req.json().catch(() => ({}))) as { messageId?: string }
  if (!messageId) return NextResponse.json({ ok: false, error: "message_id_required" }, { status: 400 })

  const { data: m } = await session.supabase.from("crm_messages").select("*")
    .eq("id", messageId).eq("user_id", session.userId).maybeSingle()
  if (!m) return NextResponse.json({ ok: false, error: "message_not_found" }, { status: 404 })

  const phone = m.direction === "outbound" ? m.to_phone : m.from_phone
  const { data: thread } = await session.supabase.from("crm_messages")
    .select("direction,body,created_at,from_name")
    .eq("user_id", session.userId).eq("lane", m.lane)
    .or(`from_phone.eq.${phone},to_phone.eq.${phone}`)
    .order("created_at", { ascending: false }).limit(8)
  const threadText = (thread || []).reverse()
    .map((t: any) => `${t.direction === "outbound" ? "Miguel" : (t.from_name || "Cliente")}: ${t.body || ""}`)
    .join("\n")

  let clientName = ""
  if (m.client_id) {
    const { data: c } = await session.supabase.from("crm_clients").select("name,phone")
      .eq("id", m.client_id).eq("user_id", session.userId).maybeSingle()
    clientName = c?.name || ""
  }
  let reservationText = ""
  if (m.reservation_id) {
    const { data: r } = await session.supabase.from("crm_reservations")
      .select("service_date,pickup_time,pickup_address,dropoff_address,status,fare")
      .eq("id", m.reservation_id).eq("user_id", session.userId).maybeSingle()
    if (r) reservationText = JSON.stringify(r)
  }

  const media = Array.isArray(m.media) ? m.media : []
  const audio = media.find((x: any) => String(x?.type || "").startsWith("audio") || String(x?.mime_type || "").startsWith("audio/"))
  const geminiKey = await getBuiltInAgentKey("gemini").catch(() => "")
  let transcript: string | null = null
  let audioNote = ""
  if (audio) {
    if (audio.storage_status === "stored" && audio.storage_path && geminiKey) {
      try {
        const admin = crmSupabaseAdmin()
        const { data: file } = admin ? await admin.storage.from(CRM_MESSAGE_MEDIA_BUCKET).download(String(audio.storage_path)) : { data: null }
        if (file && file.size > 0 && file.size < 15_000_000) {
          const b64 = Buffer.from(await file.arrayBuffer()).toString("base64")
          const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
            signal: AbortSignal.timeout(25000),
            body: JSON.stringify({ contents: [{ role: "user", parts: [
              { text: "Transcribe this voice message exactly, in its original language. Output only the transcription." },
              { inlineData: { mimeType: String(audio.mime_type || "audio/ogg"), data: b64 } },
            ] }], generationConfig: { temperature: 0 } }),
          })
          if (res.ok) {
            const data = await res.json()
            transcript = (data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("") || "").trim() || null
          }
        }
      } catch { /* honesto abajo */ }
    }
    if (!transcript) audioNote = "audio_not_transcribable"
  }

  const content = transcript || m.body || ""
  const isPlaceholder = /^\[(audio|image|video|document|sticker|revoke)\]$/i.test(String(content).trim())
    || /^\[WhatsApp \w+ message\]$/i.test(String(content).trim())
  // §193 (Miguel 2026-12-11 16:46 EST): sin cuerpo no hay sugerencia
  // inventada — antes un body vacío llegaba al prompt como
  // «Their message: » y la IA podía componer una respuesta genérica
  // a un mensaje que nadie leyó. Sin contenido: draft null honesto.
  if (!geminiKey || isPlaceholder || !String(content).trim()) {
    return NextResponse.json({ ok: true, draft: null, transcript, audioNote, reason: !geminiKey ? "no_ai_key" : "no_content" })
  }

  const prompt = [
    "You write ONE suggested reply for Miguel Cabrera (Island City Transit / Brakha Group Tax Services) to send to his client. Miguel will edit and approve it; nothing sends automatically.",
    "Rules: reply in the CLIENT'S language (the language of their message). Answer THEIR actual message specifically — what they asked, said or sent. Never a generic thanks/received/how-can-I-help if that does not answer them. Short, warm, professional. Sign only: Miguel. Do not invent prices, dates, documents or facts not in the context. If they ask something you cannot answer from context, say Miguel will confirm that specific thing right here.",
    clientName ? `Client file name: ${clientName}` : "",
    reservationText ? `Linked reservation: ${reservationText}` : "",
    threadText ? `Recent thread:\n${threadText}` : "",
    transcript ? `Their voice message, transcribed: ${transcript}` : `Their message: ${content}`,
    "Output only the reply text.",
  ].filter(Boolean).join("\n\n")

  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 0.4, maxOutputTokens: 400 } }),
    })
    if (!res.ok) return NextResponse.json({ ok: true, draft: null, transcript, audioNote, reason: "ai_http_" + res.status })
    const data = await res.json()
    const draft = (data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("") || "").trim()
    return NextResponse.json({ ok: true, draft: draft || null, transcript, audioNote })
  } catch {
    return NextResponse.json({ ok: true, draft: null, transcript, audioNote, reason: "ai_timeout" })
  }
}
