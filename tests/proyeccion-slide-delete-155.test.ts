import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

// §155 — Deslizar para borrar UNA línea de Proyecciones (Miguel,
// 2026-12-10: "esa transacción del día once yo la quiero borrar. Yo lo
// deslizo y esa transacción de ese día se va… se borra de la pantalla
// y se borra donde quiera que esté guardada"). Camino completo:
// dato → borrado local → tombstone → sync contra copia vieja de la
// nube (Supabase) → no resucita. Saldos recalculan sin esa línea.

const store = new Map<string, string>()
;(globalThis as any).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
}
;(globalThis as any).window = { dispatchEvent: () => true }

import { deleteProjectionLine } from "../components/copiloto/proyeccion-delete.ts"
import { collectLocalFinance, applyMergedFinance, FINANCE_LEDGER_KEY } from "../components/copiloto/finance-sync.ts"
import { mergeFinance } from "../lib/sync.ts"
import { buildForecast } from "../components/copiloto/dinero-forecast.ts"

const entry = (id: string, date: string, amount: number, description = "Receivable · Uber") => ({
  id, date, description, source: "trip", sourceLabel: description,
  type: "income", status: "projected", amount, category: "Income",
})

const fcOf = (entries: any[], schedules: any[] = [], overrides: any[] = []) =>
  buildForecast({
    today: "2026-12-10", horizonDays: 30, startBalance: 0,
    entries, schedules, overrides, bills: [], bankTxs: [],
    dismissedPaid: [], checkedRows: {},
  } as any)

test("§155 borrar una entrada: sale del teléfono, las demás intactas, saldo recalcula", () => {
  store.clear()
  const rows = [
    entry("claris:cobro:2026-12-10:uber", "2026-12-10", 660.57),
    entry("claris:cobro:2026-12-10:classic-ryde", "2026-12-10", 81.9, "Receivable · Classic Ryde"),
    entry("e-dia-11", "2026-12-11", 100, "Pago día 11"),
  ]
  store.set(FINANCE_LEDGER_KEY, JSON.stringify(rows))
  assert.equal(fcOf(rows).end, 842.47)
  const done = deleteProjectionLine({ entry: { id: "e-dia-11" }, date: "2026-12-11" })
  assert.equal(done, "entry")
  const left = JSON.parse(store.get(FINANCE_LEDGER_KEY)!)
  assert.deepEqual(left.map((e: any) => e.id), [rows[0].id, rows[1].id])
  assert.equal(fcOf(left).end, 742.47) // 660.57 + 81.90, sin el día 11
})

test("§155 cobro borrado deja su lápida: Earnings no lo regenera solo", () => {
  const done = deleteProjectionLine({ entry: { id: "claris:cobro:2026-12-10:uber" }, date: "2026-12-10" })
  assert.equal(done, "entry")
  const lapidas = JSON.parse(store.get("claris_cobro_deleted_v1") || "{}")
  assert.ok(lapidas["claris:cobro:2026-12-10:uber"], "lápida del cobro")
  assert.equal(JSON.parse(store.get(FINANCE_LEDGER_KEY)!).length, 1)
})

test("§155 sync contra copia vieja de Supabase: la línea borrada NO resucita", () => {
  store.clear()
  const rows = [entry("e-1", "2026-12-11", 100), entry("e-2", "2026-12-12", 50)]
  store.set(FINANCE_LEDGER_KEY, JSON.stringify(rows))
  // Foto de sync con ambas estampadas (como tras un sync real).
  const cloudBefore = collectLocalFinance(null, "2026-12-10T12:00:00.000Z")!
  applyMergedFinance(cloudBefore)
  // Miguel desliza y borra la del día 11.
  deleteProjectionLine({ entry: { id: "e-1" }, date: "2026-12-11" }, null, "2026-12-10T18:00:00.000Z")
  const local = collectLocalFinance(null, "2026-12-10T18:01:00.000Z")!
  assert.ok(local.deletedLedger!["e-1"], "tombstone viaja en el sync")
  // La nube todavía trae la copia vieja con e-1: la mezcla la mata.
  const merged = mergeFinance(local, cloudBefore)
  assert.deepEqual(merged.ledger!.map((t) => t.id), ["e-2"])
  // Cerrar/reabrir: aplicar la mezcla y volver a sincronizar contra la
  // misma copia vieja — sigue sin resucitar.
  applyMergedFinance(merged)
  const again = mergeFinance(collectLocalFinance(null, "2026-12-10T19:00:00.000Z")!, cloudBefore)
  assert.deepEqual(again.ledger!.map((t) => t.id), ["e-2"])
  assert.deepEqual(JSON.parse(store.get(FINANCE_LEDGER_KEY)!).map((e: any) => e.id), ["e-2"])
})

