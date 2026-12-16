export type RoutingMode = "manual" | "automatic" | "collaborative"
export type ExpertiseMap = Partial<Record<string, string>>

// Suggested starting profiles; the owner can edit every specialty in the Sala.
export const DEFAULT_SPECIALTIES: ExpertiseMap = {
  muse: "coordination, synthesis, verification, follow-up, task delegation, coordinación, síntesis, verificación, seguimiento",
  deepseek: "programming, code, engineering, debugging, tests, APIs, backend, database, programación, código, ingeniería, depuración, pruebas, base de datos",
  openai: "architecture, planning, analysis, reasoning, CRM workflows, requirements, coordination, arquitectura, planificación, análisis, razonamiento, requisitos",
  anthropic: "product design, UI, UX, visual design, writing, user flows, accessibility, diseño, interfaz, experiencia de usuario, redacción, accesibilidad",
  gemini: "research, documents, PDFs, images, accounting, tax analysis, data extraction, investigación, documentos, imágenes, contabilidad, impuestos, extracción de datos",
  xai: "security, adversarial review, risk, edge cases, critique, verification, seguridad, auditoría, riesgos, casos límite, crítica",
  openrouter: "model comparison, AI model selection, provider research, cost comparison",
  zai: "reasoning, document analysis, structured extraction",
  groq: "fast answers, summarization, classification, quick research",
  cloudflare: "infrastructure, networking, edge computing, deployment architecture, infraestructura, redes, computación perimetral, arquitectura de despliegue",
  antigravity: "autonomous coding tasks, repository implementation, multi-step engineering",
  siliconflow: "machine learning, model inference, AI performance, technical research",
  mistral: "code generation, multilingual writing, technical documentation",
  cohere: "enterprise search, retrieval, embeddings, classification, knowledge bases",
  pollinations: "image generation, visual concepts, creative exploration, generación de imágenes, conceptos visuales, creatividad",
  scaleway: "cloud infrastructure, hosting, servers, deployment operations",
  alibaba: "multilingual research, data analysis, Qwen models",
  requesty: "AI routing, provider selection, model gateway, cost optimization",
  "vercel-gateway": "AI gateway, model routing, Vercel deployment integration",
  netmind: "AI inference, model evaluation, performance benchmarking",
  meta: "Meta AI, Muse Ember, Muse Spark, fast execution, multimodal analysis, Meta, ejecución rápida",
  ollama: "Ollama Cloud, open models, DeepSeek V4.1 Flash, model choice, modelos abiertos",
}

function normalize(value: string): string {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9+#. -]/g, " ").replace(/\s+/g, " ").trim()
}

export function routeSpecialists<T extends string>(
  prompt: string,
  expertise: ExpertiseMap,
  eligible: T[],
  mode: Exclude<RoutingMode, "manual">,
  coordinator: string,
): T[] {
  if (!eligible.length) return []
  const text = normalize(prompt)
  const scored = eligible.map((id, index) => {
    const terms = (expertise[id] || "").split(/[,;\n]/).map(normalize).filter((term) => term.length >= 3)
    let score = 0
    for (const term of terms) if (text.includes(term)) score += term.includes(" ") ? 4 : 2
    if (id === coordinator && score > 0) score += 0.25
    return { id, score, index }
  }).sort((a, b) => b.score - a.score || a.index - b.index)
  const matched = scored.filter((item) => item.score > 0)
  if (!matched.length) {
    const fallback = scored.find((item) => item.id === coordinator) || scored[0]
    return fallback ? [fallback.id] : []
  }
  return (mode === "collaborative" ? matched.slice(0, 3) : matched.slice(0, 1)).map((item) => item.id)
}

/** §228 (Miguel 2026-12-13 09:08–09:10 EST): puntaje de
 *  especialidad por agente para el aviso inteligente — si el
 *  agente activado no es el especialista, la Sala lo dice y ofrece
 *  activar al especialista. No cambia el enrutamiento existente. */
export function scoreSpecialists<T extends string>(
  prompt: string,
  expertise: ExpertiseMap,
  ids: T[],
): Array<{ id: T; score: number }> {
  const text = normalize(prompt)
  return ids.map((id) => {
    const terms = (expertise[id] || "").split(/[,;\n]/).map(normalize).filter((term) => term.length >= 3)
    let score = 0
    for (const term of terms) if (text.includes(term)) score += term.includes(" ") ? 4 : 2
    return { id, score }
  }).sort((a, b) => b.score - a.score)
}
