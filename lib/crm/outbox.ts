/**
 * COLA DE SALIDA SMS del CRM — la decisión de encolado al aprobar.
 *
 * Fallo en vivo (2026-11-28 19:31 EST, foto de Miguel): aprobó la
 * respuesta al mensaje de Laura Bennett y la app respondió "Could not
 * queue the send. The approval is saved; try again." — dos veces, con
 * dos textos distintos. Causa raíz: los mensajes que entran por la
 * puerta de la nube llegan con from_phone VACÍO (el nombre y el
 * teléfono viven solo dentro del cuerpo del texto — el mismo "fallo B"
 * que el formulario de reserva ya resolvía leyendo el cuerpo), y
 * approveMessage mandaba ese campo vacío tal cual a /api/crm/send. La
 * ruta valida el destino con normalizeTo y respondía 400
 * invalid_phone SIEMPRE; el cliente pintaba un error genérico y un
 * "try again" que jamás podía funcionar con el mismo dato.
 *
 * Aquí vive ahora la decisión completa, en un solo sitio y probada por
 * scripts/_test-crm-outbox.mjs:
 *  1) El destino se RESUELVE como en el resto de la app: el número del
 *     mensaje → el de la ficha del cliente enlazado → el que el propio
 *     texto del cliente trae. Si ninguno marca, NO hay cola posible:
 *     la aprobación se guarda y el motivo queda escrito (sendError),
 *     sin llamar a la ruta y sin invitar a un reintento inútil.
 *  2) Con destino, se llama a la ruta UNA vez. La ruta no escribe
 *     nada: es una validación (sesión + fila en la nube + teléfono +
 *     texto). El estado de cola vive en la fila (send_state), así que
 *     re-aprobar es idempotente: la fila queda "queued" una sola vez,
 *     nunca se duplica una entrada.
 *  3) Si la ruta dice que la fila aún no está en la nube
 *     (message_not_in_cloud), la aprobación entra a la cola cuando la
 *     sync la suba — el push de /api/crm/state es un upsert por id y
 *     lleva el send_state consigo.
 *  4) Cada fallo vuelve con su motivo exacto (sin teléfono / texto
 *     demasiado largo / número no marcable / genérico) para que la
 *     pantalla diga la verdad en vez del mismo aviso para todo.
 *
 * Nada de esto toca la ruta de despacho (/api/crm/send/dispatch): el
 * encolado nunca dependió de ella — el despacho lo confirma Amani
 * desde el teléfono de Miguel cuando el SMS sale de verdad.
 */
import { parseMessageForReservation } from "./parse-message"

export type OutboxMessageLike = {
  id: string
  fromPhone?: string
  body?: string
  clientId?: string
}

export type OutboxClientLike = {
  id: string
  phone?: string
}

/** ¿Este texto marca como destino? Mismos criterios que la ruta
 *  (normalizeTo en app/api/crm/send/route.ts): dígitos, 10 → prefijo
 *  1 de EE. UU., y largo final entre 8 y 15. Devuelve los dígitos
 *  normalizados o "" si no marca. */
export function dialablePhone(raw: string): string {
  let d = (raw || "").replace(/\D/g, "")
  if (d.length === 10) d = "1" + d
  if (d.length < 8 || d.length > 15) return ""
  return d
}

/**
 * Resuelve el número destino de la respuesta, en este orden:
 *  1) el número del que llegó el mensaje (from_phone);
 *  2) el teléfono de la ficha del cliente enlazado;
 *  3) el teléfono que el propio texto del cliente trae (extracción
 *     compartida de parse-message, la misma del "fallo B").
 * Devuelve los dígitos normalizados o "" si no hay destino marcable.
 */
export function resolveSendPhone(m: OutboxMessageLike, clients: OutboxClientLike[]): string {
  const own = dialablePhone(m.fromPhone || "")
  if (own) return own
  const client = m.clientId ? clients.find((c) => c.id === m.clientId) : undefined
  const fromClient = dialablePhone(client?.phone || "")
  if (fromClient) return fromClient
  const fromBody = dialablePhone(parseMessageForReservation(m.body || "").senderPhone || "")
  if (fromBody) return fromBody
  return ""
}

export type QueueOutcome =
  | { kind: "queued" }
  | { kind: "queued_on_sync" }
  | { kind: "no_phone" }
  | { kind: "recipient_mismatch" }
  | { kind: "empty_text" }
  | { kind: "failed"; reason: "too_long" | "bad_phone" | "generic" }

type SendResponse = { ok: boolean; json: () => Promise<unknown> }
export type SendFetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<SendResponse>

/**
 * La decisión de encolado al aprobar, sin interfaz: la pantalla la
 * envuelve guardando el mensaje y pintando el aviso que corresponda.
 * `phone` es el destino resuelto ("" si no hubo): la pantalla lo
 * guarda en el mensaje para completar la fila y que un reintento
 * posterior resuelva al instante.
 */
export async function queueApproval(args: {
  message: OutboxMessageLike
  clients: OutboxClientLike[]
  reply: string
  confirmedRecipient: string
  isSynced: boolean
  fetchFn: SendFetch
}): Promise<{ outcome: QueueOutcome; phone: string }> {
  const phone = resolveSendPhone(args.message, args.clients)
  if (!phone) return { outcome: { kind: "no_phone" }, phone: "" }
  const confirmedPhone = dialablePhone(args.confirmedRecipient)
  // The exact destination shown in the confirmation must still be the
  // destination resolved for this message at queue time. If the record
  // changed while the confirmation was open, fail closed without fetch.
  if (!confirmedPhone || confirmedPhone !== phone) {
    return { outcome: { kind: "recipient_mismatch" }, phone }
  }
  if (!args.reply.trim()) return { outcome: { kind: "empty_text" }, phone }
  try {
    const res = await args.fetchFn("/api/crm/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messageId: args.message.id, to: phone, text: args.reply.trim() }),
    })
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
    if (res.ok && data.ok) return { outcome: { kind: "queued" }, phone }
    if (data.error === "message_not_in_cloud") return { outcome: { kind: "queued_on_sync" }, phone }
    if (data.error === "text_too_long") return { outcome: { kind: "failed", reason: "too_long" }, phone }
    if (data.error === "invalid_phone") return { outcome: { kind: "failed", reason: "bad_phone" }, phone }
    return { outcome: { kind: "failed", reason: "generic" }, phone }
  } catch {
    // Sin red: si la fila aún no subió, la cola entra con la sync
    // (mismo criterio que tenía la pantalla); si ya estaba en la
    // nube, es un fallo de verdad y se dice.
    if (!args.isSynced) return { outcome: { kind: "queued_on_sync" }, phone }
    return { outcome: { kind: "failed", reason: "generic" }, phone }
  }
}
