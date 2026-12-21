import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { earnedBreakdown } from "../lib/crm/earned-today.ts"
import { elapsedWaitMinutes } from "../lib/crm/trip-timing.ts"

/** §290 — Miguel 2026-12-21 13:24 EST, foto TRIPS: Earned today
 *  $335.00, Cash $335, Trips today 1. Record real Shah (solo lectura):
 *  fare $90, tolls $0, tip $0, cashTendered $200, cashChange $17,
 *  arrivedAt 2026-12-21T14:03:44Z (9:03 AM EST), paid/completed
 *  updatedAt 2026-12-21T15:52:29Z (10:52 AM EST). Foto 1:24 PM EST:
 *  espera viva 260 min − 15 gracia = $245; $90 + $245 = $335. */
const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8")
const shah = {
  fare: 90, tolls: 0, tipAmount: 0, paid: true, paymentMethod: "Efectivo",
  cashTendered: 200, cashChange: 17, status: "Completed", stage: "onboard",
  arrivedAt: "2026-12-21T14:03:44.05Z", updatedAt: "2026-12-21T15:52:29.027Z",
}
const PHOTO_MS = Date.parse("2026-12-21T18:24:00Z") // 1:24 PM EST

test("§290 causa $335: reloj vivo daba 260 min; congelado al cierre da 108", () => {
  const live = Math.floor((PHOTO_MS - Date.parse(shah.arrivedAt)) / 60_000)
  assert.equal(live, 260)
  assert.equal(90 + (live - 15), 335)
  assert.equal(elapsedWaitMinutes(shah, PHOTO_MS), 108)
  // Horas después tampoco crece.
  assert.equal(elapsedWaitMinutes(shah, PHOTO_MS + 6 * 3600e3), 108)
})

test("§290 Shah: Earned = cobrado $183, desglose suma exacto y visible", () => {
  // §290: waiting automático NO cobra — sin minutos escritos por
  // Miguel, waitFee = 0 y el recibo ya no pinta Waiting $249.
  const b = earnedBreakdown(shah, 0)
  assert.equal(b.earned, 183) // $200 recibido − $17 cambio registrado
  assert.deepEqual(b.lines, [
    { label: "Fare", amount: 90 },
    { label: "Extra collected", amount: 93 },
  ])
  assert.equal(b.lines.reduce((s, l) => s + l.amount, 0), b.earned)
  assert.equal(b.received, 200); assert.equal(b.changeBack, 17)
})

test("§290 KEEP AS TIP: tip cuenta una vez, ganado = recibido", () => {
  const r = { fare: 180, tipAmount: 17, tolls: 3, tollsIncludeInReceiptTotal: false, paid: true, paymentMethod: "Efectivo", cashTendered: 200, cashChange: 0, cashOverageChoice: "tip" }
  const b = earnedBreakdown(r, 0)
  assert.equal(b.earned, 200)
  // Toll incluido OFF no duplica; diferencia visible, suma exacta.
  assert.equal(b.lines.reduce((s, l) => s + l.amount, 0), 200)
  assert.ok(!b.lines.some((l) => l.label === "Tolls"))
})

test("§290 GIVE CHANGE BACK: cambio nunca es ingreso", () => {
  const r = { fare: 90, paid: true, paymentMethod: "Efectivo", cashTendered: 107, cashChange: 17, cashOverageChoice: "change" }
  const b = earnedBreakdown(r, 0)
  assert.equal(b.earned, 90)
  assert.equal(b.changeBack, 17)
})

test("§290 sin cobrar: ganado = componentes, espera solo si INCLUDE ON", () => {
  const r = { fare: 90, tolls: 7.46, tipAmount: 10, paid: false, paymentMethod: "Efectivo" }
  const b = earnedBreakdown(r, 20)
  assert.equal(b.earned, 127.46)
  assert.equal(b.lines.reduce((s, l) => s + l.amount, 0), 127.46)
  const off = earnedBreakdown({ ...r, tollsIncludeInReceiptTotal: false, waitIncludeInReceiptTotal: false }, 20)
  assert.equal(off.earned, 100)
})

