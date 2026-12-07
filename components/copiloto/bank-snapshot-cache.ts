// Último snapshot BUENO del banco, guardado en el teléfono (Miguel,
// 2026-11-28): cuando el feed bancario está caído (Blob suspendido, cuota
// de Supabase agotada, Plaid sin responder), la lista de cuentas NO puede
// desaparecer ni los toques morir en silencio — MONEY y DATA → ACCOUNTS
// pintan esta copia, marcada con su fecha, y los switches siguen vivos.
//
// Solo se guarda un snapshot válido y SIN la bandera feedDown, y solo si
// trae cuentas: una respuesta vacía jamás pisa la última copia buena.

export const BANK_SNAPSHOT_CACHE_KEY = "claris_bank_snapshot_cache_v1"

export interface CachedBankSnapshot {
  /** Cuándo se guardó la copia en este teléfono (ISO). */
  savedAt: string
  /** Fecha de los datos del banco (as_of del snapshot), si vino. */
  as_of: string | null
  /** Versión del snapshot (marcas register|balances que manda el
   *  servidor). Con ella el refresco pregunta "¿cambió?" sin bajar el
   *  paquete completo (Miguel, 2026-12-01: "solo lo nuevo"). */
  snapshot_version: string | null
  total_balance: number | null
  accounts: any[]
  transactions: any[]
}

/** ¿La respuesta del snapshot es la forma válida de "feed caído"? */
export function isFeedDownSnapshot(j: any): boolean {
  return !!j && typeof j === "object" && j.feedDown === true
}

/** Guarda el snapshot si es bueno (válido, sin feedDown, con cuentas). */
export function saveBankSnapshotCache(j: any): void {
  try {
    if (!j || typeof j !== "object" || isFeedDownSnapshot(j)) return
    const accounts = Array.isArray(j.accounts) ? j.accounts : null
    if (!accounts || accounts.length === 0) return
    const cache: CachedBankSnapshot = {
      savedAt: new Date().toISOString(),
      as_of: typeof j.as_of === "string" ? j.as_of : null,
      snapshot_version: typeof j.snapshot_version === "string" ? j.snapshot_version : null,
      total_balance: typeof j.total_balance === "number" ? j.total_balance : null,
      accounts,
      transactions: Array.isArray(j.transactions) ? j.transactions : [],
    }
    localStorage.setItem(BANK_SNAPSHOT_CACHE_KEY, JSON.stringify(cache))
  } catch {
    // Sin espacio o sin localStorage: la app sigue con el feed en vivo.
  }
}

export function loadBankSnapshotCache(): CachedBankSnapshot | null {
  try {
    const raw = localStorage.getItem(BANK_SNAPSHOT_CACHE_KEY)
    if (!raw) return null
    const p = JSON.parse(raw)
    if (!p || typeof p !== "object" || !Array.isArray(p.accounts) || p.accounts.length === 0) {
      return null
    }
    return {
      savedAt: typeof p.savedAt === "string" ? p.savedAt : "",
      as_of: typeof p.as_of === "string" ? p.as_of : null,
      snapshot_version: typeof p.snapshot_version === "string" ? p.snapshot_version : null,
      total_balance: typeof p.total_balance === "number" ? p.total_balance : null,
      accounts: p.accounts,
      transactions: Array.isArray(p.transactions) ? p.transactions : [],
    }
  } catch {
    return null
  }
}

/**
 * URL del snapshot con la versión que este teléfono ya tiene, si hay una
 * copia buena guardada: el servidor compara y, si nada cambió, responde
 * solo { changed: false } en vez del paquete completo (Miguel,
 * 2026-12-01: "solo lo nuevo — si hay nuevo, baja; si no hay nuevo, no
 * baja"). Sin copia o sin versión, la URL es la de siempre.
 */
export function bankSnapshotUrl(): string {
  const v = loadBankSnapshotCache()?.snapshot_version
  return v ? `/api/bank/snapshot?since=${encodeURIComponent(v)}` : "/api/bank/snapshot"
}

/**
 * Traduce la respuesta del snapshot: si el servidor dijo "sin cambios"
 * ({ changed: false }) y hay copia guardada, devuelve esa copia con la
 * forma completa de un snapshot (cuentas, movimientos, total y la
 * frescura que calculó el servidor), para que las pantallas pinten
 * exactamente lo mismo que con la bajada completa. Cualquier otra
 * respuesta (paquete completo, feedDown, null) pasa intacta.
 */
export function resolveBankSnapshotResponse(j: any): any {
  if (!j || typeof j !== "object" || j.changed !== false) return j
  const cache = loadBankSnapshotCache()
  if (!cache) return j
  return {
    as_of: typeof j.as_of === "string" ? j.as_of : cache.as_of,
    generated_at: typeof j.generated_at === "string" ? j.generated_at : new Date().toISOString(),
    age_seconds: typeof j.age_seconds === "number" ? j.age_seconds : null,
    stale: typeof j.stale === "boolean" ? j.stale : true,
    freshness: typeof j.freshness === "string" ? j.freshness : "stale",
    total_balance: cache.total_balance,
    accounts: cache.accounts,
    transactions: cache.transactions,
    source: typeof j.source === "string" ? j.source : "cache",
    snapshot_version: cache.snapshot_version,
  }
}

/**
 * Lee el snapshot del banco con TIMEOUT: el fetch nunca cuelga
 * indefinidamente (regla 2026-11-28). Lanza si la red falla, si el
 * servidor no responde OK o si vence el plazo; el llamador decide si la
 * respuesta trae feedDown y cae a la copia guardada.
 *
 * Desde 2026-12-01 manda la versión guardada (bankSnapshotUrl) en vez
 * del viejo cache-buster ?refresh=: si el banco no cambió, el servidor
 * responde unos cientos de bytes y aquí se reconstruye el snapshot
 * desde la copia del teléfono (resolveBankSnapshotResponse).
 */
export async function fetchBankSnapshot(timeoutMs = 15000): Promise<any> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const r = await fetch(bankSnapshotUrl(), {
      cache: "no-store",
      headers: { "Cache-Control": "no-cache" },
      signal: ctrl.signal,
    })
    if (!r.ok) throw new Error(`bank feed failed (${r.status})`)
    return resolveBankSnapshotResponse(await r.json())
  } finally {
    clearTimeout(t)
  }
}

/** "Nov 18" — la fecha visible de los datos viejos. */
export function snapshotDateLabel(iso: string | null | undefined): string {
  if (!iso) return "an earlier date"
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return "an earlier date"
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" })
}
