// §231 (2026-12-13): memoria real de la Sala. Miguel preguntó a
// ChatGPT por la conversación anterior y respondió que no sabía de
// qué tema hablaban: el hilo privado arrancaba vacío (sin brief del
// tema, sin resumen rodante y sin historial del tema padre) y el
// turno de equipo solo llevaba el resumen — que podía estar vacío.
// Este bloque es el contexto que TODO agente recibe en cada turno:
// brief fijado + notas del tema + resumen rodante (del hilo y del
// tema padre) + historial reciente relevante, etiquetado por autor.
export type SalaContextMessage = {
  role: string
  content: string
  agentId?: string
  agentName?: string
}

export function salaHistoryLines(messages: SalaContextMessage[], agentNames: Record<string, string>, limit = 14): string {
  return messages
    .filter((m) => (m.role === "user" || m.role === "assistant") && m.content.trim())
    .slice(-limit)
    .map((m) => (m.role === "user" ? "Miguel" : (m.agentName || agentNames[m.agentId || ""] || "Agente")) + ": " + m.content.trim().slice(0, 900))
    .join("\n")
}

export function buildSalaContextBlock(input: {
  brief: string
  notes?: string
  rolling?: string
  teamRolling?: string
  history?: string
  teamHistory?: string
}): string {
  const parts: string[] = ["[CONTEXTO REAL DE ESTE TEMA — es tu memoria de la conversación; úsala y no digas que no sabes de qué se habla si está aquí]"]
  if (input.brief.trim()) parts.push("[BRIEF FIJADO]\n" + input.brief.trim())
  if (input.notes?.trim()) parts.push("[NOTAS DEL TEMA]\n" + input.notes.trim())
  const rolling = (input.rolling || "").trim()
  const teamRolling = (input.teamRolling || "").trim()
  if (teamRolling && teamRolling !== rolling) parts.push("[RESUMEN DEL TEMA PADRE]\n" + teamRolling)
  if (rolling) parts.push("[RESUMEN RODANTE DE ESTA CONVERSACIÓN]\n" + rolling)
  if (input.teamHistory?.trim()) parts.push("[HISTORIAL RECIENTE DEL TEMA — antes de pasar a este chat]\n" + input.teamHistory.trim())
  if (input.history?.trim()) parts.push("[HISTORIAL RECIENTE DE ESTA CONVERSACIÓN]\n" + input.history.trim())
  return parts.join("\n\n")
}
