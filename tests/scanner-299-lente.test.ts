import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
  SUGGESTED_AUTOFILL_MAX,
  airportPoint,
  fareNotVisible,
  geocodeAcceptable,
  isDispatchNotes,
  isPlatformSource,
  plausibleServiceRoute,
  tripStatusLabel,
} from "../lib/crm/scanner-guard.ts"
import { sanitizeReservationScanBooking } from "../lib/crm/reservation-scan-validation.ts"

// §299 LENTE — caso Mark/Lyft 2026-12-26 06:42 EST. Record real
// a283835f: fare 2365 con notas «Earnings amount not visible»,
// cliente Mark creado para Lyft, formulario abierto ofreciendo
// guardar otra vez, Requested vs In Progress, A Illinois / B Texas.

test("§299 monto no visible anula el fare aunque el lector mande un número", () => {
  const r = sanitizeReservationScanBooking({
    sourcePlatform: "Lyft",
    passengerName: "Mark",
    serviceDate: "2026-12-26",
    pickupTime: "6:45 AM",
    pickupAddress: "533 N Lewis Ave",
    dropoffAddress: "JFK, Terminal 4, John F. Kennedy International Airport",
    airline: "Emirates",
    fare: 2365,
    notes: "Lyft driver current ride view. Scheduled at 6:45 AM. Drop-off at JFK Terminal 4 for Emirates. Earnings amount not visible. Status bar time is 6:41.",
    missingFields: [],
    uncertainFields: [],
    imageIndices: [1],
  }, 1)
  assert.equal(r?.fare, null)
  assert.ok((r?.missingFields as string[]).includes("fare"))
})

test("§299 fare visible impreso se conserva; missing fare también anula", () => {
  const ok = sanitizeReservationScanBooking({ fare: 84.86, notes: "UberXL total $84.86", missingFields: [], uncertainFields: [] }, 1)
  assert.equal(ok?.fare, 84.86)
  const missing = sanitizeReservationScanBooking({ fare: 2365, notes: "", missingFields: ["fare"], uncertainFields: [] }, 1)
  assert.equal(missing?.fare, null)
  assert.equal(fareNotVisible("Earnings amount not visible.", [], []), true)
  assert.equal(fareNotVisible("Total $84.86", [], []), false)
})

test("§299 aerolínea incierta no se guarda como hecho", () => {
  const r = sanitizeReservationScanBooking({ airline: "Emirates", uncertainFields: ["airline"], missingFields: [] }, 1)
  assert.equal(r?.airline, null)
})

test("§299 plataforma se reconoce y no crea cliente (wiring)", () => {
  assert.equal(isPlatformSource("Lyft"), true)
  assert.equal(isPlatformSource("UberXL"), true)
  assert.equal(isPlatformSource(""), false)
  assert.equal(isPlatformSource(null), false)
  assert.equal(isDispatchNotes("Dispatch platform: Lyft\n..."), true)
  const scanner = readFileSync(new URL("../components/copiloto/crm/reservation-scanner.tsx", import.meta.url), "utf8")
  assert.match(scanner, /const matchedClient=platformJob\?null:/)
  assert.match(scanner, /Platform job — no client created/)
  const reservas = readFileSync(new URL("../components/copiloto/crm/reservas.tsx", import.meta.url), "utf8")
  assert.match(reservas, /!draft\.clientId && !isDispatchNotes\(draft\.notes\)/)
})

test("§299 formulario del escáner se cierra al pasar a la reserva", () => {
  const scanner = readFileSync(new URL("../components/copiloto/crm/reservation-scanner.tsx", import.meta.url), "utf8")
  assert.match(scanner, /setHandedOff\(old=>\(\{\.\.\.old,\[i\]:true\}\)\)/)
  assert.match(scanner, /Opened in the booking form — save it there once/)
  assert.match(scanner, /NEEDS REVIEW — fare not visible in screenshot/)
})

test("§299 sugerido absurdo no se escribe solo; ruta imposible no cotiza", () => {
  assert.equal(plausibleServiceRoute(36, 50), true)
  assert.equal(plausibleServiceRoute(1100, 1000), false)
  assert.equal(plausibleServiceRoute(0, 50), false)
  assert.ok(SUGGESTED_AUTOFILL_MAX <= 600)
  const reservas = readFileSync(new URL("../components/copiloto/crm/reservas.tsx", import.meta.url), "utf8")
  assert.match(reservas, /suggested <= SUGGESTED_AUTOFILL_MAX/)
  assert.match(reservas, /plausibleServiceRoute\(mi, mins\)/)
  assert.match(reservas, /const dispatchPrefill = isDispatchNotes/)
})

test("§299 geocodificación: JFK es punto conocido, Illinois/Texas se rechazan sin estado", () => {
  const jfk = airportPoint("JFK, Terminal 4, John F. Kennedy International Airport")
  assert.ok(jfk && Math.abs(jfk.lat - 40.6413) < 0.01 && Math.abs(jfk.lng + 73.7781) < 0.01)
  // A en Illinois / B en Texas para direcciones sin ciudad/estado:
  assert.equal(geocodeAcceptable("533 N Lewis Ave", { lat: 42.36, lng: -87.84 }), false)
  assert.equal(geocodeAcceptable("JFK, Terminal 4", { lat: 29.76, lng: -95.37 }), false)
  // Lindenhurst, NY sí:
  assert.equal(geocodeAcceptable("533 N Lewis Ave", { lat: 40.69, lng: -73.37 }), true)
  // Con estado explícito el viaje interestatal se acepta:
  assert.equal(geocodeAcceptable("100 Main St, Chicago, IL 60601", { lat: 41.88, lng: -87.63 }), true)
  const route = readFileSync(new URL("../app/api/crm/tomtom/route/route.ts", import.meta.url), "utf8")
  assert.match(route, /airportPoint\(query\)/)
  assert.match(route, /geocodeAcceptable\(query/)
  assert.match(route, /radius=200000/)
})

test("§299 un solo estado en lista y detalle", () => {
  assert.equal(tripStatusLabel("Requested", ""), "Requested")
  assert.equal(tripStatusLabel("Confirmed", ""), "Confirmed")
  assert.equal(tripStatusLabel("Requested", "enroute"), "In Progress")
  assert.equal(tripStatusLabel("Confirmed", "onboard"), "In Progress")
  assert.equal(tripStatusLabel("Completed", "onboard"), "Completed")
  assert.equal(tripStatusLabel("Cancelled", ""), "Cancelled")
  const detail = readFileSync(new URL("../components/copiloto/crm/trip-detail.tsx", import.meta.url), "utf8")
  assert.match(detail, /tripStatusLabel\(r\.status, r\.stage\)/)
})

test("§299 prompt del lector: fare solo impreso, aerolínea nunca inferida", () => {
  const route = readFileSync(new URL("../app/api/crm/reservation-scan/route.ts", import.meta.url), "utf8")
  assert.match(route, /never copy any other number from the screen/)
  assert.match(route, /never infer an airline from the airport or terminal/)
})

test("§299 Lente registrado en How It Works", () => {
  const hiw = readFileSync(new URL("../components/copiloto/how-it-works-screen.tsx", import.meta.url), "utf8")
  assert.match(hiw, /§299 LENTE — AGENTE DEDICADO AL ESCÁNER/)
})
