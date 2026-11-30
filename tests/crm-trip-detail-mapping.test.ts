import assert from "node:assert/strict"
import test from "node:test"
import { reservationToRow, rowToReservation } from "../lib/crm/crm-cloud.ts"
import { elapsedWaitMinutes, nextTripStagePatch, waitStartedAt } from "../lib/crm/trip-timing.ts"
import { validateArrivalFix } from "../lib/crm/trip-arrival.ts"\nimport { hasTripReceipt } from "../components/copiloto/crm/helpers.ts"

const reservation = {
  id: "synthetic-trip-detail-0001",
  clientId: "",
  passengerName: "Synthetic Passenger",
  passengerPhone: "5550100199",
  serviceDate: "2026-11-30",
  pickupTime: "09:30",
  passengers: 2,
  status: "Confirmed",
  pickupKind: "standard",
  pickupAddress: "100 Synthetic Ave",
  stopAddress: "",
  dropoffAddress: "200 Synthetic Blvd",
  airport: "",
  airline: "",
  flightNumber: "",
  flightDate: "",
  scheduledArrival: "",
  terminal: "",
  gate: "",
  notes: "Synthetic-only mapping fixture",
  photos: [],
  createdAt: "2026-11-30T14:00:00.000Z",
  updatedAt: "2026-11-30T14:00:00.000Z",
  stage: "arrived",
  tolls: 8.75,
  tollHits: ["synthetic-toll-a", "synthetic-toll-b"],
  fare: 75,
  fareAllIn: false,
  waitMinutes: "12",
  paymentMethod: "Cash",
  paid: true,
  paidAt: "2026-11-30",
  payRef: "synthetic-payment-ref",
  payVia: "cash",
  receiptChoice: "print",
  cashTendered: 100,
  cashChange: 25,
  tipAmount: 10,
  luggageCount: 3,
  pickupLatitude: 40.7128,
  pickupLongitude: -74.006,
  dropoffLatitude: 40.758,
  dropoffLongitude: -73.9855,
  flightStatus: "landed",
  flightLandedAt: "2026-11-30T13:45:00.000Z",
  arrivedAt: "2026-11-30T14:20:00.000Z",
}

test("maps every Trip Detail persistence field to its CRM database column", () => {
  const row = reservationToRow(reservation)
  assert.equal(row.fare, 75)
  assert.equal(row.fare_all_in, false)
  assert.equal(row.tolls, 8.75)
  assert.deepEqual(row.toll_hits, ["synthetic-toll-a", "synthetic-toll-b"])
  assert.equal(row.paid, true)
  assert.equal(row.paid_at, "2026-11-30T12:00:00.000Z")
  assert.equal(row.tip_amount, 10)
  assert.equal(row.luggage_count, 3)
  assert.equal(row.pickup_latitude, 40.7128)
  assert.equal(row.pickup_longitude, -74.006)
  assert.equal(row.dropoff_latitude, 40.758)
  assert.equal(row.dropoff_longitude, -73.9855)
  assert.equal(row.flight_status, "landed")
  assert.equal(row.flight_landed_at, "2026-11-30T13:45:00.000Z")
  assert.equal(row.arrived_at, "2026-11-30T14:20:00.000Z")
})

test("round-trips Trip Detail fields from database row to app model", () => {
  const row = reservationToRow(reservation)
  const restored = rowToReservation(row)
  assert.equal(restored.tipAmount, reservation.tipAmount)
  assert.equal(restored.luggageCount, reservation.luggageCount)
  assert.equal(restored.pickupLatitude, reservation.pickupLatitude)
  assert.equal(restored.pickupLongitude, reservation.pickupLongitude)
  assert.equal(restored.dropoffLatitude, reservation.dropoffLatitude)
  assert.equal(restored.dropoffLongitude, reservation.dropoffLongitude)
  assert.equal(restored.flightStatus, reservation.flightStatus)
  assert.equal(restored.flightLandedAt, reservation.flightLandedAt)
  assert.equal(restored.arrivedAt, reservation.arrivedAt)
  assert.equal(restored.fare, reservation.fare)
  assert.equal(restored.tolls, reservation.tolls)
  assert.deepEqual(restored.tollHits, reservation.tollHits)
})

