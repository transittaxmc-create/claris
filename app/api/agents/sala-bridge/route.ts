import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { crmSupabaseAdminReady } from "@/lib/crm/supabase-admin"
import { extractSalaBridgeReplies } from "@/lib/crm/sala-bridge"
import { signAgentProvenance } from "@/lib/crm/agent-provenance"

export const runtime = "nodejs"

// §146: PUENTE GATEWAY → SALA. Devuelve las respuestas que la Amani
// real (chat principal, identidad «muse» del Agent Gateway) dejó para
// un hilo de la Sala, para que el workspace las importe con su nombre
// y color. Solo sesión del dueño, como /api/agents/status. La lectura
// de agent_messages va con el cliente privilegiado del servidor (la
// sesión del dueño no tiene política de lectura sobre esa tabla —
// gateway-feed lo comprobó); ninguna llave sale del servidor y la
// ruta no escribe nada. Sin respuestas o sin llave aceptada devuelve
// lista vacía con available:false — jamás inventa una respuesta.
export async function GET(req: Request) {
  const supabase = await crmSupabaseServer()
  if (!supabase) {
    return NextResponse.json({ available: false, reason: "crm_auth_not_configured", replies: [] })
  }
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) {
    return NextResponse.json({ error: "authentication_required" }, { status: 401 })
  }
  const threadId = new URL(req.url).searchParams.get("threadId") || ""
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(threadId)) {
    return NextResponse.json({ error: "invalid_thread_id" }, { status: 400 })
  }
  const admin = await crmSupabaseAdminReady()
  if (!admin) {
    return NextResponse.json({ available: false, reason: "gateway_admin_unavailable", replies: [] })
  }
  const { data: rows, error: readError } = await admin
    .from("agent_messages")
    .select("id, body, sent_at")
    .eq("recipient_agent_id", "muse")
    .order("sent_at", { ascending: false })
    .limit(100)
  if (readError) {
    console.error("[sala-bridge] read failed:", readError.code || readError.message)
    return NextResponse.json({ available: false, reason: "gateway_read_failed", replies: [] })
  }
  const extracted = extractSalaBridgeReplies(rows || [], threadId)
  // §227: cada respuesta de Amani importada lleva procedencia
  // firmada por el servidor; sin firma, el guardado del hilo en
  // nube se rechazaba entero y su respuesta no persistía.
  const secret = process.env.CRM_THREAD_SIGNING_SECRET
  const replies = extracted.map((reply) => ({
    ...reply,
    ...(secret ? { provenance: signAgentProvenance(secret, "muse", threadId, reply.text, "Amani") } : {}),
  }))
  return NextResponse.json({ available: true, replies })
}
