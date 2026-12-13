/**
 * §240 — INVENTARIO REAL DE AGENTES (orden de Miguel 2026-12-13
 * 12:25 EST: «al punto, resolver»).
 *
 * El problema: con FULL abierto, DeepSeek pidió a Miguel la ruta
 * del registro de agentes para no inventar IDs. Miguel no es el
 * mensajero de su propio código: el servidor encuentra y lee el
 * registro él mismo y le entrega al agente el inventario con IDs
 * reales y evidencia (archivo:línea). Este módulo es puro: extrae
 * id+nombre del registro real (components/copiloto/
 * agent-workspace.tsx, const AGENTS) y de GRANT_AGENTS
 * (lib/crm/agent-grants.ts), sin red, para que las pruebas lo
 * ejerciten con el contenido real de esos archivos.
 */

export type AgentInventoryRow = { id: string; name: string; evidence: string }

/** Rutas del registro real que el servidor lee él mismo. */
export const AGENT_REGISTRY_PATHS = [
  "components/copiloto/agent-workspace.tsx",
  "lib/crm/agent-grants.ts",
  "lib/crm/sala-expertise-routing.ts",
] as const

/** Extrae { id, name } de las filas del registro AGENTS con su
 *  línea exacta como evidencia. Sin filas = [] (nunca inventa). */
export function extractAgentInventory(registrySource: string, path: string): AgentInventoryRow[] {
  const rows: AgentInventoryRow[] = []
  const lines = String(registrySource || "").split("\n")
  lines.forEach((line, i) => {
    const m = line.match(/\{\s*id:\s*"([a-z0-9-]+)",\s*name:\s*"([^"]+)"/)
    if (m) rows.push({ id: m[1], name: m[2], evidence: `${path}:${i + 1}` })
  })
  return rows
}

/** IDs con grant FULL según GRANT_AGENTS (agent-grants.ts). */
export function extractGrantAgentIds(grantsSource: string): string[] {
  const block = String(grantsSource || "").match(/GRANT_AGENTS\s*=\s*new Set\(\[([\s\S]*?)\]\)/)
  if (!block) return []
  return [...block[1].matchAll(/"([a-z0-9-]+)"/g)].map((m) => m[1])
}

/** ¿El mensaje pide auditoría/inventario/registro de agentes o del
 *  código? Entonces el servidor lee el registro él mismo. */
export function isAgentAuditIntent(text: string): boolean {
  return /auditor[ií]a|inventario|registro de agentes|agent registry|audit/i.test(String(text || ""))
}

/** Bloque de contexto con el inventario real ya leído: el agente
 *  puebla su tabla con ESTOS IDs y evidencia; prohibido pedir la
 *  ruta a Miguel o entregar plantilla vacía como reporte. */
export function agentInventoryContext(rows: AgentInventoryRow[], grantIds: string[]): string {
  const table = rows
    .map((r) => `| ${r.id} | ${r.name} | ${grantIds.includes(r.id) ? "FULL grant-eligible" : "no grant row"} | ${r.evidence} |`)
    .join("\n")
  return (
    "AGENT REGISTRY — LIVE READ BY THE SERVER (you did NOT need to ask Miguel for any path; " +
    "the server found and read the real registry itself). Populate your audit table with THESE real IDs and evidence. " +
    "Never ask Miguel for a file path, never invent an ID, never return an empty template as a report. " +
    "An agent is OK only with evidence (test/log/file:line); without evidence mark SIN RESPUESTA, never OK.\n" +
    "| ID | Name | Grant | Evidence |\n|---|---|---|---|\n" + table
  )
}
