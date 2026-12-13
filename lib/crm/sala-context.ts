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

// §232 (2026-12-13, Miguel: «Sí, hazlo así»): memo propio por tema.
// Determinista, del hilo real — nunca inventado: título del primer
// mensaje de Miguel, brief de sus notas, decisiones/pendientes de
// las líneas etiquetadas en las respuestas y últimos mensajes.
export type SalaMemo = { title: string; brief: string; decisions: string[]; pending: string[]; lastMessages: string[]; updatedAt: string; updatedBy: string; correction?: string }

export function buildSalaMemo(input: { title?: string; notes?: string; messages: SalaContextMessage[]; agentNames: Record<string, string>; correction?: string }): SalaMemo {
  const convo = input.messages.filter((m) => (m.role === "user" || m.role === "assistant") && m.content.trim())
  const firstUser = convo.find((m) => m.role === "user")
  const decisions: string[] = []
  const pending: string[] = []
  for (const m of convo) {
    for (const raw of m.content.split("\n")) {
      const line = raw.replace(/^[-*•\s]+/, "").trim()
      if (/^(decisi[oó]n|decided|acordado|aprobado)\s*[:：—-]/i.test(line)) decisions.push(line.slice(0, 220))
      else if (/^(pendiente|pending|falta|por hacer)\s*[:：—-]/i.test(line)) pending.push(line.slice(0, 220))
    }
  }
  return {
    title: (input.title || firstUser?.content || "Tema nuevo").trim().slice(0, 90),
    brief: (input.notes || firstUser?.content || "").trim().slice(0, 600),
    decisions: Array.from(new Set(decisions)).slice(-6),
    pending: Array.from(new Set(pending)).slice(-6),
    lastMessages: salaHistoryLines(convo, input.agentNames, 4).split("\n").filter(Boolean),
    updatedAt: "", // sin reloj en render: causaba hidratación React #418
    // §234: quién actualizó el memo = autor real del último intercambio
    // (el agente que trabajó, Antigravity incluido, o Miguel). Nunca inventado.
    updatedBy: (() => { const last = [...convo].reverse()[0]; if (!last) return "Sala (tema nuevo)"; return last.role === "user" ? "Miguel" : (last.agentName || input.agentNames[last.agentId || ""] || "Agente") })(),
    ...(input.correction?.trim() ? { correction: input.correction.trim().slice(0, 1000) } : {}),
  }
}

export function salaMemoText(memo: SalaMemo): string {
  const lines = ["[MEMO DEL TEMA — " + memo.title + "]"]
  if (memo.correction) lines.push("Corrección de Miguel (manda sobre el memo): " + memo.correction)
  if (memo.brief) lines.push("Brief: " + memo.brief)
  if (memo.decisions.length) lines.push("Decisiones:\n" + memo.decisions.map((d) => "- " + d).join("\n"))
  if (memo.pending.length) lines.push("Pendientes:\n" + memo.pending.map((d) => "- " + d).join("\n"))
  if (memo.lastMessages.length) lines.push("Últimos mensajes:\n" + memo.lastMessages.join("\n"))
  return lines.join("\n")
}
