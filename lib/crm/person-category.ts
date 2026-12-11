// §191 (Miguel 2026-12-11 ~13:01 EST, en vivo): «yo poder editar,
// aunque no sea un cliente. Poderlo clasificar lo que es cliente y
// lo que son gente. Porque hay gente que me va a escribir en el
// WhatsApp que no son clientes. Y no lo quiero.» Categorías exactas
// que él nombró: «Lo que son familia. Lo que son amigos. Lo que son
// sibling. Lo que son business.»
//
// Función GENERAL: toda persona en Copiloto (cliente o no) tiene
// UNA categoría editable de un toque:
//   client       CLIENT — sale en la lista de clientes y cuenta
//   family       FAMILY — familia, NO es cliente
//   friends      FRIENDS — amigos, NO es cliente
//   siblings     SIBLINGS — hermanos, NO es cliente
//   business     BUSINESS — negocio, NO es cliente
//   unclassified TO CLASSIFY — remitente nuevo / contacto del
//                teléfono sin clasificar todavía; NO se fuerza a
//                cliente y no cuenta como cliente hasta que Miguel
//                lo clasifique.
//
// Persistencia en la NUBE de Copiloto (sobrevive cambio de teléfono,
// iPhone y Samsung muestran lo mismo, copia vieja no pisa §157):
// la categoría viaja en la ficha crm_clients por DOS vías —
//   1. columna person_category (migración 20261211140000), y
//   2. marcador en notes, que ya es columna de nube hoy: así la
//      clasificación sincroniza desde el primer día aunque la
//      migración aún no se pegue, y cuando se pegue la columna
//      manda. El marcador NUNCA se muestra en pantalla: la ficha y
//      el formulario enseñan las notas sin él.
// Reclasificar no pierde mensajes ni historia: la ficha es la
// misma, solo cambia su categoría.

export const PERSON_CATEGORIES = [
  "client",
  "family",
  "friends",
  "siblings",
  "business",
  "unclassified",
] as const

export type PersonCategory = (typeof PERSON_CATEGORIES)[number]

export const PERSON_CATEGORY_LABEL: Record<PersonCategory, string> = {
  client: "CLIENT",
  family: "FAMILY",
  friends: "FRIENDS",
  siblings: "SIBLINGS",
  business: "BUSINESS",
  unclassified: "TO CLASSIFY",
}

/** Plural para los filtros con conteo (CLIENTS · 12, FAMILY · 3…). */
export const PERSON_CATEGORY_FILTER_LABEL: Record<PersonCategory, string> = {
  client: "CLIENTS",
  family: "FAMILY",
  friends: "FRIENDS",
  siblings: "SIBLINGS",
  business: "BUSINESS",
  unclassified: "TO CLASSIFY",
}

export function isPersonCategory(v: unknown): v is PersonCategory {
  return typeof v === "string" && (PERSON_CATEGORIES as readonly string[]).includes(v)
}

const MARKER_RE = /\n?\[Copiloto category: (client|family|friends|siblings|business|unclassified)\]\s*$/

export function categoryFromNotes(notes: unknown): PersonCategory | "" {
  const m = MARKER_RE.exec(String(notes ?? ""))
  return m ? (m[1] as PersonCategory) : ""
}

/** Notas tal como Miguel las escribió: sin el marcador interno. */
export function notesWithoutCategory(notes: unknown): string {
  return String(notes ?? "").replace(MARKER_RE, "")
}

/** Notas listas para guardar en la nube: texto de Miguel + marcador. */
export function notesWithCategory(notes: unknown, category: PersonCategory): string {
  const clean = notesWithoutCategory(notes).trimEnd()
  return (clean ? clean + "\n" : "") + `[Copiloto category: ${category}]`
}

export type CategorizedLike = {
  personCategory?: string | null
  person_category?: string | null
  notes?: string | null
}

/**
 * Categoría efectiva de una ficha. Manda el campo/columna; si no
 * viene, el marcador en notes; si tampoco, la ficha es de antes de
 * §191 y era un cliente — se queda CLIENT hasta que Miguel la
 * reclasifique (nadie se degrada solo).
 */
export function effectiveCategory(c: CategorizedLike | null | undefined): PersonCategory {
  if (!c) return "unclassified"
  if (isPersonCategory(c.personCategory)) return c.personCategory
  if (isPersonCategory(c.person_category)) return c.person_category
  const fromNotes = categoryFromNotes(c.notes)
  if (fromNotes) return fromNotes
  return "client"
}

export const isClientCategory = (c: CategorizedLike | null | undefined): boolean =>
  effectiveCategory(c) === "client"

/**
 * La misma ficha con otra categoría: campo + marcador en notes
 * sincronizados. Mensajes, reservas e historia no se tocan.
 */
export function withCategory<T extends { notes?: string }>(
  client: T,
  category: PersonCategory,
): T & { personCategory: PersonCategory; notes: string } {
  return {
    ...client,
    personCategory: category,
    notes: notesWithCategory(client.notes || "", category),
  }
}

export function categoryCounts<T extends CategorizedLike>(
  people: readonly T[],
): Record<PersonCategory, number> {
  const counts: Record<PersonCategory, number> = {
    client: 0, family: 0, friends: 0, siblings: 0, business: 0, unclassified: 0,
  }
  for (const p of people) counts[effectiveCategory(p)]++
  return counts
}

export function peopleInCategory<T extends CategorizedLike>(
  people: readonly T[],
  category: PersonCategory,
): T[] {
  return people.filter((p) => effectiveCategory(p) === category)
}
