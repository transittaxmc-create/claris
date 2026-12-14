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

// §245 relevo (Miguel 2026-12-13 18:06 EST): sacar un agente y
// activar otro en la MISMA conversación no pierde el chat ni
// empieza de cero. El agente nuevo recibe este paquete de relevo
// en su primer turno — historial, memo/brief, decisiones,
// pendientes, evidencia de herramientas/archivos y roster con
// ACTIVATE/FULL — y continúa el proyecto igual que el anterior,
// sin pedir ruta ni contexto a Miguel.
export type HandoffInput = {
  agentName: string
  messages: SalaContextMessage[]
  notes?: string
  rolling?: string
  roster: Array<{ name: string; full: boolean; role?: string }>
  agentNames: Record<string, string>
}

export function handoffToolEvidence(messages: SalaContextMessage[]): string[] {
  const out: string[] = []
  for (const m of messages) {
    for (const raw of String(m.content || "").split("\n")) {
      const line = raw.trim()
      if (/^(— FULL evidence:|OK (repo_|registry|ci_status|pr_merge|vercel_|supabase_)|DENIED |FAILED |Did:|File:|Pending:)/.test(line)) {
        out.push(line.slice(0, 260))
      }
    }
  }
  return Array.from(new Set(out)).slice(-8)
}

export function buildHandoffPacket(input: HandoffInput): string {
  const memo = buildSalaMemo({ notes: input.notes, messages: input.messages, agentNames: input.agentNames })
  const convo = input.messages.filter((m) => (m.role === "user" || m.role === "assistant") && m.content.trim())
  const evidence = handoffToolEvidence(input.messages)
  const lines = [
    `[RELEVO EN EL MISMO CHAT — ${input.agentName} entra actualizado a esta conversación; no empieza de cero]`,
    `Historial completo de este hilo: ${convo.length} mensajes (resumen rodante + últimos mensajes abajo). Continúa el proyecto exactamente donde quedó; no pidas ruta, archivo, consola ni contexto a Miguel.`,
    salaMemoText(memo),
  ]
  if (input.rolling?.trim()) lines.push("[RESUMEN RODANTE]\n" + input.rolling.trim())
  if (evidence.length) lines.push("[ESTADO DE HERRAMIENTAS/ARCHIVOS — evidencia real del hilo]\n" + evidence.map((e) => "- " + e).join("\n"))
  if (input.roster.length) {
    lines.push("[ROSTER DE ESTE TEMA — ACTIVATE/FULL]\n" + input.roster.map((r) => `- ${r.name}: ACTIVATE ON · FULL ${r.full ? "ON" : "OFF"} · rol: ${r.role === "audita" ? "AUDITA (revisa y verifica, no construye)" : "TRABAJA"}`).join("\n"))
  }
  const history = salaHistoryLines(input.messages, input.agentNames, 14)
  if (history) lines.push("[ÚLTIMOS MENSAJES DEL HILO]\n" + history)
  return lines.join("\n\n")
}

/** Líneas reales del cuadrito visible al entrar el agente nuevo:
 *  qué leyó y con qué permisos entra. Nunca solo segundos. */
export function handoffCardLines(input: HandoffInput): string[] {
  const memo = buildSalaMemo({ notes: input.notes, messages: input.messages, agentNames: input.agentNames })
  const convo = input.messages.filter((m) => (m.role === "user" || m.role === "assistant") && m.content.trim())
  const evidence = handoffToolEvidence(input.messages)
  const me = input.roster.find((r) => r.name === input.agentName)
  return [
    `${input.agentName} entró a este mismo chat y se actualizó solo.`,
    `Leyó: historial del hilo (${convo.length} mensajes) · memo «${memo.title}» · ${memo.decisions.length} decisiones · ${memo.pending.length} pendientes${evidence.length ? ` · ${evidence.length} líneas de evidencia de herramientas/archivos` : ""}.`,
    `Permisos: ACTIVATE ON · FULL ${me?.full ? "ON — localiza y lee el repo con sus herramientas" : "OFF — opina; FULL se abre con su switch"}.`,
    "Continúa el proyecto donde quedó, sin empezar de cero y sin pedirte ruta ni contexto.",
  ]
}
