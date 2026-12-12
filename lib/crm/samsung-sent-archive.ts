// §200 (punto 4, paquete ex-ChatGPT): archivar en Copiloto los SMS/RCS
// que Miguel envió A MANO desde su Samsung. La lectura del teléfono la
// hace el cron de agente (message.search cada 2 min, como el
// despachador); esta pieza pura convierte esa lectura en payloads para
// la puerta de ingreso CRM (/api/crm/incoming, direction outbound).
// No envía nada a clientes: solo prepara el archivo con la HORA
// ORIGINAL del teléfono y una identidad estable para dedupe.

export type SamsungMessageLike = {
  messageId?: unknown
  direction?: unknown
  address?: unknown
  participants?: unknown
  body?: unknown
  kind?: unknown
  timestampMs?: unknown
}

export type SamsungSentPayload = {
  providerAccountId: string
  externalMessageId: string
  direction: "outbound"
  channel: "SMS"
  from: string
  to: string
  body: string
  occurredAt: string
}

const digits = (v: unknown): string =>
  typeof v === "string" ? v.replace(/\D/g, "") : ""

/**
 * Solo salientes 1-a-1 de la línea de negocio. Fuera: entrantes (su
 * carril es otro), grupos, mensajes a la propia línea, sin texto, sin
 * id o sin hora original válida. Dedupe por messageId del teléfono;
 * orden de más viejo a más nuevo.
 */
export function samsungSentPayloads(
  messages: SamsungMessageLike[],
  businessLine: string,
): SamsungSentPayload[] {
  const line = digits(businessLine)
  const seen = new Set<string>()
  const out: SamsungSentPayload[] = []
  for (const m of messages || []) {
    if (m.direction !== "outbound") continue
    const id = typeof m.messageId === "string" ? m.messageId.trim() : ""
    const to = digits(m.address)
    const body = typeof m.body === "string" ? m.body.trim() : ""
    const ts = typeof m.timestampMs === "number" ? m.timestampMs : Number(m.timestampMs)
    if (!id || !to || to === line || !body) continue
    if (!Number.isFinite(ts) || ts <= 0) continue
    const participants = Array.isArray(m.participants)
      ? m.participants.map(digits).filter(Boolean)
      : []
    // Con participantes conocidos: debe ser el hilo 1-a-1 con la línea
    // de negocio. Grupo (3+) no es archivo de cliente.
    if (participants.length > 2) continue
    if (participants.length && !participants.includes(line)) continue
    const externalMessageId = "samsung:" + id
    if (seen.has(externalMessageId)) continue
    seen.add(externalMessageId)
    out.push({
      providerAccountId: line,
      externalMessageId,
      direction: "outbound",
      channel: "SMS",
      from: line,
      to,
      body: body.slice(0, 10000),
      occurredAt: new Date(ts).toISOString(),
    })
  }
  return out.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
}
