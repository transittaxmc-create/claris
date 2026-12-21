/**
 * §288 (Miguel 2026-12-21 09:01 EST): «esos mensajes para reenviar
 * a los clientes… yo quiero que sea un poco formal like a Miss Sha
 * o Mister Chad or something like that».
 *
 * Dirección formal GENERAL, para cualquier cliente:
 * - Mr./Mrs./Ms./Miss/Dr. + apellido SOLO si el título y el
 *   apellido ya están en el nombre guardado («Mr. Shah»,
 *   «Mrs Shah», «Mr. John Shah» → «Mr. Shah»). Nunca se inventa
 *   género, título ni apellido.
 * - Sin título confirmado: el nombre guardado completo
 *   («Laura Bennett»), nunca solo el primer nombre («Hi Laura»).
 * - Sin nombre: fórmula formal neutra por hora, sin «there».
 * - Saludo según la hora: Good morning/afternoon/evening;
 *   Buenos días / Buenas tardes / Buenas noches.
 */
export type FormalLang = "en" | "es"

const TITLE_RE = /^(mr|mrs|ms|miss|dr)\.?\s+(.+)$/i

/** Nombre formal para saludar, desde el nombre guardado tal cual. */
export function formalName(fullName: string | null | undefined): string {
  const name = String(fullName || "").trim().replace(/\s+/g, " ")
  if (!name || /^[+\d][\d\s().-]*$/.test(name)) return ""
  const m = TITLE_RE.exec(name)
  if (m) {
    const titleRaw = m[1].toLowerCase()
    const title = titleRaw === "miss" ? "Miss" : titleRaw.charAt(0).toUpperCase() + titleRaw.slice(1) + "."
    const rest = m[2].trim().split(/\s+/).filter(Boolean)
    const surname = rest[rest.length - 1] || ""
    return surname ? `${title} ${surname}` : ""
  }
  return name
}

/** Saludo formal por hora, con nombre formal si se conoce. */
export function formalGreeting(lang: FormalLang, fullName: string | null | undefined, now: Date = new Date()): string {
  const hour = now.getHours()
  const who = formalName(fullName)
  const part =
    lang === "es"
      ? hour < 12
        ? "Buenos días"
        : hour < 19
          ? "Buenas tardes"
          : "Buenas noches"
      : hour < 12
        ? "Good morning"
        : hour < 18
          ? "Good afternoon"
          : "Good evening"
  return who ? `${part}, ${who}` : part
}
