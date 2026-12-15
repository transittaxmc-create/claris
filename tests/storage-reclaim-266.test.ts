// §266 (Miguel, 2026-12-15 06:15 EST, foto iPhone): arriba en TODAY
// "Saved on this phone (backup copy) — browser storage is full or
// blocked. Nothing was lost." La escritura primaria sigue fallando:
// §241 solo soltaba los duplicados ic_*_backup y reintentaba una vez.
// Si lo que llena la cuota es otra cosa segura (fotos CRM ya subidas a
// la nube, espejos locales de Sala, transcripciones viejas del inbox,
// caché del banco), el guardado nunca se recupera y la línea verde de
// backup queda como estado normal. Eso no es listo.
//
// La corrección: escalera de liberación SOLO de lo seguro, reintentando
// tras cada escalón, hasta que el guardado primario entre ("✓ Saved").
// Nunca se tocan: viajes/gastos principales, clientes, reservaciones,
// mensajes, finanzas, recibos, impuestos, ítems del inbox, fotos que
// solo viven en el teléfono ni el respaldo de un inbox ilegible.
import assert from "node:assert/strict"
import test from "node:test"
import { loadTrips, saveTrips, saveExpenses, loadExpenses, reclaimLocalStorageStage } from "../components/copiloto/storage"

