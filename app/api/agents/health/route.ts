import { NextResponse } from "next/server"
import { resolveMetaRoute } from "@/lib/crm/agent-keys"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * §242 health-check de Meta: SOLO si Miguel lo tiene ACTIVATE
 * (active:true) y hay ruta configurada. Petición corta, sin brief,
 * sin contexto de cliente, llave solo servidor. Devuelve ruta,
 * modelo real y elapsedMs; no configurado/no activo no se llama.
 */
export async function POST(req: Request) {
  const started = Date.now()
  const supabase = await crmSupabaseServer()
  if (!supabase) return NextResponse.json({ error: "crm_auth_not_configured" }, { status: 503 })
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return NextResponse.json({ error: "authentication_required" }, { status: 401 })

  let body: Record<string, unknown> = {}
  try { body = (await req.json()) as Record<string, unknown> } catch {}
  if (body.provider !== "meta") return NextResponse.json({ error: "unsupported_provider" }, { status: 400 })
  if (body.active !== true) {
    return NextResponse.json({ provider: "meta", tested: false, state: "No disponible — no probado", reason: "not_active", elapsedMs: 0 })
  }
  const resolved = await resolveMetaRoute(body.metaModel === "strong")
  if (!resolved) {
    return NextResponse.json({ provider: "meta", tested: false, state: "No disponible — no probado", reason: "not_configured", elapsedMs: 0 })
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10000)
  try {
    const response = await fetch(`${resolved.endpoint}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${resolved.apiKey}` },
      signal: controller.signal,
      body: JSON.stringify({
        model: resolved.model,
        messages: [{ role: "user", content: "Reply only: OK" }],
        temperature: 0,
        max_tokens: 16,
      }),
    })
    const text = await response.text()
    let data: any = null
    try { data = JSON.parse(text) } catch {}
    const elapsedMs = Date.now() - started
    if (!response.ok) return NextResponse.json({ provider: "meta", tested: true, ok: false, route: resolved.route, source: resolved.source, requestedModel: resolved.model, responseModel: typeof data?.model === "string" ? data.model : null, elapsedMs, error: `HTTP ${response.status}` }, { status: 502 })
    if (!data) return NextResponse.json({ provider: "meta", tested: true, ok: false, route: resolved.route, source: resolved.source, requestedModel: resolved.model, responseModel: null, elapsedMs, error: "invalid_json" }, { status: 502 })
    const responseModel = typeof data.model === "string" ? data.model : null
    const reply = data?.choices?.[0]?.message?.content
    const ok = responseModel === resolved.model && typeof reply === "string" && reply.trim().length > 0
    return NextResponse.json({
      provider: "meta", tested: true, ok, route: resolved.route, source: resolved.source,
      requestedModel: resolved.model, responseModel, elapsedMs,
      ...(ok ? {} : { error: responseModel !== resolved.model ? "model_mismatch" : "empty_response" }),
    }, { status: ok ? 200 : 502 })
  } catch {
    return NextResponse.json({ provider: "meta", tested: true, ok: false, route: resolved.route, source: resolved.source, requestedModel: resolved.model, responseModel: null, elapsedMs: Date.now() - started, error: "timeout_or_unreachable" }, { status: 502 })
  } finally { clearTimeout(timer) }
}
