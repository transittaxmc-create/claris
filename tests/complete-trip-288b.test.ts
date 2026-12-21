import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { stageButtonPress, paymentCompletionPatch } from "../lib/crm/stage.ts"
import { parseOpenTrip, tripRecoveryUrl, OPEN_TRIP_MAX_AGE_MS } from "../lib/crm/open-trip.ts"

/**
 * §288B — Miguel 2026-12-21 10:28–10:30 EST (foto Samsung):
 * completar el regreso de Mr. Shah tumbó la pantalla al error
 * boundary; BACK no hacía nada y RETRY lo botaba a TODAY.
 * Solo fixtures; nada real se completa, cobra ni envía.
 */
const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8")
const NOW = "2026-12-21T15:28:00.000Z"

test("§288B causa raíz: ningún hook después de un return anticipado en TripDetailScreen", () => {
  const td = read("components/copiloto/crm/trip-detail.tsx")
  const screen = td.slice(td.indexOf("export function TripDetailScreen"))
  const firstEarlyReturn = Math.min(
    screen.indexOf("  if (!r) {"),
    screen.indexOf("  if (closed) {"),
  )
  assert.ok(firstEarlyReturn > 0)
  const hooksAfter = [...screen.slice(firstEarlyReturn).matchAll(/\buse(State|Effect|Ref|Memo|Callback)\(/g)]
  assert.equal(hooksAfter.length, 0, "un hook tras el return cerrado = crash al completar (menos hooks)")
  assert.match(td, /§288B \(Miguel 2026-12-21 10:28 EST/)
})

test("§288B fixture round trip: ida queda abierta, regreso completa y persiste Completed", () => {
  const outbound = {
    roundTrip: true, leg: "", notes: "Round trip. Fare $90 each way.",
    pickupAddress: "62 Riviera Drive South, Massapequa, NY",
    dropoffAddress: "1283 York Avenue, New York, NY",
  }
  const outPress = stageButtonPress("arrived", NOW, outbound)
  assert.equal(outPress.completes, false)
  assert.equal(outPress.returnLeg, true)
  assert.equal(outPress.patch.status, "Confirmed")
  assert.equal(outPress.patch.leg, "return")
  assert.equal(outPress.patch.pickupAddress, "1283 York Avenue, New York, NY")
  assert.equal(outPress.patch.dropoffAddress, "62 Riviera Drive South, Massapequa, NY")

  const ret = { ...outbound, leg: "return", pickupAddress: outbound.dropoffAddress, dropoffAddress: outbound.pickupAddress }
  const retPress = stageButtonPress("arrived", NOW, ret)
  assert.equal(retPress.completes, true)
  assert.equal(retPress.patch.status, "Completed")
  // Cobrar el regreso también completa; cobrar la ida no cierra.
  assert.equal(paymentCompletionPatch(ret, NOW).status, "Completed")
  assert.equal(paymentCompletionPatch(outbound, NOW).status, "Confirmed")
  // Completar sube a la nube ya (flush inmediato en pressDropoff).
  const td = read("components/copiloto/crm/trip-detail.tsx")
  assert.match(td, /Completed sube a la nube YA/)
  assert.match(td, /copiloto:flush-reservations/)
})

test("§288B BACK/RETRY vuelven al mismo viaje, nunca a TODAY pelado", () => {
  assert.equal(tripRecoveryUrl("00de930c-a126-4db6-a0de-51378e5401cf"), "/?trip=00de930c-a126-4db6-a0de-51378e5401cf")
  const now = Date.now()
  assert.equal(parseOpenTrip(JSON.stringify({ id: "trip-1", at: now }), now), "trip-1")
  assert.equal(parseOpenTrip(JSON.stringify({ id: "trip-1", at: now - OPEN_TRIP_MAX_AGE_MS - 1 }), now), "")
  assert.equal(parseOpenTrip(null, now), "")
  const err = read("app/error.tsx")
  assert.match(err, /readOpenTrip\(\)/)
  assert.match(err, /tripRecoveryUrl\(id\)/)
  assert.match(err, /BACK TO TRIP/)
  assert.doesNotMatch(err, /onClick=\{\(\) => window\.history\.back\(\)\}/)
  const screen = read("components/copiloto/crm-screen.tsx")
  assert.match(screen, /searchParams\.get\("trip"\)|URLSearchParams\(window\.location\.search\)\.get\("trip"\)/)
  assert.match(screen, /patchUi\(\{ resSel: tripId \}\)/)
  const td = read("components/copiloto/crm/trip-detail.tsx")
  assert.match(td, /rememberOpenTrip\(id\)/)
  assert.match(td, /clearOpenTrip\(\); ctx\.patchUi\(\{ resSel: null \}\)/)
})

test("§288B vecinos: recibo/precio en vista cerrada, sin doble cobro, §288 intacto", () => {
  const td = read("components/copiloto/crm/trip-detail.tsx")
  assert.match(td, /tx\("Receipt"\)/)
  assert.match(td, /Price check/)
  assert.match(td, /✎ \{tx\("EDIT"\)\}/, "§288 EDIT sigue en el popup del viaje")
  const sheets = read("components/copiloto/crm/sheets.tsx")
  assert.match(sheets, /idempotente: si ya quedó PAID · Cash/)
  const hiw = read("components/copiloto/how-it-works-screen.tsx")
  assert.match(hiw, /§288B COMPLETE-TRIP CRASH/)
  assert.match(hiw, /288B\. COMPLETE-TRIP CRASH/)
})