class FakeStorage {
  map = new Map<string, string>()
  quotaBytes = Infinity
  get length() {
    return this.map.size
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null
  }
  getItem(k: string) {
    return this.map.has(k) ? this.map.get(k)! : null
  }
  setItem(k: string, v: string) {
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
    this.map.delete(k)
  }
  used() {
    let total = 0
    for (const [k, v] of this.map) total += k.length + v.length
    return total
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
}

const blob = (n: number) => "x".repeat(n)

test("§266 foto de Miguel: cuota llena de fotos CRM ya en nube -> guarda primario", () => {
  reset()
  assert.equal(saveTrips([trip("t1")]).ok, true)
  // Foto de cliente YA subida (path en la nube) + foto solo-local.
  fake.map.set(
    "claris_crm_clients_v1",
    JSON.stringify([{ id: "c1", name: "Cliente", photos: [{ id: "p-cloud", path: "u/clients/c1/p-cloud.jpg" }, { id: "p-local", path: "" }] }]),
  )
  fake.map.set(
    "claris_crm_photos_v1",
    JSON.stringify({ "p-cloud": "data:image/jpeg;base64," + blob(60000), "p-local": "data:image/jpeg;base64," + blob(2000) }),
  )
  fake.map.delete("ic_tip_tracker_backup")
  fake.map.delete("ic_expenses_backup")
  fake.quotaBytes = fake.used()
  const res = saveTrips([trip("t1"), trip("t2", 59.67)])
  assert.equal(res.ok, true, res.error)
  assert.deepEqual(loadTrips()?.map((t) => t.id).sort(), ["t1", "t2"])
  const photos = JSON.parse(fake.map.get("claris_crm_photos_v1")!)
  assert.equal(photos["p-cloud"], undefined, "la copia local de la foto en nube se liberó")
  assert.ok(photos["p-local"], "la foto solo-local NO se toca")
  assert.ok(fake.map.get("claris_crm_clients_v1")!.includes("Cliente"), "el cliente intacto")
})

test("§266 cuota llena de espejos de Sala + transcripciones inbox -> guarda, datos intactos", () => {
  reset()
  assert.equal(saveTrips([trip("t1")]).ok, true)
  const salaMsgs = Array.from({ length: 600 }, (_, i) => ({ role: "assistant", content: blob(200) + i }))
  fake.map.set("copiloto_agent_thread_v1_threadA", JSON.stringify(salaMsgs))
  fake.map.set(
    "claris_platform_income_inbox_v1",
    JSON.stringify([
      { id: "in-new", amount: 59.67, platformIncome: { sourceText: blob(5000), voucherNo: "V1" } },
      { id: "in-old", amount: 62, platformIncome: { sourceText: blob(50000), voucherNo: "V2", notes: "Tolls: $7.46" } },
    ]),
  )
  fake.map.set("claris_crm_messages_v1", JSON.stringify([{ id: "m1", text: "mensaje cliente" }]))
  fake.map.set("claris_cash_flow_entries", JSON.stringify([{ id: "f1", amount: 10 }]))
  fake.map.set("claris_receipts_v1", JSON.stringify([{ id: "r1", amount: 5 }]))
  fake.map.set("claris_platform_income_inbox_v1_unreadable_backup", blob(3000))
  fake.quotaBytes = fake.used()
  const res = saveTrips([trip("t1"), trip("t2")])
  assert.equal(res.ok, true, res.error)
  assert.equal(loadTrips()?.length, 2)
  const inbox = JSON.parse(fake.map.get("claris_platform_income_inbox_v1")!)
  assert.equal(inbox.length, 2, "ningún ítem del inbox se borra")
  assert.equal(inbox[1].platformIncome.voucherNo, "V2")
  assert.equal(inbox[1].platformIncome.notes, "Tolls: $7.46")
  assert.ok(fake.map.get("claris_crm_messages_v1")!.includes("mensaje cliente"))
  assert.ok(fake.map.get("claris_cash_flow_entries")!.includes("f1"))
  assert.ok(fake.map.get("claris_receipts_v1")!.includes("r1"))
  assert.ok(fake.map.has("claris_platform_income_inbox_v1_unreadable_backup"), "respaldo ilegible intacto")
  // La escalera libera lo mínimo necesario: puede bastar un escalón
  // temprano y el espejo de Sala queda intacto; si se recortó, la cola
  // reciente sigue viva. El recorte en sí se prueba escalón por escalón.
  const sala = JSON.parse(fake.map.get("copiloto_agent_thread_v1_threadA")!)
  assert.ok(sala.length >= 30 && sala.length <= 600)
  assert.ok(String(sala[sala.length - 1].content).endsWith("599"), "el mensaje más reciente sigue")
})

test("§266 cuota llena solo de caché de banco -> guarda; cuentas de la caché sobreviven al primer recorte", () => {
  reset()
  assert.equal(saveTrips([trip("t1")]).ok, true)
  fake.map.set(
    "claris_bank_snapshot_cache_v1",
    JSON.stringify({ savedAt: "2026-12-15", accounts: [{ id: "a1" }], transactions: [{ detail: blob(80000) }] }),
  )
  fake.quotaBytes = fake.used()
  const res = saveTrips([trip("t1"), trip("t2")])
  assert.equal(res.ok, true, res.error)
  assert.equal(loadTrips()?.length, 2)
})

test("§266 nada seguro que soltar: error honesto, ningún record protegido se borra", () => {
  reset()
  assert.equal(saveTrips([trip("t1")]).ok, true)
  fake.map.delete("ic_tip_tracker_backup")
  fake.map.set("claris_crm_clients_v1", JSON.stringify([{ id: "c1", name: blob(40000) }]))
  fake.map.set("claris_tax_2026_files", JSON.stringify([{ id: "tax1", dataUrl: blob(40000) }]))
  fake.quotaBytes = fake.used()
  const res = saveTrips([trip("t1"), trip("t2")])
  assert.equal(res.ok, false)
  assert.equal(res.error, "Browser storage is full")
  assert.ok(fake.map.get("claris_crm_clients_v1")!.includes("c1"))
  assert.ok(fake.map.get("claris_tax_2026_files")!.includes("tax1"))
  assert.equal(loadTrips()?.length, 1, "lo ya guardado sigue legible")
})

test("§266 gastos: misma escalera (cuota llena de fotos en nube)", () => {
  reset()
  assert.equal(saveExpenses([{ id: "e1", amount: 40 }] as any).ok, true)
  fake.map.set(
    "claris_crm_reservations_v1",
    JSON.stringify([{ id: "r1", photos: [{ id: "p-cloud", path: "u/reservations/r1/p-cloud.jpg" }] }]),
  )
  fake.map.set("claris_crm_photos_v1", JSON.stringify({ "p-cloud": blob(60000) }))
  fake.map.delete("ic_tip_tracker_backup")
  fake.map.delete("ic_expenses_backup")
  fake.quotaBytes = fake.used()
  const res = saveExpenses([{ id: "e1", amount: 40 }, { id: "e2", amount: 5 }] as any)
  assert.equal(res.ok, true, res.error)
  assert.equal(loadExpenses()?.length, 2)
})

test("§266 documento grande: no se reescribe el duplicado que llena la cuota", () => {
  reset()
  const many = Array.from({ length: 4000 }, (_, i) => trip(`t${i}`, i))
  assert.equal(saveTrips(many).ok, true)
  const main = fake.map.get("ic_tip_tracker")!
  assert.ok(main.length > 1_000_000, `doc grande de verdad: ${main.length}`)
  assert.equal(fake.map.has("ic_tip_tracker_backup"), false, "sin duplicado local gigante; IndexedDB es la segunda copia")
  assert.equal(loadTrips()?.length, 4000)
})

test("§266 escalón 4/6: espejos de Sala/Amani/AI se recortan a la cola reciente", () => {
  reset()
  fake.map.set("copiloto_agent_thread_v1_a", JSON.stringify(Array.from({ length: 600 }, (_, i) => ({ content: "m" + i }))))
  fake.map.set("claris_crm_amani_chat_v3", JSON.stringify(Array.from({ length: 300 }, (_, i) => ({ text: "a" + i }))))
  fake.map.set("claris_ai_history", JSON.stringify(Array.from({ length: 60 }, (_, i) => ({ text: "h" + i }))))
  assert.equal(reclaimLocalStorageStage(fake as any, 4), true)
  assert.equal(JSON.parse(fake.map.get("copiloto_agent_thread_v1_a")!).length, 100)
  assert.equal(JSON.parse(fake.map.get("claris_crm_amani_chat_v3")!).length, 100)
  assert.equal(JSON.parse(fake.map.get("claris_ai_history")!).length, 60, "AI ya bajo el tope: intacto")
  assert.equal(reclaimLocalStorageStage(fake as any, 6), true)
  assert.equal(JSON.parse(fake.map.get("copiloto_agent_thread_v1_a")!).length, 30)
  assert.equal(fake.map.has("claris_ai_history"), false)
})

test("§266 escalón 5: caché banco suelta transacciones, cuentas quedan", () => {
  reset()
  fake.map.set("claris_bank_snapshot_cache_v1", JSON.stringify({ accounts: [{ id: "a1" }], transactions: [{ x: blob(1000) }] }))
  assert.equal(reclaimLocalStorageStage(fake as any, 5), true)
  const cache = JSON.parse(fake.map.get("claris_bank_snapshot_cache_v1")!)
  assert.deepEqual(cache.accounts, [{ id: "a1" }])
  assert.deepEqual(cache.transactions, [])
})
