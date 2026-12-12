/**
 * §141 — Mensajes a AGENDA, las dos formas (Miguel, 2026-12-09:
 * «Both»).
 *
 * 1. DETECCIÓN AUTOMÁTICA: un SMS/WhatsApp entrante que es un bill
 *    (cuenta por pagar) se detecta aquí, con monto y fecha de
 *    vencimiento extraídos del texto, y la bandeja PROPONE el
 *    evento de AGENDA. Nada se crea sin la confirmación de Miguel
 *    (un toque en «Add to calendar»).
 * 2. BOTÓN MANUAL «Add to calendar» en cada mensaje: la misma
 *    extracción rellena el formulario, editable antes de guardar,
 *    aunque la detección no lo haya marcado.
 *
 * Lógica pura y determinista (sin IA, sin red): palabras de bill +
 * monto/fecha. Un precio de viaje («pickup $90») NO es un bill:
 * sin palabra de cuenta/vencimiento no se propone nada. Un pago ya
 * recibido («payment received») tampoco: eso ya se pagó.
 */

export type BillExtraction = {
  /** true solo cuando el texto es un bill por pagar (forma automática). */
  isBill: boolean
  /** Monto extraído en dólares, o null si el texto no trae ninguno. */
  amount: number | null
  /** Fecha de vencimiento yyyy-mm-dd, o null si no se pudo leer. */
  dueDate: string | null
  /** Título corto para el evento de AGENDA. */
  title: string
  /** Compañía identificada en el texto («your Verizon bill»), o "". */
  company: string
}

const BILL_WORDS =
  /\b(bill|billing|invoice|statement|amount due|balance due|payment due|minimum payment|past due|due date|pay by|autopay|auto-pay|your payment is due|factura|cuenta por pagar|saldo|vencimiento|vence|pago m[ií]nimo|monto a pagar|total a pagar|fecha de vencimiento|fecha l[ií]mite de pago)\b/i

const PAID_WORDS =
  /\b(payment received|payment posted|thank you for your payment|paid in full|pago recibido|gracias por su pago|pago aplicado)\b/i

const MONTHS: Record<string, number> = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4,
  may: 5, june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8,
  september: 9, sep: 9, sept: 9, october: 10, oct: 10, november: 11, nov: 11,
  december: 12, dec: 12,
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7,
  agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
}