test("§155 tombstone durable aunque la foto de sync se pierda", () => {
  store.clear()
  const rows = [entry("e-9", "2026-12-11", 100)]
  store.set(FINANCE_LEDGER_KEY, JSON.stringify(rows))
  const cloudBefore = collectLocalFinance(null, "2026-12-10T12:00:00.000Z")!
  // Sin foto previa en este teléfono (nunca estampada): el borrado
  // igual deja tombstone directo en el estado de sync (§142).
  deleteProjectionLine({ entry: { id: "e-9" }, date: "2026-12-11" }, null, "2026-12-10T18:00:00.000Z")
  const local = collectLocalFinance(null, "2026-12-10T18:01:00.000Z")!
  assert.ok(local.deletedLedger!["e-9"])
  assert.deepEqual(mergeFinance(local, cloudBefore).ledger, [])
})

test("§155 recurrente: borrar la línea del día 11 solo quita ese día", () => {
  store.clear()
  const sched = {
    id: "s-1", kind: "expense", description: "Leasing", category: "Auto",
    amount: 924, startDate: "2026-12-11", frequency: "weekly",
    nextDate: "2026-12-11", active: true,
  } as any
  const before = fcOf([], [sched]).lines.filter((l: any) => l.scheduleId === "s-1")
  assert.ok(before.some((l: any) => l.date === "2026-12-11"))
  assert.ok(before.some((l: any) => l.date === "2026-12-18"))
  const done = deleteProjectionLine({ scheduleId: "s-1", date: "2026-12-11" })
  assert.equal(done, "occurrence")
  const ovs = JSON.parse(store.get("claris_schedule_overrides")!)
  assert.deepEqual(ovs, [{ scheduleId: "s-1", date: "2026-12-11", skip: true }])
  const after = fcOf([], [sched], ovs).lines.filter((l: any) => l.scheduleId === "s-1")
  assert.ok(!after.some((l: any) => l.date === "2026-12-11"), "día 11 fuera")
  assert.ok(after.some((l: any) => l.date === "2026-12-18"), "los demás días siguen")
  // El override viaja en el sync al documento finance (blob).
  const local = collectLocalFinance(null, "2026-12-10T18:01:00.000Z")!
  assert.match(local.blobs!["claris_schedule_overrides"].value, /"skip":true/)
})

test("§155 línea no borrable (sin entrada ni recurrente) no toca nada", () => {
  store.clear()
  assert.equal(deleteProjectionLine({ date: "2026-12-10" }), null)
  assert.equal(store.size, 0)
})

test("§155 gesto en pantalla: slide revela Delete, scroll vertical y tap intactos", () => {
  const foto = readFileSync("components/copiloto/proyeccion-foto1.tsx", "utf8")
  assert.match(foto, /Slide a line left to delete it/)
  assert.match(foto, /onPointerMove/)
  assert.match(foto, /touchAction: "pan-y"/) // el scroll vertical no se rompe
  assert.match(foto, /borrarLinea\(line\)/)
  assert.match(foto, />\s*Delete\s*<\/button>/)
  // El tap normal sigue abriendo Edit y el check circle sigue ahí.
  assert.match(foto, /setEditing\(line\)/)
  assert.match(foto, /toggleCheck\(line\)/)
  // §154 sigue en el mismo paquete: fecha pequeña debajo del nombre.
  assert.match(foto, /from \$\{fmtFechaL\(line\.originalDate\)\} · pending/)
})

