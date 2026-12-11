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

/** §188 (Miguel 2026-12-11 12:48 EST): «Open in WhatsApp lo que
 *  abre es el WhatsApp de business. Pero tiene que abrir el
 *  WhatsApp de donde está el mensaje. Acuérdate que son dos
 *  WhatsApp diferentes.» Origen probado: el enlace era wa.me
 *  GENÉRICO, y con las dos apps instaladas el teléfono elige la
 *  que quiere (en su iPhone, Business). Arreglo en origen: la
 *  ruta se construye POR LÍNEA del mensaje —
 *   - wa_personal (8109, taxes/personal) → app WhatsApp normal
 *   - wa_business_transport (1400) → app WhatsApp Business
 *  iOS: scheme propio de cada app (whatsapp:// vs
 *  whatsapp-business://). Android: intent con package exacto
 *  (com.whatsapp vs com.whatsapp.w4b) y fallback wa.me.
 *  Sin línea conocida o en computadora: wa.me (selector del
 *  sistema). WhatsApp no permite abrir un mensaje exacto desde
 *  fuera: abre el hilo de ese cliente en la app correcta. */
export type WhatsAppLane = "wa_personal" | "wa_business_transport" | string | null | undefined
export function whatsappAppLabel(lane: WhatsAppLane): string {
  if (lane === "wa_personal") return "Open in WhatsApp (8109)"
  if (lane === "wa_business_transport") return "Open in WhatsApp Business (1400)"
  return "Open in WhatsApp"
}
export type WhatsAppApp = "normal" | "business"
/** App que la línea sugiere — SOLO sugerencia (§191): Miguel tocó
 *  «Open in WhatsApp (8109)», abrió WhatsApp normal y el chat salió
 *  EMPTY aunque tenía chat anterior con esa persona: en su
 *  teléfono el hilo de esa línea vive en la OTRA app. La web no
 *  puede saber qué app guarda el hilo, así que la pantalla ofrece
 *  LAS DOS con nombre claro y recuerda la que Miguel elige. */
export function whatsappSuggestedApp(lane: WhatsAppLane): WhatsAppApp {
  return lane === "wa_business_transport" ? "business" : "normal"
}
export function whatsappThreadUrl(phone: unknown, lane?: WhatsAppLane, userAgent?: string, text?: string, app?: WhatsAppApp): string {
  const d = digitsOf(phone)
  if (d.length < 10) return ""
  const num = d.length === 10 ? "1" + d : d
  const waMe = "https://wa.me/" + num + (text ? "?text=" + encodeURIComponent(text) : "")
  const business = app ? app === "business" : lane === "wa_business_transport"
  const personal = app ? app === "normal" : lane === "wa_personal"
  if (!business && !personal) return waMe
  const ua = userAgent ?? (typeof navigator !== "undefined" ? navigator.userAgent : "")
  if (/android/i.test(ua)) {
    const pkg = business ? "com.whatsapp.w4b" : "com.whatsapp"
    return "intent://send?phone=" + num + (text ? "&text=" + encodeURIComponent(text) : "") + "#Intent;scheme=whatsapp;package=" + pkg +
      ";S.browser_fallback_url=" + encodeURIComponent(waMe) + ";end"
  }
  if (/iphone|ipad|ipod/i.test(ua)) {
    return (business ? "whatsapp-business" : "whatsapp") + "://send?phone=" + num + (text ? "&text=" + encodeURIComponent(text) : "")
  }
  return waMe
}
