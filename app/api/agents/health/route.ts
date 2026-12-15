import { NextResponse } from "next/server"
import { getBuiltInAgentKey, getCloudflareCredentials, resolveMetaRoutes, OPENROUTER_FREE_PACKAGE, ZAI_FREE_PACKAGE, GROQ_FREE_PACKAGE, CLOUDFLARE_FREE_PACKAGE, SILICONFLOW_FREE_PACKAGE, MISTRAL_FREE_PACKAGE, COHERE_PACKAGE, POLLINATIONS_FREE_PACKAGE, SCALEWAY_FREE_PACKAGE, ALIBABA_FREE_PACKAGE, REQUESTY_FREE_PACKAGE, VERCEL_GATEWAY_FREE_PACKAGE, NETMIND_PACKAGE, ANTIGRAVITY_AGENT_ID, ANTIGRAVITY_INTERACTIONS_ENDPOINT, type BuiltInAgentId } from "@/lib/crm/agent-keys"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 30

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
  // §246 punto 47: health generalizado — todo agente configurado
  // Y activo, petición corta, ms reales, modelo que contestó.
  // Sin llave o no activo: «No disponible — no probado», no se llama.
  if (body.provider !== "meta") {
    const provider = typeof body.provider === "string" ? body.provider : ""
    if (body.active !== true) return NextResponse.json({ provider, tested: false, state: "Not available — not tested", reason: "not_active", elapsedMs: 0 })
    if (provider === "muse") return NextResponse.json({ provider, tested: false, state: "Gateway — requires a signed acknowledgement in the thread", reason: "gateway_roundtrip_required", elapsedMs: 0 })
    // Providers with non-OpenAI protocols or account-specific endpoints are
    // probed through their real chat API, using a tiny owner-authorized ping.
    // No customer context is sent; keys remain server-side.
    if (provider === "gemini") {
      const apiKey = await getBuiltInAgentKey("gemini")
      if (!apiKey) return NextResponse.json({ provider, tested: false, reason: "not_configured", elapsedMs: 0 })
      try {
        const model = "gemini-3.5-flash-lite"
        const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
          method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          signal: AbortSignal.timeout(12000),
          body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Reply only: OK" }] }], generationConfig: { temperature: 0, maxOutputTokens: 8 } }),
        })
        const d: any = await r.json().catch(() => null)
        const reply = d?.candidates?.[0]?.content?.parts?.map((p: any) => typeof p?.text === "string" ? p.text : "").join("") || ""
        const ok = r.ok && !!reply.trim()
        return NextResponse.json({ provider, tested: true, ok, route: "gemini-direct", requestedModel: model, responseModel: model, elapsedMs: Date.now() - started, ...(ok ? {} : { error: r.ok ? "empty_response" : "HTTP " + r.status }) }, { status: ok ? 200 : 502 })
      } catch {
        return NextResponse.json({ provider, tested: true, ok: false, route: "gemini-direct", requestedModel: "gemini-3.5-flash-lite", responseModel: null, elapsedMs: Date.now() - started, error: "timeout_or_unreachable" }, { status: 502 })
      }
    }
    if (provider === "anthropic") {
      const apiKey = await getBuiltInAgentKey("anthropic")
      if (!apiKey) return NextResponse.json({ provider, tested: false, reason: "not_configured", elapsedMs: 0 })
      try {
        const model = "claude-sonnet-5-5"
        const r = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST", headers: { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
          signal: AbortSignal.timeout(12000),
          body: JSON.stringify({ model, max_tokens: 8, messages: [{ role: "user", content: "Reply only: OK" }] }),
        })
        const d: any = await r.json().catch(() => null)
        const reply = Array.isArray(d?.content) ? d.content.filter((b: any) => b?.type === "text").map((b: any) => b.text || "").join("") : ""
        const ok = r.ok && !!reply.trim()
        return NextResponse.json({ provider, tested: true, ok, route: "anthropic-direct", requestedModel: model, responseModel: d?.model || null, elapsedMs: Date.now() - started, ...(ok ? {} : { error: r.ok ? "empty_response" : "HTTP " + r.status }) }, { status: ok ? 200 : 502 })
      } catch {
        return NextResponse.json({ provider, tested: true, ok: false, route: "anthropic-direct", requestedModel: "claude-sonnet-5-5", responseModel: null, elapsedMs: Date.now() - started, error: "timeout_or_unreachable" }, { status: 502 })
      }
    }
    if (provider === "cohere") {
      const apiKey = await getBuiltInAgentKey("cohere")
      if (!apiKey) return NextResponse.json({ provider, tested: false, reason: "not_configured", elapsedMs: 0 })
      try {
        const model = COHERE_PACKAGE[0]?.id || "command-a-03-2025"
        const r = await fetch("https://api.cohere.com/v2/chat", {
          method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + apiKey },
          signal: AbortSignal.timeout(12000),
          body: JSON.stringify({ model, messages: [{ role: "user", content: "Reply only: OK" }], max_tokens: 8, temperature: 0 }),
        })
        const d: any = await r.json().catch(() => null)
        const reply = Array.isArray(d?.message?.content) ? d.message.content.filter((b: any) => b?.type === "text").map((b: any) => b.text || "").join("") : ""
        const ok = r.ok && !!reply.trim()
        return NextResponse.json({ provider, tested: true, ok, route: "cohere-v2", requestedModel: model, responseModel: d?.model || null, elapsedMs: Date.now() - started, ...(ok ? {} : { error: r.ok ? "empty_response" : "HTTP " + r.status }) }, { status: ok ? 200 : 502 })
      } catch {
        return NextResponse.json({ provider, tested: true, ok: false, route: "cohere-v2", requestedModel: COHERE_PACKAGE[0]?.id || null, responseModel: null, elapsedMs: Date.now() - started, error: "timeout_or_unreachable" }, { status: 502 })
      }
    }
    if (provider === "cloudflare") {
      const cf = await getCloudflareCredentials()
      if (!cf.apiToken || !cf.accountId) return NextResponse.json({ provider, tested: false, reason: "not_configured", elapsedMs: 0 })
      try {
        const model = CLOUDFLARE_FREE_PACKAGE[0]?.id || "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
        const r = await fetch("https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(cf.accountId) + "/ai/v1/chat/completions", {
          method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + cf.apiToken },
          signal: AbortSignal.timeout(12000),
          body: JSON.stringify({ model, messages: [{ role: "user", content: "Reply only: OK" }], max_tokens: 8, temperature: 0 }),
        })
        const d: any = await r.json().catch(() => null)
        const reply = d?.choices?.[0]?.message?.content
        const ok = r.ok && typeof reply === "string" && !!reply.trim()
        return NextResponse.json({ provider, tested: true, ok, route: "cloudflare-workers-ai", requestedModel: model, responseModel: d?.model || null, elapsedMs: Date.now() - started, ...(ok ? {} : { error: r.ok ? "empty_response" : "HTTP " + r.status }) }, { status: ok ? 200 : 502 })
      } catch {
        return NextResponse.json({ provider, tested: true, ok: false, route: "cloudflare-workers-ai", requestedModel: CLOUDFLARE_FREE_PACKAGE[0]?.id || null, responseModel: null, elapsedMs: Date.now() - started, error: "timeout_or_unreachable" }, { status: 502 })
      }
    }
    if (provider === "antigravity") {
      const apiKey = await getBuiltInAgentKey("gemini")
      if (!apiKey) return NextResponse.json({ provider, tested: false, reason: "gemini_key_not_configured", elapsedMs: 0 })
      try {
        const headers = { "Content-Type": "application/json", "x-goog-api-key": apiKey, "Api-Revision": "2026-05-20" }
        let r = await fetch(ANTIGRAVITY_INTERACTIONS_ENDPOINT, {
          method: "POST", headers, signal: AbortSignal.timeout(10000),
          body: JSON.stringify({ agent: ANTIGRAVITY_AGENT_ID, input: "Reply only: OK", environment: "remote", background: true }),
        })
        let d: any = await r.json().catch(() => null)
        if (!r.ok) return NextResponse.json({ provider, tested: true, ok: false, route: "gemini-interactions", requestedModel: ANTIGRAVITY_AGENT_ID, responseModel: null, elapsedMs: Date.now() - started, error: "HTTP " + r.status }, { status: 502 })
        const id = typeof d?.id === "string" ? d.id : ""
        const deadline = Date.now() + 9000
        while (id && d?.status !== "completed" && d?.status !== "failed" && Date.now() < deadline) {
          await new Promise((resolve) => setTimeout(resolve, 1500))
          r = await fetch(ANTIGRAVITY_INTERACTIONS_ENDPOINT + "/" + encodeURIComponent(id), { method: "GET", headers, signal: AbortSignal.timeout(5000) })
          if (!r.ok) break
          d = await r.json().catch(() => null)
        }
        const reply = typeof d?.output_text === "string" ? d.output_text : ""
        const ok = d?.status === "completed" && !!reply.trim()
        return NextResponse.json({ provider, tested: true, ok, route: "gemini-interactions", requestedModel: ANTIGRAVITY_AGENT_ID, responseModel: ok ? ANTIGRAVITY_AGENT_ID : null, elapsedMs: Date.now() - started, ...(ok ? {} : { error: d?.status === "failed" ? "interaction_failed" : "accepted_but_not_completed_within_health_window" }) }, { status: ok ? 200 : 502 })
      } catch {
        return NextResponse.json({ provider, tested: true, ok: false, route: "gemini-interactions", requestedModel: ANTIGRAVITY_AGENT_ID, responseModel: null, elapsedMs: Date.now() - started, error: "timeout_or_unreachable" }, { status: 502 })
      }
    }
    const ROUTES: Record<string, { keyId: BuiltInAgentId; endpoint: string; model: string }> = {
      deepseek: { keyId: "deepseek", endpoint: "https://api.deepseek.com", model: "deepseek-chat" },
      openai: { keyId: "openai", endpoint: "https://api.openai.com/v1", model: "gpt-4o-mini" },
      xai: { keyId: "xai", endpoint: "https://api.x.ai/v1", model: "grok-4" },
      openrouter: { keyId: "openrouter", endpoint: "https://openrouter.ai/api/v1", model: OPENROUTER_FREE_PACKAGE[0]?.id || "" },
      zai: { keyId: "zai", endpoint: "https://api.z.ai/api/paas/v4", model: ZAI_FREE_PACKAGE[0]?.id || "" },
      groq: { keyId: "groq", endpoint: "https://api.groq.com/openai/v1", model: GROQ_FREE_PACKAGE[0]?.id || "" },
      siliconflow: { keyId: "siliconflow", endpoint: "https://api.siliconflow.com/v1", model: SILICONFLOW_FREE_PACKAGE[0]?.id || "" },
      mistral: { keyId: "mistral", endpoint: "https://api.mistral.ai/v1", model: MISTRAL_FREE_PACKAGE[0]?.id || "" },
      pollinations: { keyId: "pollinations", endpoint: "https://gen.pollinations.ai/v1", model: POLLINATIONS_FREE_PACKAGE[0]?.id || "" },
      scaleway: { keyId: "scaleway", endpoint: "https://api.scaleway.ai/v1", model: SCALEWAY_FREE_PACKAGE[0]?.id || "" },
      alibaba: { keyId: "alibaba", endpoint: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1", model: ALIBABA_FREE_PACKAGE[0]?.id || "" },
      requesty: { keyId: "requesty", endpoint: "https://router.requesty.ai/v1", model: REQUESTY_FREE_PACKAGE[0]?.id || "" },
      "vercel-gateway": { keyId: "vercelGateway", endpoint: "https://ai-gateway.vercel.sh/v1", model: VERCEL_GATEWAY_FREE_PACKAGE[0]?.id || "" },
      netmind: { keyId: "netmind", endpoint: "https://api.netmind.ai/inference-api/openai/v1", model: NETMIND_PACKAGE[0]?.id || "" },
    }
    const route = ROUTES[provider]
    if (!route || !route.model) return NextResponse.json({ provider, tested: false, state: "Not available — not tested", reason: "unsupported_provider", elapsedMs: 0 })
    const apiKey = await getBuiltInAgentKey(route.keyId)
    if (!apiKey) return NextResponse.json({ provider, tested: false, state: "Not available — not tested", reason: "not_configured", elapsedMs: 0 })
    try {
      const r = await fetch(route.endpoint + "/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + apiKey },
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({ model: route.model, messages: [{ role: "user", content: "ping" }], max_tokens: 1 }),
      })
      const d: any = await r.json().catch(() => null)
      const reply = d?.choices?.[0]?.message?.content
      const ok = r.ok && typeof reply === "string" && !!reply.trim()
      return NextResponse.json({ provider, tested: true, ok, route: provider, requestedModel: route.model, responseModel: typeof d?.model === "string" ? d.model : null, elapsedMs: Date.now() - started, ...(ok ? {} : { error: r.ok ? "empty_response" : "HTTP " + r.status }) }, { status: ok ? 200 : 502 })
    } catch {
      return NextResponse.json({ provider, tested: true, ok: false, route: provider, requestedModel: route.model, responseModel: null, elapsedMs: Date.now() - started, error: "timeout_or_unreachable" }, { status: 502 })
    }
  }
  if (body.active !== true) {
    return NextResponse.json({ provider: "meta", tested: false, state: "Not available — not tested", reason: "not_active", elapsedMs: 0 })
  }
  const routes = await resolveMetaRoutes(body.metaModel === "strong")
  const resolved = routes[0]
  if (!resolved) {
    return NextResponse.json({ provider: "meta", tested: false, state: "Not available — not tested", reason: "not_configured", elapsedMs: 0 })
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
    if (!response.ok && response.status === 402 && routes[1]) {
      // §243: directo sin saldo (402) → probar la ruta declarada OpenRouter.
      const fb = routes[1]
      const r2 = await fetch(`${fb.endpoint}/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${fb.apiKey}` }, signal: AbortSignal.timeout(10000), body: JSON.stringify({ model: fb.model, messages: [{ role: "user", content: "Reply only: OK" }], temperature: 0, max_tokens: 16 }) })
      const t2 = await r2.text(); let d2: any = null; try { d2 = JSON.parse(t2) } catch {}
      const reply2 = d2?.choices?.[0]?.message?.content
      const ok2 = r2.ok && d2?.model === fb.model && typeof reply2 === "string" && reply2.trim().length > 0
      return NextResponse.json({ provider: "meta", tested: true, ok: ok2, route: fb.route, source: fb.source, requestedModel: fb.model, responseModel: typeof d2?.model === "string" ? d2.model : null, fallbackFrom: resolved.route, fallbackReason: "HTTP 402", elapsedMs: Date.now() - started, ...(ok2 ? {} : { error: `HTTP ${r2.status}` }) }, { status: ok2 ? 200 : 502 })
    }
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
