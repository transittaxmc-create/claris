// §189 (Miguel 2026-12-11 12:50–12:52 EST): al responder, la
// respuesta NO sale de otro número distinto al que recibió el
// mensaje sin que él lo decida. Selector «responder desde» con
// la línea de origen preseleccionada; Miguel puede cambiarla
// antes de enviar y ve exacto desde qué número sale. Nada
// automático: su confirmación (APPROVE & QUEUE) sigue mandando.
//
// Líneas reales hoy:
//  - wa_personal (934) 200-8109 WhatsApp normal: Copiloto guarda
//    el borrador y abre ese WhatsApp con el texto listo; Miguel
//    toca enviar en la app (esa línea no está en el proveedor).
//  - wa_business_transport (934) 208-1400 WhatsApp Business:
//    encola y envía por el proveedor, con record.
//  - sms_transport (934) 208-1400 SMS: encola al Samsung.
//  - google_voice: tercer número de Google de Miguel. NO
//    conectado: Google Voice personal no ofrece API oficial y
//    automatizarlo viola sus términos. Se muestra honesto como
//    no conectado hasta que exista conexión real probada.

export type ReplyFromId = "wa_personal" | "wa_business_transport" | "sms_transport" | "google_voice"

export type ReplyFromOption = {
  id: ReplyFromId
  label: string
  number: string
  channel: "WhatsApp" | "SMS"
  lane: string
  fn: "taxes" | "transport"
  mode: "queue" | "manual-whatsapp" | "not-connected"
  note: string
}

export const REPLY_FROM_OPTIONS: ReplyFromOption[] = [
  {
    id: "wa_personal", label: "WhatsApp", number: "(934) 200-8109",
    channel: "WhatsApp", lane: "wa_personal", fn: "taxes", mode: "manual-whatsapp",
    note: "Opens your WhatsApp (8109) with the text ready — you tap send there.",
  },
  {
    id: "wa_business_transport", label: "WhatsApp Business", number: "(934) 208-1400",
    channel: "WhatsApp", lane: "wa_business_transport", fn: "transport", mode: "queue",
    note: "Queues and sends from WhatsApp Business (1400).",
  },
  {
    id: "sms_transport", label: "Text message (SMS)", number: "(934) 208-1400",
    channel: "SMS", lane: "sms_transport", fn: "transport", mode: "queue",
    note: "Queues a text from your Samsung (1400).",
  },
  {
    id: "google_voice", label: "Google number", number: "",
    channel: "SMS", lane: "google_voice", fn: "transport", mode: "not-connected",
    note: "Not connected yet. Google Voice has no official connection for apps — see the report for the real routes.",
  },
]

/** La línea de origen manda por defecto: responder desde el
 *  mismo número que recibió el mensaje. */
export function defaultReplyFrom(lane: string | null | undefined): ReplyFromId {
  const hit = REPLY_FROM_OPTIONS.find((o) => o.lane === lane && o.mode !== "not-connected")
  return hit ? hit.id : "wa_business_transport"
}

export function replyFromOption(id: ReplyFromId): ReplyFromOption {
  return REPLY_FROM_OPTIONS.find((o) => o.id === id) || REPLY_FROM_OPTIONS[1]
}
