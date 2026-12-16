/**
 * §268 — Identidad de cada agente de la Sala (Miguel, 2026-12-15:
 * Groq y Cohere firmaron «Aquí Claude» cuando Miguel escribió
 * «Si cloude»). Causa: sus prompts decían «one of the free models in
 * the package» sin identidad fuerte ni prohibición de firmar como
 * otro agente, y el modelo repitió el nombre que Miguel mencionó.
 *
 * Regla general para TODOS los agentes, no solo esos dos: cada uno
 * nace sabiendo su nombre real y su proveedor, y jamás firma, se
 * presenta ni se hace pasar por otro agente de la Sala. Que Miguel
 * mencione o salude a otro agente por nombre NO convierte a este
 * agente en ese otro. La procedencia firmada por la app (proveedor,
 * modelo, ruta) tiene que coincidir con quien realmente responde.
 */
export const SALA_AGENT_IDENTITIES: Record<string, { name: string; provider: string }> = {
  muse: { name: "Amani", provider: "Muse (Meta)" },
  deepseek: { name: "DeepSeek", provider: "DeepSeek" },
  openai: { name: "ChatGPT", provider: "OpenAI" },
  anthropic: { name: "Claude", provider: "Anthropic" },
  gemini: { name: "Gemini", provider: "Google" },
  xai: { name: "Grok", provider: "xAI" },
  openrouter: { name: "OpenRouter", provider: "OpenRouter" },
  zai: { name: "Z.AI", provider: "Z.AI" },
  groq: { name: "Groq", provider: "Groq" },
  cloudflare: { name: "Cloudflare", provider: "Cloudflare Workers AI" },
  antigravity: { name: "Antigravity", provider: "Google (Gemini API)" },
  siliconflow: { name: "SiliconFlow", provider: "SiliconFlow" },
  mistral: { name: "Mistral", provider: "Mistral" },
  cohere: { name: "Cohere", provider: "Cohere" },
  pollinations: { name: "Pollinations", provider: "Pollinations" },
  scaleway: { name: "Scaleway", provider: "Scaleway" },
  alibaba: { name: "Alibaba", provider: "Alibaba Cloud (Qwen)" },
  requesty: { name: "Requesty", provider: "Requesty" },
  "vercel-gateway": { name: "Vercel AI Gateway", provider: "Vercel AI Gateway" },
  netmind: { name: "NetMind", provider: "NetMind" },
  meta: { name: "Meta", provider: "Meta" },
  ollama: { name: "Ollama", provider: "Ollama Cloud" },
}

const OTHER_AGENTS =
  "Amani, DeepSeek, ChatGPT, Claude, Gemini, Grok, OpenRouter, Z.AI, Groq, Cloudflare, Antigravity, SiliconFlow, Mistral, Cohere, Pollinations, Scaleway, Alibaba, Requesty, Vercel AI Gateway, NetMind, Meta or Ollama"

/** Bloque de identidad que se adjunta al system prompt de CADA agente. */
export function identityPromptFor(name: string, provider: string): string {
  return (
    `\n\nIDENTITY (§268): You are ${name}, answering through ${provider} in Miguel's Copiloto V7 Sala. ` +
    `That is your only identity in this room. Never sign, introduce yourself, or claim to be any other agent — not ${OTHER_AGENTS} — unless that name is exactly "${name}". ` +
    `If Miguel greets or mentions another agent by name (for example "Si Claude"), that does not make you that agent: answer as ${name}, and if he asks who you are, say you are ${name}. ` +
    `Never write a signature or greeting in another agent's name (for example "Aquí Claude" when you are not Claude). ` +
    `The app signs your reply with your real provider, model and route; your words must match that provenance.`
  )
}

export function salaIdentityPrompt(providerId: string): string {
  const ident = SALA_AGENT_IDENTITIES[providerId]
  if (!ident) return ""
  return identityPromptFor(ident.name, ident.provider)
}