const pad = (n: number) => String(n).padStart(2, "0")
const keyOf = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`

function validKey(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null
  const dt = new Date(y, m - 1, d)
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null
  return keyOf(y, m, d)
}

/** Todos los montos $ del texto, con su posición. */
function amountsIn(text: string): { value: number; index: number }[] {
  const out: { value: number; index: number }[] = []
  const re = /(?:\$|USD\s?|US\$)\s?(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)|\b(\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})\s?(?:dollars|d[oó]lares)\b/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const raw = (m[1] || m[2] || "").replace(/,/g, "")
    const value = Number(raw)
    if (Number.isFinite(value) && value > 0) out.push({ value, index: m.index })
  }
  return out
}

/**
 * El monto del bill: el que acompaña a «amount due / total / balance /
 * minimum / monto / saldo» si existe; si no, el primero del texto.
 */
export function extractAmount(text: string): number | null {
  const amounts = amountsIn(text)
  if (!amounts.length) {
    // «monto: 45.00» / «total 45» sin signo de dólar.
    const bare = text.match(/\b(?:amount due|balance due|total due|minimum payment|monto|saldo|total a pagar)\b[^0-9]{0,24}(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?)/i)
    if (bare) {
      const v = Number(bare[1].replace(/,/g, ""))
      if (Number.isFinite(v) && v > 0) return v
    }
    return null
  }
  const anchor = text.search(/\b(amount due|balance due|total due|minimum payment|payment due|monto a pagar|total a pagar|saldo|monto)\b/i)
  if (anchor >= 0) {
    const after = amounts.find((a) => a.index >= anchor)
    if (after) return after.value
  }
  return amounts[0].value
}

/** Una fecha leída del texto (sin contexto), o null. */
function dateIn(fragment: string, now: Date): string | null {
  const t = fragment.toLowerCase()
  // 12/20/2026 · 12-20-26 · 2026-12-20
  let m = t.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/)
  if (m) return validKey(+m[1], +m[2], +m[3])
  m = t.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2}|\d{2})\b/)
  if (m) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]
    // 15/12/2026: el primero no puede ser mes → día/mes (español).
    if (+m[1] > 12 && +m[2] <= 12) return validKey(y, +m[2], +m[1])
    return validKey(y, +m[1], +m[2])
  }
  // December 20, 2026 · Dec 20 · 20 de diciembre (de 2026)
  m = t.match(/\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(20\d{2}))?\b/)
  if (m) {
    const mo = MONTHS[m[1]]
    let y = m[3] ? +m[3] : now.getFullYear()
    let key = validKey(y, mo, +m[2])
    // Sin año y ya pasó hace mucho: es del año que viene (un bill
    // vence en el futuro, no el año pasado).
    if (key && !m[3] && key < keyOf(now.getFullYear(), now.getMonth() + 1, now.getDate())) {
      const past = (now.getTime() - new Date(key + "T12:00:00").getTime()) / 86400000
      if (past > 45) key = validKey(y + 1, mo, +m[2])
    }
    return key
  }
  m = t.match(/\b(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(?:\s+de\s+(20\d{2}))?\b/)
  if (m) {
    const mo = MONTHS[m[2]]
    let y = m[3] ? +m[3] : now.getFullYear()
    let key = validKey(y, mo, +m[1])
    if (key && !m[3] && key < keyOf(now.getFullYear(), now.getMonth() + 1, now.getDate())) {
      const past = (now.getTime() - new Date(key + "T12:00:00").getTime()) / 86400000
      if (past > 45) key = validKey(y + 1, mo, +m[1])
    }
    return key
  }
  // Relativas: due tomorrow / vence mañana / in 3 days / hoy
  const rel = t.match(/\b(today|hoy|tomorrow|ma[ñn]ana)\b/)
  if (rel) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (rel[1] === "today" || rel[1] === "hoy" ? 0 : 1))
    return keyOf(d.getFullYear(), d.getMonth() + 1, d.getDate())
  }
  m = t.match(/\bin\s+(\d{1,2})\s+days?\b/) || t.match(/\ben\s+(\d{1,2})\s+d[ií]as?\b/)
  if (m) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + +m[1])
    return keyOf(d.getFullYear(), d.getMonth() + 1, d.getDate())
  }
  return null
}

/**
 * La fecha de vencimiento: la que acompaña a «due / pay by / vence /
 * vencimiento» si existe; si no, la primera fecha del texto.
 */
export function extractDueDate(text: string, now: Date = new Date()): string | null {
  const anchor = text.search(/\b(due|pay by|payment by|venc\w*|fecha l[ií]mite|antes del|before)\b/i)
  if (anchor >= 0) {
    const near = dateIn(text.slice(anchor, anchor + 80), now)
    if (near) return near
    const before = dateIn(text.slice(Math.max(0, anchor - 40), anchor + 20), now)
    if (before) return before
  }
  return dateIn(text, now)
}

const COMPANY_STOP = new Set([
  "your", "the", "this", "a", "an", "my", "su", "tu", "la", "el", "una", "un",
  "quick", "monthly", "new", "next", "total", "amount", "balance", "payment",
  "minimum", "past", "electric", "gas", "water", "phone", "internet", "credit",
  "card", "utility", "medical", "hospital", "auto", "home", "rent",
  "reminder", "alert", "notice", "statement", "invoice", "bill", "due",
  "please", "thanks", "thank", "hello", "hi", "dear", "important",
  "vence", "vencimiento", "monto", "saldo", "pago", "factura", "cuenta",
])

/**
 * §195 (Miguel 2026-12-11 19:32 EST, foto Samsung): el bill de
 * Verizon se pintaba remitente «15» (código corto) y el recordatorio
 * volvió a la bandeja. La compañía se lee del propio texto —
 * «your Verizon bill», «My Verizon», «Verizon bill/invoice»,
 * «factura de X» — función general, ningún nombre hard-coded.
 */
export function companyFromText(body: string): string {
  const text = String(body || "")
  const clean = (raw: string) => {
    const words = raw.trim().replace(/\s+/g, " ").split(" ")
      .filter((w) => w && !COMPANY_STOP.has(w.toLowerCase()))
    const name = words.join(" ").replace(/[.,:;]+$/, "")
    return /[a-záéíóúñ]/i.test(name) && name.length >= 2 ? name : ""
  }
  const patterns = [
    /\byour\s+([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,2})\s+(?:bill|invoice|statement|balance|payment)\b/,
    /\bMy\s+([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,2})\b/,
    /(?:^|[.!]\s+)([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,2})\s*[:\-—]\s*(?:your|su|tu)\b/,
    /\b([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,2})\s+(?:bill|invoice|statement)\b/,
    /\bfactura\s+de\s+([A-ZÁÉÍÓÚÑ][\w&.'-]*(?:\s+[A-ZÁÉÍÓÚÑ][\w&.'-]*){0,2})\b/i,
  ]
  for (const re of patterns) {
    const m = text.match(re)
    if (m) {
      const name = clean(m[1])
      if (name) return name
    }
  }
  return ""
}

export function extractBill(
  body: string,
  opts: { fromName?: string; fromPhone?: string; now?: Date } = {},
): BillExtraction {
  const text = String(body || "")
  const now = opts.now || new Date()
  const amount = extractAmount(text)
  const dueDate = extractDueDate(text, now)
  const hasBillWord = BILL_WORDS.test(text)
  const alreadyPaid = PAID_WORDS.test(text)
  // Bill = palabra de cuenta Y (monto o fecha). Sin palabra de
  // cuenta es un precio cualquiera; ya pagado no se propone.
  const isBill = hasBillWord && !alreadyPaid && (amount !== null || dueDate !== null)
  const company = companyFromText(text)
  const named = (v?: string) => (v && /[a-záéíóúñ]/i.test(v) ? v.trim() : "")
  // §195: remitente código corto («15») no es nombre — manda la
  // compañía del texto; el código queda solo si no hay otra cosa.
  const who = named(opts.fromName) || company || (opts.fromPhone || "").trim() || (opts.fromName || "").trim()
  const title = who ? `Bill — ${who}` : "Bill"
  return { isBill, amount, dueDate, title, company }
}

/** Marca de procedencia en la nota del bloque: dedupe entre aparatos. */
export const billSourceMarker = (messageId: string) => `Source message: ${messageId}`

export function blockAlreadyFromMessage(
  blocks: readonly { note?: string }[],
  messageId: string,
): boolean {
  if (!messageId) return false
  const marker = billSourceMarker(messageId)
  return blocks.some((b) => String(b.note || "").includes(marker))
}

/**
 * §173 (Miguel 2026-12-11): el reminder de Verizon $38.03 volvió a
 * salir pendiente aunque ya estaba en AGENDA. Causa: la marca de
 * atendido solo casaba por id exacto del mensaje; un reminder nuevo
 * del mismo bill (otro id) no casaba. Ahora casa también por la
 * huella del bill: mismo monto en la nota del bloque Y (misma fecha
 * de vencimiento del bloque O remitente nombrado en la nota).
 */
export function agendaBlockForBill<T extends { note?: string; date?: string }>(
  blocks: readonly T[],
  messageId: string,
  bill: BillExtraction,
  senderTokens: readonly string[] = [],
): T | undefined {
  const byMarker = blocks.find((b) => String(b.note || "").includes(billSourceMarker(messageId)))
  if (byMarker) return byMarker
  if (!bill.isBill || bill.amount === null) return undefined
  const amt = "$" + bill.amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  // §195 (foto 19:32 EST): el recordatorio decía «due today»
  // (11-dic) pero el bloque en AGENDA quedó con la promesa de pago
  // (25-dic), y el remitente «15» se descartaba por corto — la
  // huella monto+fecha/remitente no casó y volvió a la bandeja.
  // Ahora casa monto exacto + (compañía leída del texto en la nota
  // O remitente exacto, código corto incluido, O misma fecha).
  // La fecha del bloque NO manda: una promesa posterior sigue
  // siendo el mismo bill.
  const tokens = [...senderTokens, bill.company]
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length >= 2)
  const wordIn = (hay: string, token: string) =>
    new RegExp(`(^|[^a-z0-9])${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`, "i").test(hay)
  return blocks.find((b) => {
    const note = String(b.note || "")
    if (!note.includes(amt)) return false
    if (bill.dueDate && b.date === bill.dueDate) return true
    const low = note.toLowerCase()
    return tokens.some((t) => (t.length >= 3 ? low.includes(t) : wordIn(low, t)))
  })
}