test("does not invent new Trip Detail values for legacy reservations", () => {
  const row = reservationToRow({ ...reservation, tipAmount: undefined, luggageCount: undefined, pickupLatitude: undefined, pickupLongitude: undefined, dropoffLatitude: undefined, dropoffLongitude: undefined, flightStatus: undefined, flightLandedAt: undefined, arrivedAt: undefined })
  assert.equal(row.tip_amount, null)
  assert.equal(row.luggage_count, null)
  assert.equal(row.pickup_latitude, null)
  assert.equal(row.pickup_longitude, null)
  assert.equal(row.dropoff_latitude, null)
  assert.equal(row.dropoff_longitude, null)
  assert.equal(row.flight_status, "")
  assert.equal(row.flight_landed_at, null)
  assert.equal(row.arrived_at, null)
})


test("wait timer derives elapsed minutes from landed timestamp across reloads", () => {
  const trip = { pickupKind: "airport", flightStatus: "landed", flightLandedAt: "2026-11-30T14:00:00.000Z", arrivedAt: "" }
  const now = Date.parse("2026-11-30T14:42:30.000Z")
  assert.equal(waitStartedAt(trip), trip.flightLandedAt)
  assert.equal(elapsedWaitMinutes(trip, now), 42)
  // A reload has no local counter; the same persisted timestamp reproduces the same result.
  assert.equal(elapsedWaitMinutes({ ...trip }, now), 42)
})

test("non-airport wait begins at the persisted pickup-arrival timestamp", () => {
  const trip = { pickupKind: "standard", arrivedAt: "2026-11-30T15:00:00.000Z" }
  assert.equal(elapsedWaitMinutes(trip, Date.parse("2026-11-30T15:19:00.000Z")), 19)
})

test("stage transition is monotonic, timestamps arrival, and is safe at terminal stage", () => {
  const now = "2026-11-30T15:30:00.000Z"
  assert.deepEqual(nextTripStagePatch("", now), { stage: "enroute", updatedAt: now, tollHits: [] })
  assert.deepEqual(nextTripStagePatch("enroute", now), { stage: "arrived", updatedAt: now, arrivedAt: now })
  assert.deepEqual(nextTripStagePatch("arrived", now), { stage: "onboard", updatedAt: now })
  assert.equal(nextTripStagePatch("onboard", now), null)
  assert.equal(nextTripStagePatch("unknown", now), null)
})


test("arrival GPS gate accepts a fresh accurate fix within 100 meters", () => {
  const now = Date.parse("2026-11-30T16:00:00.000Z")
  const result = validateArrivalFix(
    { latitude: 40.7128, longitude: -74.0061, accuracy: 12, capturedAt: new Date(now).toISOString() },
    { latitude: 40.7128, longitude: -74.0060 },
    now,
  )
  assert.equal(result.ok, true)
  if (result.ok) assert.ok(result.distanceMeters < 100)
})

test("arrival GPS gate rejects inaccurate, stale, future and distant fixes", () => {
  const now = Date.parse("2026-11-30T16:00:00.000Z")
  const pickup = { latitude: 40.7128, longitude: -74.0060 }
  const fix = { latitude: 40.7128, longitude: -74.0060, accuracy: 10, capturedAt: new Date(now).toISOString() }
  { const result = validateArrivalFix({ ...fix, accuracy: 51 }, pickup, now); assert.equal("reason" in result ? result.reason : "", "inaccurate") }
  { const result = validateArrivalFix({ ...fix, capturedAt: new Date(now - 61_000).toISOString() }, pickup, now); assert.equal("reason" in result ? result.reason : "", "stale") }
  { const result = validateArrivalFix({ ...fix, capturedAt: new Date(now + 6_000).toISOString() }, pickup, now); assert.equal("reason" in result ? result.reason : "", "future") }
  { const result = validateArrivalFix({ ...fix, latitude: 40.7145 }, pickup, now); assert.equal("reason" in result ? result.reason : "", "too_far") }
  { const result = validateArrivalFix({ ...fix, longitude: Number.NaN }, pickup, now); assert.equal("reason" in result ? result.reason : "", "invalid_coordinates") }
})

test("receipt creation marker is durable while none/empty remain uncreated", () => {
  assert.equal(hasTripReceipt("created"), true)
  assert.equal(hasTripReceipt("print"), true)
  assert.equal(hasTripReceipt("text"), true)
  assert.equal(hasTripReceipt("email"), true)
  assert.equal(hasTripReceipt("none"), false)
  assert.equal(hasTripReceipt(""), false)
  assert.equal(hasTripReceipt(undefined), false)
})