test("§290 pantalla TRIPS pinta desglose por viaje bajo Earned today", () => {
  const hoy = read("components/copiloto/crm/hoy.tsx")
  assert.match(hoy, /earnedBreakdown\(r, waitFeeOf\(r\)\)/)
  assert.match(hoy, /Amount received/)
  assert.match(hoy, /Change back/)
  const timing = read("lib/crm/trip-timing.ts")
  assert.match(timing, /status === "Completed"/)
})

import { isTombstoned, mergeTombstones } from "../lib/crm/message-tombstones.ts"

test("§290 DELETE de una: botón en lista, sin confirmación, sin archivar", () => {
  const msg = read("components/copiloto/crm/mensajes.tsx")
  assert.match(msg, /🗑 \{tx\("DELETE"\)\}/)
  assert.match(msg, /ctx\.removeMessage\(m\.id\); ctx\.toast\(tx\("Deleted\."\)\)/)
  assert.doesNotMatch(msg, /Delete this message here AND in the cloud/)
  // removeMessage deja tumba siempre: no resucita al reabrir/sincronizar.
  const screen = read("components/copiloto/crm-screen.tsx")
  assert.match(screen, /pendingDeletes\.current\.messages\.add\(id\)/)
})

test("§290 borrado no resucita por poll/webhook; mensaje nuevo sí entra", () => {
  const tombs = mergeTombstones([], [{ id: "m1", extId: "ext-1", at: "2026-12-21T18:26:00Z" }])
  assert.equal(isTombstoned(tombs, { id: "m1" }), true)
  assert.equal(isTombstoned(tombs, { extId: "ext-1" }), true)
  // Mismo número, mensaje NUEVO (otro id/ext): entra normal.
  assert.equal(isTombstoned(tombs, { id: "m2", extId: "ext-2" }), false)
  // La ruta de estado y el webhook consultan la tumba antes de insertar.
  assert.match(read("app/api/crm/state/route.ts"), /isTombstoned\(tombstones/)
  assert.match(read("lib/crm/incoming-webhook-handler.ts"), /isTombstoned\(tombstonesFromVehicle/)
})

test("§290 recibo: Waiting solo manual, ida/regreso, pasajero una vez", () => {
  const sheets = read("components/copiloto/crm/sheets.tsx")
  assert.match(sheets, /Number\(r\.waitMinutes\)/)
  assert.doesNotMatch(sheets, /const wait = elapsedWaitMinutes\(r\)/)
  const receipt = read("components/copiloto/crm/trip-receipt.tsx")
  assert.match(receipt, /Outbound pickup/)
  assert.match(receipt, /Return pickup/)
  assert.match(receipt, /Return drop-off/)
  // tripInfoLine (pasajeros) solo en pickupDetail, no en dropDetail.
  const drop = receipt.slice(receipt.indexOf("const dropDetail"), receipt.indexOf("const isReturnLeg"))
  assert.doesNotMatch(drop, /tripInfoLine/)
})

test("§290 push abre ese mensaje; códigos y promos no inventan reserva", () => {
  for (const f of ["app/api/crm/incoming/infinireach/route.ts", "app/api/crm/incoming/route.ts", "app/api/crm/incoming/zapclaw/route.ts"]) {
    assert.match(read(f), /\/\?message=/, f)
  }
  assert.match(read("components/copiloto/crm-screen.tsx"), /msgSel: messageId/)
  assert.match(read("public/sw.js"), /notificationclick/)
  const handler = read("lib/crm/incoming-webhook-handler.ts")
  assert.match(handler, /codeMessage \? "discarded"/)
  assert.match(handler, /deps\.notify && !codeMessage/)
})
