/**
 * §125 — Importación de contactos para completar las fichas de la
 * LISTA DE CLIENTES ACTUALES (orden de Miguel, 2026-12-08 ~12:47
 * EST). El problema: los mensajes de WhatsApp llegan SOLO con el
 * número — el historial de ZapClaw no trae nombre de perfil ni más
 * datos del cliente — y las fichas quedan incompletas. Miguel sube
 * un documento (Excel / CSV / PDF / foto) con su lista; este módulo
 * extrae nombre + teléfono (+ dirección, email, compañía y notas si
 * vienen), CRUZA por número normalizado contra las fichas y los
 * mensajes que ya existen, y arma el PLAN que Miguel confirma en la
 * vista previa antes de que se aplique nada:
 *   - el número ya tiene ficha → completar SOLO los campos vacíos
 *     de esa ficha (jamás duplicarla, jamás tocar los mensajes);
 *   - el número tiene mensajes sin ficha → proponer la ficha nueva
 *     (al crearla, el merge de historial de la app enlaza esos
 *     mensajes, como cuando la ficha nace por cualquier otra vía);
 *   - el número no existe → proponer la ficha nueva.
 *
 * REGLA EXPRESA DE MIGUEL (2026-12-08 12:48 EST): la ficha de
 * cliente TIENE campo de Social (SSN), pero el DATO no se pone por
 * ahora — la importación NUNCA extrae ni guarda un número de Social
 * aunque el documento lo trajera; el campo queda creado y vacío.
 * Defensa en profundidad en ESTE módulo, por donde pasa todo dato
 * importado: (1) las columnas cuyo encabezado es de Social se
 * saltan enteras al leer la tabla; (2) toda llave tipo ssn/social
 * se descarta al limpiar un contacto; (3) cualquier texto con FORMA
 * de SSN se redacta de cualquier campo antes de seguir su camino.
 */

/** Clave de comparación de teléfono (la misma regla de
 *  lib/crm/message-info.ts phoneKeyOf, duplicada aquí para que este
 *  módulo no arrastre el resto): 11 dígitos con 1 inicial de EE. UU.
 *  se comparan sin el 1. */
export function phoneKeyOf(s: unknown): string {
  const d = String(s ?? "").replace(/\D/g, "")
  return d.length === 11 && d.startsWith("1") ? d.slice(1) : d
}

export type ExtractedContact = {
  name: string
  phone: string
  email: string
  company: string
  address: string
  notes: string
}

/* ---------- la regla del Social: nunca entra ---------- */

const SSN_PATTERNS: RegExp[] = [
  /\b\d{3}-\d{2}-\d{4}\b/g, // 123-45-6789
  /\b\d{3}\s\d{2}\s\d{4}\b/g, // 123 45 6789
]

/** Redacta cualquier texto con forma de SSN. En notas además se
 *  redacta una corrida suelta de 9 dígitos (la forma sin guiones);
 *  en campos cortos (nombre/dirección/…) solo las formas con
 *  separador, para no comerse códigos postales ni referencias. */
export function scrubSsnFromText(text: unknown, opts?: { bareNine?: boolean }): string {
  let out = String(text ?? "")
  for (const re of SSN_PATTERNS) out = out.replace(re, "[removed]")
  if (opts?.bareNine) out = out.replace(/\b\d{9}\b/g, "[removed]")
  return out
}

const SSN_HEADER = /^(ssn|ss|social|social\s*security|social\s*security\s*number|seguro\s*social|numero\s*de\s*seguro\s*social|número\s*de\s*seguro\s*social)$/i

export function isSsnHeader(header: unknown): boolean {
  return SSN_HEADER.test(String(header ?? "").trim())
}

const SSN_KEY = /ssn|social/i

/** Limpia UN contacto extraído de cualquier fuente (tabla, PDF,
 *  foto): lista blanca de campos — nombre, teléfono, email,
 *  compañía, dirección, notas — y NADA más. Una llave tipo
 *  ssn/social en la fuente se descarta sin leer su valor, y todo
 *  texto pasa por el redactor de SSN. Devuelve null si no queda ni
 *  nombre ni teléfono utilizables. */
