// §248 (Miguel 2026-12-13 14:31 EST «más rápido. Bien rápido.
// Respuesta rápida» + lista punto 16): STREAMING SSE de primer
// texto. La Sala pide stream:true y /api/ai-chat responde
// text/event-stream: evento «working» al instante (<1s), eventos
// «token» con el texto parcial REAL del proveedor conforme llega
// (primer texto 1–2s donde el proveedor lo soporte), evento
// «status» honesto donde no hay streaming (Antigravity tarea async,
// Amani por Gateway) y evento «final» con el mismo JSON firmado de
// siempre. Sin stream:true la respuesta JSON no cambia.
//
// Parsers puros por formato de proveedor; el lector acumula el
// texto completo y llama onToken por delta. Si el proveedor
// contesta JSON en vez de SSE (algunos paquetes gratis ignoran
// stream), se cae al JSON sin inventar tokens.

export type SalaStreamEvent =
  | { type: "working"; provider: string; at: number }
  | { type: "status"; provider: string; text: string; at: number }
  | { type: "token"; provider: string; text: string; at: number }
  | { type: "final"; status: number; data: unknown }
  | { type: "error"; status: number; data: unknown }

export function encodeSalaStreamEvent(event: SalaStreamEvent): string {
  return "data: " + JSON.stringify(event) + "\n\n"
}

/** Delta de texto de un chunk SSE formato OpenAI (DeepSeek,
 *  ChatGPT, Grok, OpenRouter, paquetes gratis, Meta, custom). */
export function openAiDeltaFromChunk(chunk: unknown): { text: string; model: string } {
  const c = (chunk || {}) as Record<string, any>
  const delta = c.choices?.[0]?.delta
  const text = typeof delta?.content === "string" ? delta.content : ""
  return { text, model: typeof c.model === "string" ? c.model : "" }
}

/** Delta Anthropic Messages SSE: content_block_delta/text_delta. */
export function anthropicDeltaFromChunk(chunk: unknown): { text: string; model: string } {
  const c = (chunk || {}) as Record<string, any>
  const text =
    c.type === "content_block_delta" && c.delta?.type === "text_delta" && typeof c.delta.text === "string"
      ? c.delta.text
      : ""
  const model = typeof c.message?.model === "string" ? c.message.model : ""
  return { text, model }
}

/** Delta Cohere v2 SSE: message-delta con delta.message.content.text. */
export function cohereDeltaFromChunk(chunk: unknown): { text: string; model: string } {
  const c = (chunk || {}) as Record<string, any>
  const content = c.delta?.message?.content
  const text = typeof content?.text === "string" ? content.text : ""
  return { text, model: typeof c.model === "string" ? c.model : "" }
}

/** Delta Gemini streamGenerateContent?alt=sse: candidates parts. */
export function geminiDeltaFromChunk(chunk: unknown): { text: string; model: string } {
  const c = (chunk || {}) as Record<string, any>
  const parts = c.candidates?.[0]?.content?.parts
  const text = Array.isArray(parts) ? parts.map((p: any) => (typeof p?.text === "string" ? p.text : "")).join("") : ""
  return { text, model: typeof c.modelVersion === "string" ? c.modelVersion : "" }
}

export type DeltaParser = (chunk: unknown) => { text: string; model: string }

/** Lee un cuerpo SSE del proveedor, emite cada delta y devuelve el
 *  texto completo + modelo que firmó los chunks. Si el cuerpo no es
 *  SSE (JSON), devuelve null para que el llamador use su ruta JSON. */
export async function readProviderStream(
  response: Response,
  parse: DeltaParser,
  onToken: (text: string) => void,
): Promise<{ text: string; model: string } | null> {
  const contentType = response.headers.get("content-type") || ""
  if (!response.body || !contentType.includes("text/event-stream")) return null
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  let text = ""
  let model = ""
  const handleLine = (line: string) => {
    const trimmed = line.trim()
    if (!trimmed.startsWith("data:")) return
    const payload = trimmed.slice(5).trim()
    if (!payload || payload === "[DONE]") return
    try {
      const delta = parse(JSON.parse(payload))
      if (delta.model) model = delta.model
      if (delta.text) {
        text += delta.text
        onToken(delta.text)
      }
    } catch {
      // chunk parcial o keepalive: se ignora, nunca tumba el turno
    }
  }
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let idx = buffer.indexOf("\n")
    while (idx >= 0) {
      handleLine(buffer.slice(0, idx))
      buffer = buffer.slice(idx + 1)
      idx = buffer.indexOf("\n")
    }
  }
  if (buffer.trim()) handleLine(buffer)
  return { text, model }
}

/** Proveedores sin streaming de tokens: estado honesto visible,
 *  nunca silencio ni tokens fingidos. */
export const NO_STREAM_PROVIDERS: Record<string, string> = {
  antigravity: "Antigravity does not stream live text: it is a complete task in its sandbox; its signed result lands when it finishes.",
  muse: "Amani answers through the Agent Gateway: her signed reply lands in this thread when she sends it, no streaming.",
}
