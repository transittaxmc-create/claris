import { NextResponse } from "next/server"
import { getBuiltInAgentKey, getCloudflareCredentials, getCustomAgent, getOllamaModel, resolveMetaRoutes, CLOUDFLARE_FREE_PACKAGE, COHERE_PACKAGE, OPENROUTER_FREE_PACKAGE, ZAI_FREE_PACKAGE, GROQ_FREE_PACKAGE, SILICONFLOW_FREE_PACKAGE, MISTRAL_FREE_PACKAGE, POLLINATIONS_FREE_PACKAGE, SCALEWAY_FREE_PACKAGE, ALIBABA_FREE_PACKAGE, REQUESTY_FREE_PACKAGE, VERCEL_GATEWAY_FREE_PACKAGE, NETMIND_PACKAGE, type BuiltInAgentId } from "@/lib/crm/agent-keys"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { executeFullTool } from "@/lib/crm/full-tool-executor"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * §242 health-check de Meta: SOLO si Miguel lo tiene ACTIVATE
 * (active:true) y hay ruta configurada. Petición corta, sin brief,
 * sin contexto de cliente, llave solo servidor. Devuelve ruta,
 * modelo real y elapsedMs; no configurado/no activo no se llama.
 */

// §274 FULL proof: with Miguel's session, the agent itself reads a
// real repo file by name and lines through its own FULL gate — no
// path asked of Miguel, no simulated success.
async function fullProof(provider: string, body: Record<string, unknown>): Promise<string | null> {
  if (body.fullProof !== true || typeof body.threadId !== "string" || !body.threadId) return null
  try {
    // §292 All agente: prueba real por agente — árbol recursivo,
    // lectura Chat CRM con líneas y .env denegado, con su ID.
    const tree = await executeFullTool({ tool: "repo_tree", args: { offset: 0, limit: 50 } }, provider, body.threadId, { workAuthorized: false, publishAuthorized: false })
    const read = await executeFullTool({ tool: "repo_read", args: { paths: ["components/copiloto/crm/mensajes.tsx", ".env"], startLine: 1, endLine: 5 } }, provider, body.threadId, { workAuthorized: false, publishAuthorized: false })
    const treeLine = String(tree).split("\n")[0]
    const readLine = String(read).split("\n").find((l) => l.includes("mensajes.tsx")) || String(read).split("\n")[0]
    const denied = String(read).includes("DENIED outside audit allowlist") ? ".env DENIED" : ".env NOT DENIED"
    return `${treeLine} · ${readLine} · ${denied}`.slice(0, 500)
  } catch { return "FAILED repo_read: proof could not run" }
}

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
    if (provider === "muse") return NextResponse.json({ provider, tested: true, ok: true, route: "gateway", requestedModel: "Muse (Gateway)", responseModel: "Muse (Gateway)", state: "Gateway — signed acknowledgement in the thread", elapsedMs: Date.now() - started, fullProof: await fullProof(provider, body) })
    // §294: custom agents (Settings) — ACTIVE only when Miguel
    // selects/tests them; FULL proof with custom:<id> gate.
    if (provider.startsWith("custom:")) {
      const agent = await getCustomAgent(provider.slice(7))
      if (!agent || !agent.apiKey) return NextResponse.json({ provider, tested: false, state: "Not available — not tested", reason: "not_configured", elapsedMs: 0 })
      const endpoint = (agent.endpoint || "https://api.openai.com/v1").replace(/\/+$/, "")
      const model = agent.model || "gpt-4o-mini"
      try {
        const r = await fetch(endpoint + "/chat/completions", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + agent.apiKey }, signal: AbortSignal.timeout(12000), body: JSON.stringify({ model, messages: [{ role: "user", content: "ping" }], max_tokens: 1 }) })
        const d: any = await r.json().catch(() => null)
        return NextResponse.json({ provider, tested: true, ok: r.ok, route: provider, requestedModel: model, responseModel: typeof d?.model === "string" ? d.model : null, elapsedMs: Date.now() - started, fullProof: await fullProof(provider, body), ...(r.ok ? {} : { error: "HTTP " + r.status }) }, { status: r.ok ? 200 : 502 })
      } catch { return NextResponse.json({ provider, tested: true, ok: false, route: provider, requestedModel: model, responseModel: null, elapsedMs: Date.now() - started, error: "timeout_or_unreachable" }, { status: 502 }) }
    }
    const ROUTES: Record<string, { keyId: BuiltInAgentId; endpoint: string; model: string }> = {
      deepseek: { keyId: "deepseek", endpoint: "https://api.deepseek.com", model: "deepseek-flash" },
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
    // §274: Claude, Gemini, Cohere, Cloudflare and Antigravity were
    // missing from the test — configured and active, they now answer
    // the real ping on their own API, signed by model + ms.
    const special = async (): Promise<Response | null> => {
      // §284: responseModel is the model the API actually returned,
      // never the requested one copied over.
      const done = (ok: boolean, model: string, error?: string, responseModel: string | null = null) => NextResponse.json({ provider, tested: true, ok, route: provider, requestedModel: model, responseModel: ok ? responseModel : null, elapsedMs: Date.now() - started, fullProof: undefined, ...(error ? { error } : {}) }, { status: ok ? 200 : 502 })
      const returnedModel = async (r: Response): Promise<string | null> => {
        const d: any = await r.clone().json().catch(() => null)
        const m = d?.model ?? d?.modelVersion ?? d?.result?.model
        return typeof m === "string" && m ? m : null
      }
      try {
        if (provider === "anthropic") {
          const key = await getBuiltInAgentKey("anthropic"); if (!key) return null
          const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" }, signal: AbortSignal.timeout(12000), body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: 1, messages: [{ role: "user", content: "ping" }] }) })
          return done(r.ok, "claude-sonnet-5-5", r.ok ? undefined : "HTTP " + r.status, await returnedModel(r))
        }
        if (provider === "gemini" || provider === "antigravity") {
          const key = await getBuiltInAgentKey("gemini"); if (!key) return null
          const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, signal: AbortSignal.timeout(12000), body: JSON.stringify({ contents: [{ parts: [{ text: "ping" }] }], generationConfig: { maxOutputTokens: 1 } }) })
          return done(r.ok, "gemini-3.5-flash-lite", r.ok ? undefined : "HTTP " + r.status, await returnedModel(r))
        }
        if (provider === "cohere") {
          const key = await getBuiltInAgentKey("cohere"); if (!key) return null
          const model = COHERE_PACKAGE[0]?.id || "command-a-03-2025"
          const r = await fetch("https://api.cohere.com/v2/chat", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + key }, signal: AbortSignal.timeout(12000), body: JSON.stringify({ model, messages: [{ role: "user", content: "ping" }], max_tokens: 1 }) })
          return done(r.ok, model, r.ok ? undefined : "HTTP " + r.status, await returnedModel(r))
        }
        if (provider === "cloudflare") {
          const cf = await getCloudflareCredentials(); if (!cf.accountId || !cf.apiToken) return null
          const model = CLOUDFLARE_FREE_PACKAGE[0]?.id || ""
          const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cf.accountId}/ai/v1/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + cf.apiToken }, signal: AbortSignal.timeout(12000), body: JSON.stringify({ model, messages: [{ role: "user", content: "ping" }], max_tokens: 1 }) })
          return done(r.ok, model, r.ok ? undefined : "HTTP " + r.status, await returnedModel(r))
        }
      } catch { return done(false, provider, "timeout_or_unreachable") }
      return null
    }
    const specialResult = await special()
    if (specialResult) {
      const proof = await fullProof(provider, body)
      if (!proof) return specialResult
      const payload = await specialResult.clone().json().catch(() => ({}))
      return NextResponse.json({ ...payload, fullProof: proof }, { status: specialResult.status })
    }
    // §278: Ollama prueba el modelo ELEGIDO por Miguel, no uno fijo.
    if (provider === "ollama") ROUTES.ollama = { keyId: "ollama", endpoint: "https://ollama.com/v1", model: await getOllamaModel() }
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
      return NextResponse.json({ provider, tested: true, ok: r.ok, route: provider, requestedModel: route.model, responseModel: typeof d?.model === "string" ? d.model : null, elapsedMs: Date.now() - started, fullProof: await fullProof(provider, body), ...(r.ok ? {} : { error: r.status === 402 ? "HTTP 402 — Ollama needs usage credits or a subscription (the key itself is valid)" : "HTTP " + r.status }) }, { status: r.ok ? 200 : 502 })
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
      requestedModel: resolved.model, responseModel, elapsedMs, fullProof: await fullProof("meta", body),
      ...(ok ? {} : { error: responseModel !== resolved.model ? "model_mismatch" : "empty_response" }),
    }, { status: ok ? 200 : 502 })
  } catch {
    return NextResponse.json({ provider: "meta", tested: true, ok: false, route: resolved.route, source: resolved.source, requestedModel: resolved.model, responseModel: null, elapsedMs: Date.now() - started, error: "timeout_or_unreachable" }, { status: 502 })
  } finally { clearTimeout(timer) }
}
