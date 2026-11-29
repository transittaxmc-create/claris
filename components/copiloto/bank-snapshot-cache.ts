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
      total_balance: typeof p.total_balance === "number" ? p.total_balance : null,
      accounts: p.accounts,
      transactions: Array.isArray(p.transactions) ? p.transactions : [],
    }
  } catch {
    return null
  }
}

/**
 * Lee el snapshot del banco con TIMEOUT: el fetch nunca cuelga
 * indefinidamente (regla 2026-11-28). Lanza si la red falla, si el
 * servidor no responde OK o si vence el plazo; el llamador decide si la
 * respuesta trae feedDown y cae a la copia guardada.
 */
export async function fetchBankSnapshot(timeoutMs = 15000): Promise<any> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const r = await fetch(`/api/bank/snapshot?refresh=${Date.now()}`, {
      cache: "no-store",
      headers: { "Cache-Control": "no-cache" },
      signal: ctrl.signal,
    })
    if (!r.ok) throw new Error(`bank feed failed (${r.status})`)
    return await r.json()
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