export function cleanExtractedContact(raw: Record<string, unknown>): ExtractedContact | null {
  const pick = (keys: string[]): string => {
    for (const k of Object.keys(raw)) {
      if (SSN_KEY.test(k)) continue // la llave del Social ni se mira
      if (keys.includes(k.toLowerCase().trim())) {
        const v = raw[k]
        if (v != null && String(v).trim()) return String(v).trim()
      }
    }
    return ""
  }
  const contact: ExtractedContact = {
    name: scrubSsnFromText(pick(["name", "nombre", "full name", "nombre completo"])),
    phone: scrubSsnFromText(pick(["phone", "telefono", "teléfono", "tel", "mobile", "celular", "whatsapp", "number", "número", "numero"])),
    email: scrubSsnFromText(pick(["email", "correo", "e-mail", "mail"])),
    company: scrubSsnFromText(pick(["company", "compañía", "compania", "empresa", "business", "negocio"])),
    address: scrubSsnFromText(pick(["address", "dirección", "direccion", "domicilio", "home address"])),
    notes: scrubSsnFromText(pick(["notes", "notas", "note", "nota", "comments", "comentarios"]), { bareNine: true }),
  }
  if (!contact.name && !contact.phone) return null
  return contact
}

/* ---------- lectura de tablas (CSV / Excel ya convertido) ---------- */

const HEADER_ALIASES: Record<keyof ExtractedContact, string[]> = {
  name: ["name", "nombre", "full name", "nombre completo", "client", "cliente", "contact", "contacto", "customer"],
  phone: ["phone", "telefono", "teléfono", "tel", "mobile", "celular", "whatsapp", "number", "número", "numero", "phone number", "número de teléfono", "numero de telefono"],
  email: ["email", "e-mail", "mail", "correo", "correo electrónico", "correo electronico"],
  company: ["company", "compañía", "compania", "empresa", "business", "negocio"],
  address: ["address", "dirección", "direccion", "domicilio", "home address", "dirección de casa"],
  notes: ["notes", "notas", "note", "nota", "comments", "comentarios", "comment"],
}

function headerField(header: string): keyof ExtractedContact | "ssn" | null {
  const h = header.trim().toLowerCase()
  if (!h) return null
  if (isSsnHeader(h)) return "ssn"
  for (const field of Object.keys(HEADER_ALIASES) as (keyof ExtractedContact)[]) {
    if (HEADER_ALIASES[field].includes(h)) return field
  }
  return null
}

/** Convierte filas de una tabla (CSV parseado o la primera hoja de
 *  un Excel) en contactos limpios. Si la primera fila trae
 *  encabezados reconocibles se mapea por nombre de columna (la
 *  columna del Social se salta entera); si no, se detecta la
 *  columna del teléfono por su forma y el nombre es la celda de
 *  texto más larga de la fila. */
