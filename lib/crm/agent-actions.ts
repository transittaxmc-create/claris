/**
 * §150 — ACCIONES DE AGENTE EN LA SALA (orden de Miguel
 * 2026-12-10 ~08:02 EST): el agente con su switch de escritura
 * encendido puede añadir, modificar y corregir código de verdad.
 * El mecanismo es un bloque cercado en su respuesta:
 *
 *   ```copiloto-action
 *   {"action":"github_write_file","path":"lib/x.ts",
 *    "content":"<archivo completo>","message":"fix: ..."}
 *   ```
 *
 * Este módulo es puro (sin red): extrae y valida los bloques.
 * La ejecución vive en el servidor (service-keys), que verifica
 * switch maestro + participante + grant de escritura de ESE
 * agente antes de tocar GitHub. Sin grant, el bloque no se
 * ejecuta y la respuesta lo dice claro — nunca en silencio.
 */

export type AgentWriteAction = {
  action: "github_write_file"
  path: string
  content: string
  message: string
}

const MAX_CONTENT = 200_000
const MAX_ACTIONS = 12
const ALLOWED_PATH = /^(app|components|lib|docs|tests|public|supabase)\/[\w./-]+\.(ts|tsx|js|jsx|mjs|md|json|css|svg|txt|sql)$/

export function validWritePath(path: string): boolean {
  if (!path || path.includes("..") || path.startsWith("/") || path.includes("\\")) return false
  if (/\.env|secret|credential|\.pem$|\.key$/i.test(path)) return false
  return ALLOWED_PATH.test(path)
}

/** Extrae los bloques copiloto-action válidos y devuelve el texto
 *  visible sin ellos (Miguel lee palabras, no JSON). */
export function extractAgentActions(reply: string): { text: string; actions: AgentWriteAction[]; rejected: number; rejectedReasons: string[] } {
  const actions: AgentWriteAction[] = []
  let rejected = 0
  const rejectedReasons: string[] = []
  const text = String(reply || "").replace(/```copiloto-action\s*\n([\s\S]*?)```/g, (_m, body: string) => {
    try {
      const parsed = JSON.parse(body) as Record<string, unknown>
      const path = typeof parsed.path === "string" ? parsed.path.trim() : ""
      const content = typeof parsed.content === "string" ? parsed.content : ""
      const message = typeof parsed.message === "string" && parsed.message.trim()
        ? parsed.message.trim().slice(0, 200)
        : "Sala agent change (§150)"
      if (
        parsed.action === "github_write_file" &&
        validWritePath(path) &&
        content.length > 0 &&
        content.length <= MAX_CONTENT &&
        actions.length < MAX_ACTIONS
      ) {
        actions.push({ action: "github_write_file", path, content, message })
      } else {
        rejected++
        // §240: causa visible del bloque inválido, nunca un conteo mudo.
        rejectedReasons.push(
          parsed.action !== "github_write_file" ? `action inválida: ${String(parsed.action || "(sin action)")}`
          : !validWritePath(path) ? `ruta no permitida: ${path || "(sin ruta)"} (solo app/ components/ lib/ docs/ tests/ public/, sin secretos)`
          : content.length === 0 ? `contenido vacío en ${path}`
          : content.length > MAX_CONTENT ? `contenido demasiado grande en ${path} (${content.length} > ${MAX_CONTENT})`
          : `máximo ${MAX_ACTIONS} archivos por respuesta (${path} quedó fuera)`,
        )
      }
    } catch (e) {
      rejected++
      rejectedReasons.push(`JSON inválido en el bloque copiloto-action: ${e instanceof Error ? e.message : "no parsea"}`)
    }
    return ""
  })
  return { text: text.replace(/\n{3,}/g, "\n\n").trim(), actions, rejected, rejectedReasons }
}
