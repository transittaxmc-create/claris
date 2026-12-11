// §176 (Miguel 2026-12-11 12:07–12:11 EST): funciones GENERALES,
// no arreglos quirúrgicos. Todo mensaje 1:1 que entra (WhatsApp
// taxes/transporte, SMS) hace MATCH por número contra el archivo
// de clientes: si es de sus contactos, la ficha se actualiza con
// los datos reales que trae el mensaje y el nombre sale en la
// bandeja; si no existe, el archivo del cliente se crea solo en
// Copiloto (carril según la línea). Un cliente por número, sin
// duplicar, sin inventar: el nombre sale del contacto guardado,
// del perfil de WhatsApp o del propio mensaje; si no hay nombre
// real, la ficha nace con el número y se completa cuando llegue.
// Misma guarda de identidad de message-info (2026-11-30), copia
// pura para que esta función general se pruebe sola.
const nameTokens = (v: unknown): string[] =>
  String(v ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z]+/).filter((t) => t.length >= 2)
export function namesClearlyDifferent(a: unknown, b: unknown): boolean {
  const ta = nameTokens(a); const tb = nameTokens(b)
  if (!ta.length || !tb.length || ta.length + tb.length < 3) return false
  const setB = new Set(tb)
  return !ta.some((t) => setB.has(t))
}

export type ClientRowLike = { id: string; phone?: string | null; name?: string | null; lane_label?: string | null }

export const digitsOf = (v: unknown): string => String(v ?? "").replace(/\D/g, "")
export const phoneMatchKey = (v: unknown): string => {
  const d = digitsOf(v)
  return d.length >= 10 ? d.slice(-10) : d
}
const isRealName = (v: unknown): v is string =>
  typeof v === "string" && /[a-záéíóúñ]/i.test(v) && v.trim().length >= 2

/** Nombre real del contacto: guardado en libreta > perfil > mensaje. */
export function contactRealName(...candidates: unknown[]): string {
  for (const c of candidates) if (isRealName(c)) return c.trim().slice(0, 120)
  return ""
}

export type ClientFilePlan =
  | { action: "link"; clientId: string; updateName?: string; updateLane?: string }
  | { action: "create"; name: string; phone: string; laneLabel: string }
  | { action: "none" }

/**
 * Decide qué hacer con la ficha para un mensaje 1:1.
 * - Match único por número (guarda de identidad: si el nombre es
 *   claramente otra persona, no se hereda la ficha ajena).
 * - Sin match: crear, con nombre real o el número, carril de la línea.
 * - Ficha con nombre-número + nombre real entrante: actualizar.
 * - Carril: taxes entra a una ficha transport => both; nunca baja.
 */
export function planClientFile(args: {
  clients: ClientRowLike[]
  phone: string
  realName: string
  lane: "taxes" | "transport"
}): ClientFilePlan {
  const key = phoneMatchKey(args.phone)
  if (!key || key.length < 7) return { action: "none" }
  const hits = args.clients.filter((c) => phoneMatchKey(c.phone) === key)
  const hit = hits.length === 1 && !namesClearlyDifferent(args.realName, hits[0].name) ? hits[0] : undefined
  if (!hit) {
    if (hits.length > 1) return { action: "none" } // ambiguo: no duplicar ni adivinar
    return { action: "create", name: args.realName || args.phone, phone: args.phone, laneLabel: args.lane }
  }
  const plan: Extract<ClientFilePlan, { action: "link" }> = { action: "link", clientId: hit.id }
  if (args.realName && !isRealName(hit.name)) plan.updateName = args.realName
  const cur = hit.lane_label === "taxes" || hit.lane_label === "both" ? hit.lane_label : "transport"
  if (cur !== "both" && cur !== args.lane) plan.updateLane = "both"
  return plan
}

/** Deep link al hilo de WhatsApp del cliente. WhatsApp no permite
 *  abrir un mensaje exacto desde fuera: abre la conversación. */
export function whatsappThreadUrl(phone: unknown): string {
  const d = digitsOf(phone)
  if (d.length < 10) return ""
  return "https://wa.me/" + (d.length === 10 ? "1" + d : d)
}