export function rowsToContacts(rows: string[][]): ExtractedContact[] {
  const clean = rows.filter((r) => r.some((c) => String(c ?? "").trim()))
  if (!clean.length) return []
  const headerMap = clean[0].map((h) => headerField(String(h ?? "")))
  const hasHeader = headerMap.some((f) => f === "phone") && headerMap.some((f) => f === "name")
  const out: ExtractedContact[] = []
  if (hasHeader) {
    for (const row of clean.slice(1)) {
      const raw: Record<string, unknown> = {}
      headerMap.forEach((field, i) => {
        if (!field || field === "ssn") return // la columna del Social no se lee
        const v = String(row[i] ?? "").trim()
        if (v && !raw[field]) raw[field] = v
      })
      const c = cleanExtractedContact(raw)
      if (c) out.push(c)
    }
    return dedupeExtracted(out)
  }
  // Sin encabezados: teléfono por forma, nombre = texto más largo.
  for (const row of clean) {
    const cells = row.map((c) => String(c ?? "").trim()).filter(Boolean)
    const phone = cells.find((c) => phoneKeyOf(c).length >= 7 && /^[+\d(][\d\s().-]*$/.test(c)) || ""
    const name = cells.filter((c) => c !== phone && /[A-Za-zÀ-ÿ]/.test(c)).sort((a, b) => b.length - a.length)[0] || ""
    const email = cells.find((c) => /^\S+@\S+\.\S+$/.test(c)) || ""
    const c = cleanExtractedContact({ name, phone, email })
    if (c) out.push(c)
  }
  return dedupeExtracted(out)
}

/** Tokenizador CSV mínimo: comillas, comas dentro de comillas,
 *  BOM, CRLF, y delimitador detectado (coma / punto y coma / tab)
 *  por la primera línea. */
export function parseCsvRows(text: string): string[][] {
  const src = String(text ?? "").replace(/^﻿/, "")
  const firstLine = src.split(/\r?\n/, 1)[0] || ""
  const delim = [";", "\t", ","].map((d) => ({ d, n: firstLine.split(d).length })).sort((a, b) => b.n - a.n)[0].d
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++ } else quoted = false
      } else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === delim) { row.push(cell); cell = "" }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++
      row.push(cell); cell = ""
      rows.push(row); row = []
    } else cell += ch
  }
  row.push(cell)
  rows.push(row)
  return rows
}

export function parseContactsCsv(text: string): ExtractedContact[] {
  return rowsToContacts(parseCsvRows(text))
}

/** Dedup dentro del propio documento: mismo número dos veces → un
 *  solo contacto, completando los campos vacíos del primero con los
 *  del segundo. Sin número no se puede cruzar: se conservan tal
 *  cual (el plan los marca skip). */
export function dedupeExtracted(contacts: ExtractedContact[]): ExtractedContact[] {
  const byKey = new Map<string, ExtractedContact>()
  const out: ExtractedContact[] = []
  for (const c of contacts) {
    const key = phoneKeyOf(c.phone)
    if (!key) { out.push(c); continue }
    const prev = byKey.get(key)
    if (!prev) { byKey.set(key, c); out.push(c); continue }
    for (const f of ["name", "email", "company", "address", "notes"] as const) {
      if (!prev[f] && c[f]) prev[f] = c[f]
    }
  }
  return out
}

/* ---------- el cruce y el plan ---------- */

export type ImportClientLike = {
  id: string
  name: string
  phone: string
  email?: string
  company?: string
  address?: string
  notes?: string
  listTag?: string
}

export type ImportMessageLike = {
  fromPhone?: string
  clientId?: string
  lane?: string
  fn?: string
}

export type ImportFill = { field: "name" | "email" | "company" | "address" | "notes"; value: string }

export type ImportPlanItem = {
  contact: ExtractedContact
  phoneKey: string
  action: "update" | "create-linked" | "create-new" | "skip"
  reason: "" | "no_phone" | "already_complete"
  clientId: string
  clientName: string
  fills: ImportFill[]
  /** Mensajes SIN ficha que llevan este número (se enlazan solos
   *  cuando la ficha nace, por el merge de historial de la app). */
  messageCount: number
  laneHint: "taxes" | "transport"
  /** El indicador de lista que Miguel eligió al subir (etiquetas
   *  exactas de CLIENT_LIST_TAGS) y si este ítem lo APLICA: en una
   *  ficha nueva siempre; en una existente, cuando la ficha aún no
   *  lleva ese indicador — la lista elegida manda sobre estos
   *  contactos, y una ficha con los datos completos pero de otra
   *  lista (o sin lista) se actualiza SOLO por el indicador. */
  listTag: string
  appliesTag: boolean
}

const blank = (v: unknown) => !String(v ?? "").trim()

/** Los campos con los que un contacto COMPLETA una ficha existente:
 *  solo los que la ficha tiene vacíos. El nombre cuenta como vacío
 *  cuando la ficha quedó con el puro número por nombre (el caso de
 *  los mensajes importados de WhatsApp). Las notas se agregan al
 *  final si traen algo distinto; nunca se sobrescribe un dato. */
