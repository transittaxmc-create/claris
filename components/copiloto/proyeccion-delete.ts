// §155 — Deslizar para borrar UNA línea de Proyecciones (Miguel,
// 2026-12-10 ~13:29–13:32 EST: "esa transacción del día once yo la
// quiero borrar. Yo lo deslizo y esa transacción de ese día se va…
// o la línea que yo quiera, una por una… se borra de la pantalla y
// se borra donde quiera que esté guardada").
//
// Dónde está guardada cada línea (lo que se le explicó a Miguel):
//   - Entrada del libro (incl. cobros Receivable de Earnings): vive en
//     el teléfono (claris_cash_flow_entries) y viaja al documento
//     finance de Supabase por el sync. Borrarla aquí la quita del
//     teléfono, deja tombstone durable (§142) para que el sync la
//     borre también en Supabase y NO resucite al sincronizar ni al
//     reabrir, y si es un cobro deja su lápida claris_cobro_deleted_v1
//     para que Earnings no lo regenere solo (solo el botón §153 lo
//     trae de vuelta, si Miguel lo aprieta).
//   - Ocurrencia de un recurrente (esa fecha, ej. el día 11): la línea
//     se borra con un override "skip" de esa sola fecha
//     (claris_schedule_overrides, que viaja en el sync al documento
//     finance). El recurrente sigue vivo en sus demás fechas: Miguel
//     borra UNA línea, no todo el recurrente (eso sigue en Edit →
//     Delete recurring).
// Solo esa línea: las demás filas, montos y saldos no se tocan; los
// saldos/semana se recalculan solos porque el forecast relee el libro.

import { FINANCE_LEDGER_KEY, FINANCE_SYNC_STATE_KEY } from "./finance-sync"
import { SCHEDULE_OVERRIDES_KEY } from "./dinero-forecast"
import { marcarCobroBorrado } from "./cash-flow-store"

type StorageLike = Pick<Storage, "getItem" | "setItem">

export interface DeletableLine {
  entry?: { id: string } | null
  scheduleId?: string | null
  date: string
}

function storage(s?: StorageLike | null): StorageLike | null {
  if (s) return s
  try {
    return typeof localStorage === "undefined" ? null : localStorage
  } catch {
    return null
  }
}

function readList(ls: StorageLike, key: string): Record<string, any>[] {
  try {
    const parsed = JSON.parse(ls.getItem(key) || "[]")
    return Array.isArray(parsed) ? parsed.filter((x) => x && typeof x === "object") : []
  } catch {
    return []
  }
}

/** Tombstone durable §142: se escribe directo en el estado de sync,
 *  así el borrado viaja a Supabase aunque la "foto" de sync se pierda
 *  o la entrada nunca haya quedado estampada en ella. */
function stampLedgerTombstone(ls: StorageLike, id: string, now: string): void {
  try {
    const raw = ls.getItem(FINANCE_SYNC_STATE_KEY)
    const state = raw ? JSON.parse(raw) : {}
    const obj = state && typeof state === "object" && !Array.isArray(state) ? state : {}
    const deleted =
      obj.deletedLedger && typeof obj.deletedLedger === "object" && !Array.isArray(obj.deletedLedger)
        ? obj.deletedLedger
        : {}
    deleted[id] = now
    obj.deletedLedger = deleted
    ls.setItem(FINANCE_SYNC_STATE_KEY, JSON.stringify(obj))
  } catch {}
}

/**
 * Borra UNA línea de Proyecciones del almacenamiento local (y deja
 * todo listo para que el sync la borre del documento finance en
 * Supabase sin que resucite). Devuelve qué se borró, o null si la
 * línea no es borrable (ej. Balance Account, bandas, peajes).
 */
export function deleteProjectionLine(
  line: DeletableLine,
  s?: StorageLike | null,
  now: string = new Date().toISOString(),
): "entry" | "occurrence" | null {
  const ls = storage(s)
  if (!ls || !line) return null

  if (line.entry?.id) {
    const id = String(line.entry.id)
    // Lápida del cobro primero (igual que Edit → Delete): que Earnings
    // no lo regenere solo; solo el botón §153 lo trae de vuelta.
    if (id.startsWith("claris:cobro:")) marcarCobroBorrado(id)
    const next = readList(ls, FINANCE_LEDGER_KEY).filter((e) => String(e.id) !== id)
    try {
      ls.setItem(FINANCE_LEDGER_KEY, JSON.stringify(next))
    } catch {
      return null
    }
    stampLedgerTombstone(ls, id, now)
    return "entry"
  }

  if (line.scheduleId) {
    const date = String(line.date || "").slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
    const ovs = readList(ls, SCHEDULE_OVERRIDES_KEY).filter(
      (o) => !(o.scheduleId === line.scheduleId && o.date === date),
    )
    ovs.push({ scheduleId: line.scheduleId, date, skip: true })
    try {
      ls.setItem(SCHEDULE_OVERRIDES_KEY, JSON.stringify(ovs))
    } catch {
      return null
    }
    return "occurrence"
  }

  return null
}
