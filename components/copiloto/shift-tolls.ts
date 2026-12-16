// Diario de peajes del TURNO (Miguel, 2026-10-29).
//
// La detección GPS dentro de un viaje ya vive en el viaje mismo (toll +
// nota "[Oct 29 · 14:35] Estación - $X.XX"). Pero Miguel pasaba peajes
// ENTRE trabajos — sin viaje activo — y esas pasadas se perdían ("a veces
// no se calcula"). Este diario guarda las pasadas detectadas con el turno
// prendido y SIN viaje activo, para que:
//  - el contador de TODAY (día/semana) cuente TODO lo del día, no solo lo
//    que cayó dentro de un trabajo;
//  - el bill semanal de E-ZPass (viernes) sume también estas pasadas;
//  - TOLL AUDIT las cruce contra el statement como parte del log GPS
//    (label SHIFT) — nada se pierde en silencio.
//
// Sin duplicados: una pasada dentro de un viaje NUNCA entra aquí (la
// registra el viaje), y a nivel turno la misma plaza no se anota dos
// veces dentro de la ventana de enfriamiento (ver copiloto-app).
// Vive en la nube (finance cloud) como el resto del dinero: la clave está
// en FINANCE_CLOUD_KEYS.

export interface ShiftToll {
  id: string
  /** Día local YYYY-MM-DD de la pasada. */
  date: string
  /** Hora local "HH:MM" (24h). */
  time: string
  /** Nombre de la plaza, igual que en toll-plazas-2026. */
  plaza: string
  /** Monto E-ZPass 2026; null = sistema ticket ("check E-ZPass statement"). */
  amount: number | null
  /** §280 modo de pago: ezpass | rental (TollPass) | cash. */
  mode?: string
  direction?: string
}

export const SHIFT_TOLLS_KEY = "claris_shift_tolls_v1"
/** Avisa a las pantallas que el diario cambió (contador de TODAY). */
export const SHIFT_TOLLS_EVENT = "claris:shift-tolls-changed"

export function loadShiftTolls(): ShiftToll[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SHIFT_TOLLS_KEY) || "[]")
    if (!Array.isArray(raw)) return []
    return raw.filter(
      (t): t is ShiftToll =>
        t && typeof t === "object" && typeof t.date === "string" && typeof t.plaza === "string"
    )
  } catch {
    return []
  }
}

export function saveShiftTolls(list: ShiftToll[]): void {
  try {
    localStorage.setItem(SHIFT_TOLLS_KEY, JSON.stringify(list))
  } catch {}
  try {
    window.dispatchEvent(new Event(SHIFT_TOLLS_EVENT))
  } catch {}
}

export function addShiftTolls(entries: ShiftToll[]): void {
  if (entries.length === 0) return
  saveShiftTolls([...loadShiftTolls(), ...entries])
}

/** Suma de montos conocidos (los de monto null cuentan como pasada, no como $). */
export function sumShiftTolls(list: ShiftToll[]): number {
  return Math.round(list.reduce((s, t) => s + (Number(t.amount) || 0), 0) * 100) / 100
}

/** §280 siembra única Verrazzano 2026-12-16 (Miguel en vivo 12:18 EST:
 *  «Tiene que poner el Verrazano que ya pasamos»). La versión vieja no
 *  persistía fix (claris_last_toll_fix_v1 nace en §280), así que el
 *  catch-up por traza no puede recuperar esa pasada: se siembra SOLO
 *  esta pasada real confirmada por Miguel con ubicación reportada
 *  40.605980,-74.046988 ~12:10 EST, una sola vez, sin duplicar si ya
 *  existe Verrazzano ese día en el diario. Ventana corta: inerte
 *  después del 2026-12-20. */
export const VERRAZZANO_SEED_KEY = "claris_seed_verrazzano_20261216_v1"
export function verrazzanoSeedEntry(existing: ShiftToll[], now: Date = new Date()): ShiftToll | null {
  const t = now.getTime()
  if (t < new Date("2026-12-16T12:10:00").getTime() || t > new Date("2026-12-20T23:59:59").getTime()) return null
  if (existing.some((e) => e.date === "2026-12-16" && /verrazzano/i.test(e.plaza))) return null
  return {
    id: "seed-20261216-verrazzano-1210",
    date: "2026-12-16", time: "12:10",
    plaza: "Verrazzano-Narrows Bridge",
    amount: 12.03, mode: "rental", direction: "westbound",
  }
}