export function fillsForExisting(contact: ExtractedContact, client: ImportClientLike): ImportFill[] {
  const fills: ImportFill[] = []
  const nameIsNumber = phoneKeyOf(client.name) === phoneKeyOf(contact.phone) && !!phoneKeyOf(contact.phone)
  if ((blank(client.name) || nameIsNumber) && contact.name && phoneKeyOf(contact.name) !== phoneKeyOf(contact.phone)) {
    fills.push({ field: "name", value: contact.name })
  }
  if (blank(client.email) && contact.email) fills.push({ field: "email", value: contact.email })
  if (blank(client.company) && contact.company) fills.push({ field: "company", value: contact.company })
  if (blank(client.address) && contact.address) fills.push({ field: "address", value: contact.address })
  if (contact.notes) {
    if (blank(client.notes)) fills.push({ field: "notes", value: contact.notes })
    else if (!String(client.notes).includes(contact.notes)) fills.push({ field: "notes", value: String(client.notes) + "\n" + contact.notes })
  }
  return fills
}

function fillsForNew(contact: ExtractedContact): ImportFill[] {
  const fills: ImportFill[] = []
  if (contact.name) fills.push({ field: "name", value: contact.name })
  if (contact.email) fills.push({ field: "email", value: contact.email })
  if (contact.company) fills.push({ field: "company", value: contact.company })
  if (contact.address) fills.push({ field: "address", value: contact.address })
  if (contact.notes) fills.push({ field: "notes", value: contact.notes })
  return fills
}

/** Arma el plan completo del cruce. Puro y determinista: la vista
 *  previa lo pinta tal cual y la aplicación ejecuta exactamente
 *  estos ítems marcados por Miguel. `listTag` es el indicador de
 *  lista que Miguel eligió al subir (uno de CLIENT_LIST_TAGS, con
 *  su etiqueta exacta): decide a qué grupo/lista va cada cliente
 *  importado, en la misma ficha donde el cruce enlaza sus mensajes
 *  de WhatsApp por número. */
export function planContactImport(
  contacts: ExtractedContact[],
  clients: ImportClientLike[],
  messages: ImportMessageLike[],
  listTag = "",
): ImportPlanItem[] {
  const clientByKey = new Map<string, ImportClientLike>()
  for (const c of clients) {
    const k = phoneKeyOf(c.phone)
    if (k && !clientByKey.has(k)) clientByKey.set(k, c)
  }
  return contacts.map((contact) => {
    const key = phoneKeyOf(contact.phone)
    const unlinked = key
      ? messages.filter((m) => !String(m.clientId ?? "").trim() && phoneKeyOf(m.fromPhone) === key)
      : []
    const laneHint: "taxes" | "transport" = unlinked.some((m) => m.lane === "wa_personal" || m.fn === "taxes") ? "taxes" : "transport"
    if (!key || key.length < 7) {
      return { contact, phoneKey: key, action: "skip" as const, reason: "no_phone" as const, clientId: "", clientName: "", fills: [], messageCount: 0, laneHint, listTag, appliesTag: false }
    }
    const client = clientByKey.get(key)
    if (client) {
      const fills = fillsForExisting(contact, client)
      const appliesTag = !!listTag && String(client.listTag ?? "") !== listTag
      if (!fills.length && !appliesTag) {
        return { contact, phoneKey: key, action: "skip" as const, reason: "already_complete" as const, clientId: client.id, clientName: client.name, fills, messageCount: unlinked.length, laneHint, listTag, appliesTag }
      }
      return { contact, phoneKey: key, action: "update" as const, reason: "" as const, clientId: client.id, clientName: client.name, fills, messageCount: unlinked.length, laneHint, listTag, appliesTag }
    }
    if (unlinked.length) {
      return { contact, phoneKey: key, action: "create-linked" as const, reason: "" as const, clientId: "", clientName: "", fills: fillsForNew(contact), messageCount: unlinked.length, laneHint, listTag, appliesTag: !!listTag }
    }
    return { contact, phoneKey: key, action: "create-new" as const, reason: "" as const, clientId: "", clientName: "", fills: fillsForNew(contact), messageCount: 0, laneHint, listTag, appliesTag: !!listTag }
  })
}

