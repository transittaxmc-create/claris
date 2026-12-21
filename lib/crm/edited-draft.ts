/**
 * §288 (Miguel 2026-12-21 09:01 EST): «o por lo menos que pueda
 * editarlo… poder modificar». La edición que Miguel GUARDA manda:
 * persiste al cerrar/reabrir hasta enviar o concluir, y ninguna
 * sugerencia nueva (local, nube o IA) la sobrescribe sola.
 *
 * Persistencia en el aparato (localStorage), por clave del sitio
 * donde aprueba: mensaje del inbox, status de una reserva/tramo,
 * o mensaje del viaje. En el inbox además se guarda en
 * draft_reply de la fila (nube) al tocar SAVE EDIT.
 * Funciones puras de mapa para el harness; load/save/clear son la
 * cáscara de localStorage.
 */
export const EDITED_DRAFT_KEY = "claris_edited_reply_v1"

export type EditedDrafts = Record<string, string>

export function parseEditedDrafts(raw: string | null | undefined): EditedDrafts {
  try {
    const p = JSON.parse(raw || "null") as unknown
    if (!p || typeof p !== "object" || Array.isArray(p)) return {}
    const out: EditedDrafts = {}
    for (const [k, v] of Object.entries(p as Record<string, unknown>)) {
      if (typeof v === "string" && v.trim()) out[k] = v
    }
    return out
  } catch {
    return {}
  }
}

export function withEditedDraft(map: EditedDrafts, key: string, text: string): EditedDrafts {
  const next = { ...map }
  if (text.trim()) next[key] = text
  else delete next[key]
  const keys = Object.keys(next)
  if (keys.length > 100) for (const k of keys.slice(0, keys.length - 100)) delete next[k]
  return next
}

export function withoutEditedDraft(map: EditedDrafts, key: string): EditedDrafts {
  if (!(key in map)) return map
  const next = { ...map }
  delete next[key]
  return next
}

/**
 * Qué texto se muestra al abrir: la edición guardada de Miguel
 * gana sobre el draft de la nube y sobre cualquier sugerencia
 * recién generada. Sin edición guardada, manda la nube; sin nube,
 * la sugerencia generada.
 */
export function resolveReplyDraft(opts: {
  savedEdit?: string | null
  cloudDraft?: string | null
  generated?: string | null
}): string {
  if ((opts.savedEdit || "").trim()) return opts.savedEdit as string
  if ((opts.cloudDraft || "").trim()) return opts.cloudDraft as string
  return opts.generated || ""
}

/** Una sugerencia que llega tarde solo se aplica si Miguel no
 *  guardó una edición ni está editando en esta sesión. */
export function shouldApplySuggestion(opts: { savedEdit?: string | null; editedInSession?: boolean }): boolean {
  return !(opts.savedEdit || "").trim() && !opts.editedInSession
}

export function loadEditedDraft(key: string): string {
  try {
    if (typeof localStorage === "undefined") return ""
    return parseEditedDrafts(localStorage.getItem(EDITED_DRAFT_KEY))[key] || ""
  } catch {
    return ""
  }
}

export function saveEditedDraft(key: string, text: string): void {
  try {
    if (typeof localStorage === "undefined") return
    const map = withEditedDraft(parseEditedDrafts(localStorage.getItem(EDITED_DRAFT_KEY)), key, text)
    localStorage.setItem(EDITED_DRAFT_KEY, JSON.stringify(map))
  } catch { /* la edición sigue en pantalla y, en inbox, en draft_reply */ }
}

export function clearEditedDraft(key: string): void {
  try {
    if (typeof localStorage === "undefined") return
    const map = withoutEditedDraft(parseEditedDrafts(localStorage.getItem(EDITED_DRAFT_KEY)), key)
    localStorage.setItem(EDITED_DRAFT_KEY, JSON.stringify(map))
  } catch { /* ok */ }
}
