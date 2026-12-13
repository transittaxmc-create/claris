// Guardado con browser storage bloqueado/lleno (Miguel, 2026-12-13,
// foto iPhone: "Error saving: Browser storage is blocked" en TODAY).
//
// Prueba el camino dato -> guardado -> reapertura de storage.ts con un
// localStorage falso: normal, bloqueado (ni leer), cuota llena con
// duplicado de respaldo (debe recuperarse soltando el duplicado) y
// cuota llena sin nada que soltar (error honesto "full", lectura viva).
import assert from "node:assert/strict"
import test from "node:test"
import {
  loadTrips,
  saveTrips,
  loadExpenses,
  saveExpenses,
  safeLocal,
  localStorageWritable,
} from "../components/copiloto/storage"

class FakeStorage {
  map = new Map<string, string>()
  quotaBytes = Infinity
  blocked = false
  get length() {
    return this.map.size
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null
  }
  getItem(k: string) {
    if (this.blocked) throw new Error("blocked")
    return this.map.has(k) ? this.map.get(k)! : null
  }
  setItem(k: string, v: string) {
    if (this.blocked) throw new Error("blocked")
    const next = new Map(this.map)
    next.set(k, String(v))
    let total = 0
    for (const [key, val] of next) total += key.length + val.length
    if (total > this.quotaBytes) {
      const err = new Error("QuotaExceededError: storage full") as Error & { code?: number }
      err.name = "QuotaExceededError"
      err.code = 22
      throw err
    }
    this.map = next
  }
  removeItem(k: string) {
    if (this.blocked) throw new Error("blocked")
    this.map.delete(k)
  }
}

const fake = new FakeStorage()
;(globalThis as any).localStorage = fake

function trip(id: string, earnings = 90) {
  return {
    id,
    platform: "Uber",
    isVoucher: false,
    earnings,
    extraCash: 0,
    tips: 10,
    toll: 0,
    platformFee: 0,
    pickup: "A",
    dropoff: "B",
    time: "10:00",
    ref: "",
    status: "pending",
  } as any
}

function reset() {
  fake.map.clear()
  fake.quotaBytes = Infinity
  fake.blocked = false
}

test("storage normal: guarda y al reabrir está", () => {
  reset()
  assert.equal(saveTrips([trip("t1")]).ok, true)
  const back = loadTrips()
  assert.equal(back?.length, 1)
  assert.equal(back?.[0].id, "t1")
  assert.equal(back?.[0].earnings, 90)
})

test("storage bloqueado de verdad: error honesto, sin inventar datos", () => {
  reset()
  fake.blocked = true
  assert.equal(safeLocal(), null)
  const res = saveTrips([trip("t1")])
  assert.equal(res.ok, false)
  assert.equal(res.error, "Browser storage is blocked")
  assert.equal(loadTrips(), null)
})

test("cuota llena: la LECTURA sigue viva (no se descarta lo guardado)", () => {
  reset()
  assert.equal(saveTrips([trip("viejo")]).ok, true)
  // Cuota justo por debajo de lo ya usado: ni la sonda de 1 byte cabe.
  let used = 0
  for (const [k, v] of fake.map) used += k.length + v.length
  fake.quotaBytes = used - 1
  assert.equal(localStorageWritable(), false)
  // Antes: safeLocal() null -> loadTrips() null -> app vacía -> riesgo
  // de pisar la copia buena. Ahora lo guardado se sigue leyendo.
  const back = loadTrips()
  assert.equal(back?.length, 1)
  assert.equal(back?.[0].id, "viejo")
})

test("cuota llena con duplicado: se suelta el duplicado y lo nuevo guarda", () => {
  reset()
  assert.equal(saveTrips([trip("t1")]).ok, true)
  assert.ok(fake.map.has("ic_tip_tracker_backup"), "hay duplicado de respaldo")
  let used = 0
  for (const [k, v] of fake.map) used += k.length + v.length
  // Sin sitio para crecer, pero soltando el duplicado sí cabe lo nuevo.
  fake.quotaBytes = used
  const res = saveTrips([trip("t1"), trip("t2", 120)])
  assert.equal(res.ok, true, res.error)
  const back = loadTrips()
  assert.deepEqual(back?.map((t) => t.id).sort(), ["t1", "t2"])
})

test("cuota llena sin nada que soltar: error 'full' honesto, lectura viva", () => {
  reset()
  fake.quotaBytes = 10
  const res = saveTrips([trip("grande")])
  assert.equal(res.ok, false)
  assert.equal(res.error, "Browser storage is full")
})

test("payload grande: guarda, reabre y no pierde ítems", () => {
  reset()
  const many = Array.from({ length: 2000 }, (_, i) => trip(`t${i}`, i))
  assert.equal(saveTrips(many).ok, true)
  assert.equal(loadTrips()?.length, 2000)
})

test("gastos: mismo camino (normal + cuota con duplicado)", () => {
  reset()
  const exp = [{ id: "e1", amount: 40 }] as any
  assert.equal(saveExpenses(exp).ok, true)
  assert.equal(loadExpenses()?.[0].id, "e1")
  let used = 0
  for (const [k, v] of fake.map) used += k.length + v.length
  fake.quotaBytes = used
  const res = saveExpenses([{ id: "e1", amount: 40 }, { id: "e2", amount: 5 }] as any)
  assert.equal(res.ok, true, res.error)
  assert.equal(loadExpenses()?.length, 2)
})