/* ---------- §188: sincronizar contactos DEL TELÉFONO ----------
 * Miguel 2026-12-11 12:48–12:49 EST: «No está sincronizando
 * todavía con la gente que tengo en el teléfono» y «tiene que
 * guardarse… si cambio de teléfono… esa información tiene que
 * quedarse en Copiloto». Origen probado: Copiloto solo conocía
 * fichas ya creadas y el nombre que trajera ZapClaw; la libreta
 * del teléfono nunca entraba. Vías reales de una web/PWA:
 *  - Samsung/Android Chrome: Contact Picker del sistema
 *    (navigator.contacts) — un toque, Miguel elige, permiso suyo.
 *  - iPhone/Safari: NO existe API web de contactos; la vía real
 *    es el archivo .vcf que iPhone exporta de Contactos.
 * En ambos casos los contactos cruzan por número contra las
 * fichas (planContactImport) y al aplicar se GUARDAN en la nube
 * de Copiloto (crm_clients, sesión de Miguel): quedan aunque
 * cambie de teléfono y se ven igual en iPhone y Samsung. Una
 * copia local vieja no los pisa: cada ficha lleva updatedAt y
 * el servidor rechaza escrituras más viejas (§157). */

const vcardUnescape = (v: string): string =>
  v.replace(/\\n/gi, " ").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\").trim()

/** Lee un .vcf (una o muchas tarjetas, formato iPhone/Android):
 *  FN (o N), TEL, EMAIL, ORG, ADR. Todo pasa por la limpieza de
 *  la casa (sin Social, nunca). Un contacto con varios teléfonos
 *  genera una entrada por teléfono; el cruce por número y la
 *  deduplicación hacen el resto. */
export function parseVCardContacts(text: string): ExtractedContact[] {
  const unfolded = String(text ?? "").replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "")
  const cards = unfolded.split(/BEGIN:VCARD/i).slice(1)
  const out: ExtractedContact[] = []
  for (const card of cards) {
    let name = ""
    let email = ""
    let company = ""
    let address = ""
    const phones: string[] = []
    for (const rawLine of card.split(/\r?\n/)) {
      const line = rawLine.trim()
      const colon = line.indexOf(":")
      if (colon < 0) continue
      const key = line.slice(0, colon).split(";")[0].toUpperCase().replace(/^ITEM\d+\./, "")
      const value = vcardUnescape(line.slice(colon + 1))
      if (!value) continue
      if (key === "FN" && !name) name = value
      else if (key === "N" && !name) {
        const parts = value.split(";").map((x) => x.trim()).filter(Boolean)
        name = [parts[1], parts[0]].filter(Boolean).join(" ") || parts.join(" ")
      } else if (key === "TEL") phones.push(value)
      else if (key === "EMAIL" && !email) email = value
      else if (key === "ORG" && !company) company = value.split(";")[0].trim()
      else if (key === "ADR" && !address) address = value.split(";").map((x) => x.trim()).filter(Boolean).join(", ")
    }
    for (const phone of phones.length ? phones : [""]) {
      const c = cleanExtractedContact({ name, phone, email, company, address })
      if (c) out.push(c)
    }
  }
  return dedupeExtracted(out)
}

/** Contactos del selector del teléfono (Android Contact Picker:
 *  {name:[], tel:[], email:[]}) → contactos limpios de la casa. */
export function pickerContactsToExtracted(
  picked: { name?: string[]; tel?: string[]; email?: string[] }[],
): ExtractedContact[] {
  const out: ExtractedContact[] = []
  for (const p of picked || []) {
    const name = (p.name || []).find((n) => String(n).trim()) || ""
    const email = (p.email || []).find((e) => String(e).trim()) || ""
    const tels = (p.tel || []).filter((t) => String(t).trim())
    for (const phone of tels.length ? tels : [""]) {
      const c = cleanExtractedContact({ name, phone, email })
      if (c) out.push(c)
    }
  }
  return dedupeExtracted(out)
}
