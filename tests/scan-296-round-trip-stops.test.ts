import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { buildTripFromPlatformIncome, cleanRouteStops, mergeIncomeDraftEnrichment, routeWaypoints, scanTollMath, type PlatformIncomeDraft } from "../components/copiloto/platform-income.ts"

const PICKUP = "500 E 62 St (York Ave / F D R Dr): NYC, M"
const STOP = "P.S./I.S. 266: 74-10 Commonwealth Blvd (Cullman Ave / 76th Ave) Bellerose, QU"
const draft: PlatformIncomeDraft = {
  schemaVersion: 1, platform: "aventus_ride", platformIdentified: true, documentType: "voucher",
  date: "2026-12-23", time: "1:25 PM", pickupTime: "1:25 PM",
  pickup: PICKUP, stops: [STOP], dropoff: PICKUP, tripId: "794005",
  lineItems: [{ id: "l1", label: "Charges", kind: "base_fare", amount: 93 }],
  grossAmount: 93, displayedTotal: 93, reconcileBasis: "displayed",
  unrecognizedFields: [], uncertainFields: [],
}

test("§296 round trip: ruta completa pickup → stop → regreso, sin colapsar el retorno", () => {
  assert.deepEqual(routeWaypoints(draft), [PICKUP, STOP, PICKUP])
  assert.deepEqual(cleanRouteStops([STOP, STOP, "", null, "  "]), [STOP])
  assert.deepEqual(routeWaypoints({ pickup: "A", dropoff: "B" }), ["A", "B"]) // vecino sin paradas
})

test("§296 viaje guardado conserva paradas, hora y $93.00 una vez", () => {
  const trip = buildTripFromPlatformIncome({ id: "t1", entryId: "e1", amount: 93, date: "2026-12-23", draft, nowIso: "2026-12-23T18:30:00Z", fallbackTime: "00:00" })
  assert.deepEqual(trip.stops, [STOP])
  assert.equal(trip.pickup, PICKUP); assert.equal(trip.dropoff, PICKUP)
  assert.equal(trip.time, "13:25")
  assert.equal(trip.earnings, 93)
  const reopened = JSON.parse(JSON.stringify(trip))
  assert.deepEqual(reopened.stops, [STOP])
})

test("§296 enriquecimiento: escaneo con parada completa el registro sin parada", () => {
  const merged = mergeIncomeDraftEnrichment({ ...draft, stops: undefined }, draft)
  assert.deepEqual(merged.stops, [STOP])
})

test("§296 vecino §291 intacto: 50.00 + 7.46 = 57.46 due, neto 50.00", () => {
  const m = scanTollMath([
    { kind: "base_fare", amount: 50 },
    { kind: "toll", amount: 7.46, note: "Detected from route" },
  ], "classic_ryde")
  assert.equal(m.amountDue, 57.46); assert.equal(m.netEarning, 50)
})

test("§296 contrato: lector pide stops y Time=pickupTime; escáner chequea ruta completa y muestra Stop", () => {
  const route = readFileSync(new URL("../app/api/scan-receipt/route.ts", import.meta.url), "utf8")
  assert.match(route, /stops: EVERY intermediate stop/)
  assert.match(route, /result\.pickupTime = result\.time/)
  const scanner = readFileSync(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")
  assert.match(scanner, /routeWaypoints\(draft\)/)
  assert.match(scanner, /Stop \{i \+ 1\}/)
})
