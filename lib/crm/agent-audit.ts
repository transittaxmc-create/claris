/**
 * §233 — REGISTRO DE AUDITORÍA DE AGENTES (orden de Miguel
 * 2026-12-12: acceso claro, sin tapadera; cada agente con su
 * switch y constancia de qué hizo).
 *
 * Lógica pura: cada acción de servicio de un agente en la Sala
 * (subir código, intento denegado por switch apagado, lectura en
 * vivo) deja una entrada { at, agent, kind, text } en el campo
 * reservado `agentAudit` del jsonb del vehículo en crm_settings.
 * Miguel lo ve en la Sala → Access → «Who did what». Nunca lleva
 * llaves ni secretos: solo agente, acción y resultado.
 */

export type AgentAuditKind = "upload" | "denied" | "read" | "failed"

export type AgentAuditEntry = {
  at: string
  agent: string
  kind: AgentAuditKind
  text: string
}

const KINDS = new Set(["upload", "denied", "read", "failed"])
export const AGENT_AUDIT_CAP = 200

export function sanitizeAgentAudit(raw: unknown): AgentAuditEntry[] {
  if (!Array.isArray(raw)) return []
  const out: AgentAuditEntry[] = []
  for (const e of raw as Array<Record<string, unknown>>) {
    if (!e || typeof e !== "object") continue
    const at = typeof e.at === "string" ? e.at : ""
    const agent = typeof e.agent === "string" ? e.agent.trim().slice(0, 40) : ""
    const kind = typeof e.kind === "string" && KINDS.has(e.kind) ? (e.kind as AgentAuditKind) : null
    const text = typeof e.text === "string" ? e.text.trim().slice(0, 300) : ""
    if (!agent || !kind || !text) continue
    out.push({ at, agent, kind, text })
  }
  out.sort((a, b) => (a.at || "").localeCompare(b.at || ""))
  return out.slice(-AGENT_AUDIT_CAP)
}

/** Añade entradas nuevas y devuelve la lista recortada al tope,
 *  en orden de llegada. Nunca muta la lista recibida. */
export function appendAgentAudit(
  current: unknown,
  entries: AgentAuditEntry[],
): AgentAuditEntry[] {
  return sanitizeAgentAudit([...sanitizeAgentAudit(current), ...entries])
}
