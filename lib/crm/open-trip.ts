/**
 * §288B (Miguel 2026-12-21 10:28–10:30 EST, foto Samsung): al
 * completar el viaje la pantalla cayó al error boundary; BACK no
 * hacía nada y RETRY lo botaba a TODAY perdiendo el viaje.
 * El viaje abierto se recuerda (id + hora) para que la pantalla
 * de error vuelva AL MISMO VIAJE: BACK y RETRY reabren ese viaje,
 * nunca TODAY sin contexto.
 */
export const OPEN_TRIP_KEY = "claris_open_trip_v1"
export const OPEN_TRIP_MAX_AGE_MS = 30 * 60 * 1000

export function tripRecoveryUrl(id: string): string {
  return `/?trip=${encodeURIComponent(id)}`
}

export function parseOpenTrip(raw: string | null | undefined, nowMs: number): string {
  try {
    const p = JSON.parse(raw || "null") as { id?: string; at?: number } | null
    if (!p?.id || typeof p.at !== "number") return ""
    if (nowMs - p.at > OPEN_TRIP_MAX_AGE_MS) return ""
    return p.id
  } catch {
    return ""
  }
}

export function rememberOpenTrip(id: string): void {
  try {
    if (typeof sessionStorage === "undefined" || !id) return
    sessionStorage.setItem(OPEN_TRIP_KEY, JSON.stringify({ id, at: Date.now() }))
  } catch { /* ok */ }
}

export function readOpenTrip(): string {
  try {
    if (typeof sessionStorage === "undefined") return ""
    return parseOpenTrip(sessionStorage.getItem(OPEN_TRIP_KEY), Date.now())
  } catch {
    return ""
  }
}

export function clearOpenTrip(): void {
  try {
    if (typeof sessionStorage === "undefined") return
    sessionStorage.removeItem(OPEN_TRIP_KEY)
  } catch { /* ok */ }
}