test("§155 total semanal intacto: la línea borrada sale de WEEK IN/OUT/NET y el saldo recalcula", () => {
  store.clear()
  // Misma regla de la banda semanal en pantalla: suma las líneas
  // visibles de la semana (lunes–domingo), sin peajes (viven solo en
  // WEEKLY TOLLS) y sin líneas marcadas con check.
  const weekTotals = (entries: any[]) => {
    const lines = fcOf(entries).lines.filter(
      (l: any) => l.date >= "2026-12-07" && l.date <= "2026-12-13" && !/toll|peaje|e-?z-?pass/i.test(l.label || ""),
    )
    const inn = lines.reduce((a: number, l: any) => a + (!l.checked && l.amount > 0 ? l.amount : 0), 0)
    const out = lines.reduce((a: number, l: any) => a + (!l.checked && l.amount < 0 ? Math.abs(l.amount) : 0), 0)
    return { inn: Math.round(inn * 100) / 100, out: Math.round(out * 100) / 100, net: Math.round((inn - out) * 100) / 100 }
  }
  const rows = [
    entry("claris:cobro:2026-12-10:uber", "2026-12-10", 660.57),
    entry("claris:cobro:2026-12-10:classic-ryde", "2026-12-10", 81.9, "Receivable · Classic Ryde"),
    entry("e-dia-11", "2026-12-11", 100, "Pago día 11"),
    { ...entry("e-gasto-11", "2026-12-11", 40, "Gasto día 11"), type: "expense" },
  ]
  store.set(FINANCE_LEDGER_KEY, JSON.stringify(rows))
  assert.deepEqual(weekTotals(rows), { inn: 842.47, out: 40, net: 802.47 })
  // Miguel desliza y borra la línea del día 11: sale del total
  // semanal y el saldo se recalcula sin ella. Nada más se mueve.
  deleteProjectionLine({ entry: { id: "e-dia-11" }, date: "2026-12-11" })
  const left = JSON.parse(store.get(FINANCE_LEDGER_KEY)!)
  assert.deepEqual(weekTotals(left), { inn: 742.47, out: 40, net: 702.47 })
  assert.equal(fcOf(left).end, 702.47)
  // La banda semanal en pantalla sigue igual que ahora:
  // WEEK IN / OUT / NET + WEEKLY TOLLS, sin tocar.
  const foto = readFileSync("components/copiloto/proyeccion-foto1.tsx", "utf8")
  assert.match(foto, /WEEK IN /)
  assert.match(foto, />OUT </)
  assert.match(foto, />NET </)
  assert.match(foto, /WEEKLY TOLLS/)
  assert.match(foto, /buildWeekRecord\(weekStartIso, tollData\.trips/)
})

test("§155 alcance: borra SOLO la línea de Proyecciones — no el viaje en Earnings ni el Libro", () => {
  store.clear()
  // Viaje en Earnings y entrada del Libro viven en sus propias claves:
  // el slide-delete no las toca (la línea no pasa sola a contabilidad;
  // al cuadrar la semana se reconcilia y muere como record, o sigue
  // pendiente — borrarla aquí no borra el viaje ni el Libro).
  store.set("claris_trips_v1", JSON.stringify([{ id: "trip-uber-1", platform: "Uber", earnings: 660.57 }]))
  store.set("claris_libro_entries_v1", JSON.stringify([{ id: "libro-1", amount: 660.57 }]))
  store.set(FINANCE_LEDGER_KEY, JSON.stringify([entry("claris:cobro:2026-12-10:uber", "2026-12-10", 660.57)]))
  deleteProjectionLine({ entry: { id: "claris:cobro:2026-12-10:uber" }, date: "2026-12-10" })
  assert.equal(JSON.parse(store.get(FINANCE_LEDGER_KEY)!).length, 0)
  assert.deepEqual(JSON.parse(store.get("claris_trips_v1")!), [{ id: "trip-uber-1", platform: "Uber", earnings: 660.57 }])
  assert.deepEqual(JSON.parse(store.get("claris_libro_entries_v1")!), [{ id: "libro-1", amount: 660.57 }])
  // En código, el borrado solo escribe: libro de Proyecciones,
  // overrides, estado de sync (tombstone) y lápida del cobro.
  const src = readFileSync("components/copiloto/proyeccion-delete.ts", "utf8")
  const writes = [...src.matchAll(/setItem\(([A-Z_]+)/g)].map((m) => m[1]).sort()
  assert.deepEqual(writes, ["FINANCE_LEDGER_KEY", "FINANCE_SYNC_STATE_KEY", "SCHEDULE_OVERRIDES_KEY"])
  assert.doesNotMatch(src, /from "\.\/storage"|from "\.\/libro|loadTrips|saveTrips/)
})
