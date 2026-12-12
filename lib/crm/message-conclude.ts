// §196 (Miguel, 2026-12-11 19:33 EST, foto Samsung): el mensaje de
// Mrs. Shah (1:50 PM, hora de regreso 2:15) quedó APPROVED — NOT IN
// OUTBOX YET pidiendo «approve again», aunque Miguel YA respondió a
// mano y el viaje se completó. Su orden: concluirlo todo SIN mandar
// ningún mensaje. Debajo, el texto de prueba §152 seguía en bandeja.
//
// Causa raíz: la bandeja solo excluía descartados y pendientes
// atendidos; aprobado/enviado/saliente se quedaban para siempre y el
// botón Archive solo existía en pendientes. La aprobación se guardó
// en la nube (/messages/approve) pero el paso de cola no confirmó y
// el motivo (sendError) es campo del servidor que la sync ordinaria
// omite: el otro teléfono pinta aprobado sin cola y sin motivo.
//
// Función GENERAL: mensaje concluido sale de la bandeja y queda en
// la historia. Concluido = descartado/archivado, saliente ya enviado,
// entrante ya respondido (saliente posterior al mismo número, manual
// o de Copiloto), o entrante aprobado cuyo viaje ya se completó
// (messageAttended). Un aprobado sin cola y SIN respuesta registrada
// NO se encola solo a ciegas (podría duplicar una respuesta manual
// que el registro aún no bajó): la pantalla ofrece dos salidas
// claras, encolar una sola vez o concluir sin enviar.

export type ConcludableMessage = {
  id: string
  direction?: string
  status?: string
  sendState?: string
  sendVia?: string
  fromPhone?: string
  toPhone?: string
  createdAt?: string
  sentAt?: string
  body?: string
}

const digits = (v?: string) => String(v || "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "")
const at = (m: ConcludableMessage) => Date.parse(m.sentAt || m.createdAt || "") || 0

/** ¿Ya existe una respuesta enviada a este remitente después del entrante? */
export function answeredAfter(m: ConcludableMessage, all: ConcludableMessage[]): boolean {
  if (m.direction === "outbound") return false
  const phone = digits(m.fromPhone)
  if (!phone) return false
  const t0 = at(m)
  return all.some((o) =>
    o.id !== m.id &&
    o.direction === "outbound" &&
    digits(o.toPhone || o.fromPhone) === phone &&
    (o.status === "sent" || o.sendState === "sent" || o.sendVia === "phone_manual") &&
    at(o) >= t0,
  )
}

/**
 * Concluido = fuera de bandeja, dentro de la historia.
 * `attended` viene de messageAttended (agenda/reserva completada).
 */
export function isConcluded(
  m: ConcludableMessage,
  all: ConcludableMessage[],
  attended: string | null,
): boolean {
  if (m.status === "discarded") return true
  if (m.direction === "outbound") {
    // Saliente enviado (incluido texto de prueba) no ocupa bandeja.
    // Saliente en cola/enviando/fallido SÍ se queda: es trabajo vivo.
    return m.status === "sent" || m.sendState === "sent"
  }
  if (attended) return true
  if (answeredAfter(m, all)) return true
  // Aprobado y ya enviado por la ruta de respuesta: concluido.
  if (m.status === "sent" || m.sendState === "sent") return true
  return false
}

/** Aprobado que nunca entró a la cola y aún no tiene respuesta registrada. */
export function approvedWithoutOutbox(m: ConcludableMessage, all: ConcludableMessage[]): boolean {
  return (
    m.direction !== "outbound" &&
    m.status === "approved" &&
    !m.sendState &&
    !answeredAfter(m, all)
  )
}

/**
 * Nombre firmado en el propio texto («… mrs Shah» al final).
 * Solo firma corta al final, nunca inventa: sin firma, "".
 */
export function signedName(body?: string): string {
  const lines = String(body || "").trim().split(/\n+/).map((s) => s.trim()).filter(Boolean)
  const last = lines[lines.length - 1] || ""
  const m = /^(mrs?|miss|ms|dr)\.?\s+([a-záéíóúñ][a-záéíóúñ'-]*)$/i.exec(last)
  if (!m) return ""
  const title = m[1].toLowerCase() === "mrs" ? "Mrs." : m[1].toLowerCase() === "mr" ? "Mr." : m[1].toLowerCase() === "dr" ? "Dr." : m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()
  const name = m[2][0].toUpperCase() + m[2].slice(1)
  return `${title} ${name}`
}
