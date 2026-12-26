import { test } from "node:test"
import assert from "node:assert/strict"
import { buildPlatformScanReservation } from "../lib/crm/platform-scan-reservation.ts"

const base = {
  entryId: "entry-1",
  tripId: "platform-income-entry-1",
  platformLabel: "Uber",
  serviceDate: "2026-12-26",
  todayKey: "2026-12-25",
  pickupTime: "1:30 PM",
  pickup: "Cottage Walk, Babylon",
  stops: [] as string[],
  dropoff: "E 72nd St, New York",
  amount: 84.86,
  nowIso: "2026-12-25T22:30:00.000Z",
  newId: "res-1",
}

test("§298 caso real UberXL mañana: nace en TRIPS sin cliente ni mensajes", () => {
  const out = buildPlatformScanReservation([], base)
  assert.equal(out.kind, "created")
  if (out.kind !== "created") return
  assert.equal(out.needsReview, false)
  const r = out.reservation
  assert.equal(r.clientId, "")
  assert.equal(r.passengerName, "Uber")
  assert.equal(r.passengerPhone, "")
  assert.equal(r.serviceDate, "2026-12-26")
  assert.equal(r.pickupTime, "1:30 PM")
  assert.equal(r.pickupAddress, "Cottage Walk, Babylon")
  assert.equal(r.dropoffAddress, "E 72nd St, New York")
  assert.equal(r.fare, 84.86)
  assert.equal(r.paid, false)
  assert.equal(r.paidAt, "")
  assert.match(String(r.notes), /\[scan:entry-1\]/)
  assert.match(String(r.notes), /platform-income-entry-1/)
})

test("§298 anti-duplicado: re-escanear no crea otra reserva", () => {
  const first = buildPlatformScanReservation([], base)
  assert.equal(first.kind, "created")
  if (first.kind !== "created") return
  const again = buildPlatformScanReservation([first.reservation], { ...base, entryId: "entry-2", newId: "res-2" })
  assert.equal(again.kind, "duplicate")
})

test("§298 paradas en orden (§296) y NEEDS REVIEW si falta un dato", () => {
  const out = buildPlatformScanReservation([], {
    ...base,
    pickup: "500 E 62 St, NYC",
    stops: ["P.S./I.S. 266, Bellerose"],
    dropoff: "",
    amount: 93,
  })
  assert.equal(out.kind, "created")
  if (out.kind !== "created") return
  assert.equal(out.needsReview, true)
  assert.equal(out.reservation.stopAddress, "P.S./I.S. 266, Bellerose")
  assert.match(String(out.reservation.notes), /NEEDS REVIEW — missing: dropoff/)
})

test("§298 viaje pasado no entra a TRIPS; sin recogida tampoco", () => {
  assert.equal(buildPlatformScanReservation([], { ...base, serviceDate: "2026-12-20" }).kind, "skip")
  assert.equal(buildPlatformScanReservation([], { ...base, pickup: "" }).kind, "skip")
})
