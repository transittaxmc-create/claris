// §197 (Miguel aprobó el diseño Gemini 2026-12-11 19:47 EST):
// página de detalle de mensaje reorganizada — quién escribe, qué
// es y por qué línea entró, de un vistazo. Lógica pura de
// presentación; no envía nada ni cambia datos.

export type DetailState = "client" | "unknown" | "contact" | "bill" | "own_done"

export function formatPhoneDisplay(raw: string | null | undefined): string {
  const d = String(raw || "").replace(/\D/g, "")
  const ten = d.length === 11 && d.startsWith("1") ? d.slice(1) : d
  if (ten.length === 10) return `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}`
  return String(raw || "").trim()
}

export type ChannelPill = { label: string; bg: string; fg: string; dot: string }

export function channelPill(lane: string | null | undefined, fn?: string | null): ChannelPill {
  if (lane === "wa_business_transport")
    return { label: "WhatsApp · Transport 1400", bg: "rgba(34,197,94,.16)", fg: "#86efac", dot: "#22c55e" }
  if (lane === "wa_personal")
    return fn === "work_groups"
      ? { label: "WhatsApp · Work 8109", bg: "rgba(168,85,247,.16)", fg: "#d8b4fe", dot: "#a855f7" }
      : { label: "WhatsApp · Taxes 8109", bg: "rgba(168,85,247,.16)", fg: "#d8b4fe", dot: "#a855f7" }
  return { label: "SMS · Transport 1400", bg: "rgba(59,130,246,.18)", fg: "#93c5fd", dot: "#60a5fa" }
}

export function detailState(input: {
  direction?: string | null
  status?: string | null
  sendState?: string | null
  category?: string | null
  hasKnownPerson?: boolean
  isBill?: boolean
}): DetailState {
  // Propio ya enviado / concluido: sin sugerencia ni botón enviar.
  if (input.direction === "outbound" &&
    (input.status === "sent" || ["sent", "delivered", "read"].includes(String(input.sendState || ""))))
    return "own_done"
  if (input.status === "discarded") return "own_done"
  if (input.isBill && input.direction !== "outbound") return "bill"
  if (input.category === "client" && input.hasKnownPerson) return "client"
  if (input.hasKnownPerson && input.category && input.category !== "unclassified") return "contact"
  return "unknown"
}

export const STATE_PILL: Record<DetailState, { label: string; bg: string; fg: string; border: string }> = {
  client: { label: "● CLIENT", bg: "rgba(34,197,94,.22)", fg: "#86efac", border: "transparent" },
  unknown: { label: "UNKNOWN", bg: "transparent", fg: "#60a5fa", border: "#3b82f6" },
  contact: { label: "", bg: "rgba(148,163,184,.18)", fg: "#cbd5e1", border: "transparent" },
  bill: { label: "BILL", bg: "transparent", fg: "#F5C518", border: "#F5C518" },
  own_done: { label: "YOUR OWN / DONE", bg: "transparent", fg: "#22c55e", border: "#22c55e" },
}

/** Solo estos estados llevan sugerencia + botón de enviar. */
export const canReply = (s: DetailState): boolean => s === "client" || s === "unknown" || s === "contact"
