/**
 * CASA DE LAS CONVERSACIONES + MERGE AL ABRIR LA CUENTA (decisión
 * de Miguel, 2026-12-01 ~20:28 EST):
 *
 *  - Los mensajes de un viaje viven en la conversación de ESE viaje
 *    si la persona NO es cliente (la reserva y sus mensajes quedan
 *    sin clientId: su casa es el viaje).
 *  - Si el cliente tiene cuenta (su ficha ACT), los mensajes viven
 *    en su RÉCORD (clientId puesto: la ficha lista sus reservas y
 *    sus mensajes, y ahí se quedan).
 *  - Si la cuenta se abre DESPUÉS — la persona ya viajó o escribió
 *    sin ser cliente —, al crearla el sistema junta por NOMBRE +
 *    TELÉFONO todos los viajes anteriores de esa persona y todos
 *    sus mensajes, y los mete en el historial de la cuenta nueva.
 *    Constancia completa: ningún viaje ni mensaje anterior se
 *    queda fuera del récord cuando la cuenta nace.
 *
 * Este módulo es el PLAN puro de esa junta (lo ejercita
 * scripts/_test-crm-account-merge.mjs); aplicarlo es trabajo de
 * crm-screen.tsx en los momentos en que una cuenta nace: ficha
 * nueva (findOrCreateClient / formulario de cliente) y asignación
 * del número ACT (assignAccountNumber).
 *
 * Reglas de la junta — las mismas guardas de identidad del CRM:
 *  - SOLO se recoge lo que no tiene dueño: clientId vacío. Lo que
 *    ya pertenece a OTRA ficha jamás se toca ni se roba.
 *  - Match por teléfono: phoneKey igual en ambos lados (la regla
 *    de siempre: 11 dígitos con 1 inicial se comparan sin el 1).
 *  - Guarda de identidad (caso Mr. Shah / Margaret Sullivan,
 *    2026-11-30): si el nombre del récord es CLARAMENTE otra
 *    persona que el de la ficha, el match por teléfono NO procede.
 *  - Sin teléfono comparable, manda el nombre EXACTO completo
 *    (mismos tokens tras normalizar, ≥2 tokens): un nombre suelto
 *    no identifica a nadie.
 *  - Los mensajes amarrados a una reserva que entra en la junta
 *    SIGUEN a su reserva aunque su fromPhone no empareje (los
 *    salientes llevan el teléfono de Miguel o vacío): la
 *    conversación del viaje entra entera al récord.
 */
import { namesClearlyDifferent, nameTokensOf, phoneKeyOf } from "./message-info"

export type MergeClientLike = { id: string; name?: string; phone?: string }
export type MergeReservationLike = { id: string; clientId?: string; passengerName?: string; passengerPhone?: string }
export type MergeMessageLike = { id: string; clientId?: string; reservationId?: string; fromName?: string; fromPhone?: string }

export type HistoryMergePlan = {
  reservationIds: string[]
  messageIds: string[]
}

const sameFullName = (a: unknown, b: unknown): boolean => {
  const ta = nameTokensOf(a)
  const tb = nameTokensOf(b)
  if (ta.length < 2 || ta.length !== tb.length) return false
  return ta.every((t, i) => t === tb[i])
}

/** ¿Este nombre+teléfono suelto es ESTA persona de la ficha? */
function isSamePerson(
  client: MergeClientLike,
  otherName: unknown,
  otherPhone: unknown,
): boolean {
  const clientKey = phoneKeyOf(client.phone)
  const otherKey = phoneKeyOf(otherPhone)
  if (clientKey && otherKey) {
    if (clientKey !== otherKey) return false
    // Teléfono igual pero nombre claramente de OTRA persona: no.
    if (namesClearlyDifferent(otherName, client.name)) return false
    return true
  }
  // Sin teléfono comparable en alguno de los dos lados: solo el
  // nombre completo exacto identifica.
  return sameFullName(otherName, client.name)
}

export function planHistoryMerge(
  client: MergeClientLike,
  reservations: MergeReservationLike[],
  messages: MergeMessageLike[],
): HistoryMergePlan {
  const unowned = (ownerId: string | undefined) => !ownerId || ownerId === client.id
  const reservationIds: string[] = []
  for (const r of reservations) {
    if (!unowned(r.clientId) || r.clientId === client.id) continue
    if (isSamePerson(client, r.passengerName, r.passengerPhone)) reservationIds.push(r.id)
  }
  const mergedReservations = new Set(reservationIds)
  const messageIds: string[] = []
  for (const m of messages) {
    if (!unowned(m.clientId) || m.clientId === client.id) continue
    // La conversación sigue a su viaje: si la reserva entra, el
    // mensaje entra entero (entrantes y salientes).
    if (m.reservationId && mergedReservations.has(m.reservationId)) {
      messageIds.push(m.id)
      continue
    }
    if (isSamePerson(client, m.fromName, m.fromPhone)) messageIds.push(m.id)
  }
  return { reservationIds, messageIds }
}
