import test from "node:test"
import assert from "node:assert/strict"
import { reservationScanAttemptKey, reservationScanDedupeKey, reservationScanImageHash } from "../lib/crm/reservation-scan-provenance.ts"
import { msgViewKey } from "../lib/crm/classify-inbound.ts"
import { signReservationScanResult, verifyReservationScanToken } from "../lib/crm/reservation-scan-token.ts"
import {
  matchesReservationImageSignature,
  parseReservationScanResponse,
  sanitizeReservationScanBooking,
} from "../lib/crm/reservation-scan-validation.ts"

test("accepts supported JPEG, PNG and WebP signatures", () => {
  assert.equal(matchesReservationImageSignature(Uint8Array.from([0xff, 0xd8, 0xff, 0x00]), "image/jpeg"), true)
  assert.equal(matchesReservationImageSignature(Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]), "image/png"), true)
  assert.equal(matchesReservationImageSignature(Uint8Array.from([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80]), "image/webp"), true)
})

test("rejects MIME/signature mismatches and truncated images", () => {
  assert.equal(matchesReservationImageSignature(Uint8Array.from([0xff, 0xd8, 0xff]), "image/png"), false)
  assert.equal(matchesReservationImageSignature(Uint8Array.from([0x52, 0x49]), "image/webp"), false)
  assert.equal(matchesReservationImageSignature(new Uint8Array(), "image/jpeg"), false)
})

test("sanitizes extracted fields to the allow-list and bounds text", () => {
  const result = sanitizeReservationScanBooking({
    passengerName: "  Alex Rider  ",
    notes: "x".repeat(2500),
    unexpectedAdminField: "must not pass",
    missingFields: ["date", 7, "pickup"],
    uncertainFields: ["pickupTime"],
    imageIndices: [1, 2, 0, 9, "3"],
  }, 2)
  assert.equal(result?.passengerName, "Alex Rider")
  assert.equal((result?.notes as string).length, 2000)
  assert.equal("unexpectedAdminField" in (result || {}), false)
  assert.deepEqual(result?.missingFields, ["date", "pickup"])
  assert.deepEqual(result?.uncertainFields, ["pickupTime"])
  assert.deepEqual(result?.imageIndices, [1, 2])
})

test("rejects invalid numeric values instead of coercing them", () => {
  const result = sanitizeReservationScanBooking({
    passengers: -1,
    fare: Number.NaN,
    tolls: 125.5,
  }, 1)
  assert.equal(result?.passengers, null)
  assert.equal(result?.fare, null)
  assert.equal(result?.tolls, 125.5)
})

test("parses and sanitizes a valid multi-booking response", () => {
  const result = parseReservationScanResponse(JSON.stringify({
    bookings: [
      { passengerName: "One", pickupTime: "05:30", onlineBy: "05:00", imageIndices: [1] },
      { passengerName: "Two", serviceDate: "2026-12-01", imageIndices: [2] },
    ],
  }), 2)
  assert.equal(result.length, 2)
  assert.equal(result[0].pickupTime, "05:30")
  assert.equal(result[0].onlineBy, "05:00")
  assert.deepEqual(result[1].imageIndices, [2])
})

test("rejects malformed response shape and too many bookings", () => {
  assert.throws(() => parseReservationScanResponse("not json", 1))
  assert.throws(() => parseReservationScanResponse(JSON.stringify({ bookings: {} }), 1))
  assert.throws(() => parseReservationScanResponse(JSON.stringify({ bookings: Array(9).fill({}) }), 1, 8))
})

test("drops non-object booking entries and rejects array entries", () => {
  const result = parseReservationScanResponse(JSON.stringify({
    bookings: [null, "bad", [], { sourcePlatform: "Uber" }],
  }), 1)
  assert.equal(result.length, 1)
  assert.equal(result[0].sourcePlatform, "Uber")
})

test("scanner booking fingerprint prefers stable platform reference", () => {
  const a = reservationScanDedupeKey("owner-1", { sourcePlatform: "Uber", reference: "AB-123" })
  const b = reservationScanDedupeKey("owner-1", { sourcePlatform: " uber ", reference: "ab 123" })
  assert.equal(a, b)
  assert.notEqual(a, reservationScanDedupeKey("owner-2", { sourcePlatform: "Uber", reference: "AB-123" }))
})

test("scanner fallback fingerprint requires a complete conservative identity", () => {
  const complete = {
    sourcePlatform: "Lyft", passengerPhone: "+1 (212) 555-0100",
    serviceDate: "2026-12-01", pickupTime: "08:30 AM",
    pickupAddress: "10 Main St, New York", dropoffAddress: "JFK Airport",
  }
  assert.ok(reservationScanDedupeKey("owner-1", complete))
  assert.equal(reservationScanDedupeKey("owner-1", { passengerName: "Alex", serviceDate: "2026-12-01" }), null)
  assert.equal(reservationScanDedupeKey("", complete), null)
})

test("scanner image hash is stable and content-sensitive", () => {
  assert.equal(reservationScanImageHash(Uint8Array.from([1, 2, 3])), reservationScanImageHash(Uint8Array.from([1, 2, 3])))
  assert.notEqual(reservationScanImageHash(Uint8Array.from([1, 2, 3])), reservationScanImageHash(Uint8Array.from([1, 2, 4])))
})

test("preserves booking creation, Online by, pickup and estimated arrival as separate fields", () => {
  const result = sanitizeReservationScanBooking({
    bookingCreatedAt: "2026-11-29 08:10",
    onlineBy: "2026-11-29 08:20",
    pickupTime: "2026-11-29 08:45",
    estimatedArrival: "2026-11-29 09:30",
  }, 1)
  assert.equal(result?.bookingCreatedAt, "2026-11-29 08:10")
  assert.equal(result?.onlineBy, "2026-11-29 08:20")
  assert.equal(result?.pickupTime, "2026-11-29 08:45")
  assert.equal(result?.estimatedArrival, "2026-11-29 09:30")
})

test("classifies reservation scans into the native AI Scanner lane, not WhatsApp", () => {
  assert.equal(msgViewKey({ sourceType: "reservation_scan", lane: "transport_reservations", direction: "inbound" }), "scanner")
  assert.equal(msgViewKey({ sourceType: "reservation_scan", lane: "transport_reservations", direction: "outbound" }), "scanner")
})

test("scanner same-batch retry key is stable but distinguishes two bookings on one screenshot", () => {
  const imageHashes = ["hash-a"]
  const first = { passengerName: "Alex", serviceDate: "2026-12-01", pickupTime: "08:00", imageIndices: [1] }
  const second = { passengerName: "Sam", serviceDate: "2026-12-01", pickupTime: "08:15", imageIndices: [1] }
  assert.equal(reservationScanAttemptKey("owner", "batch-12345678", first, imageHashes), reservationScanAttemptKey("owner", "batch-12345678", first, imageHashes))
  assert.notEqual(reservationScanAttemptKey("owner", "batch-12345678", first, imageHashes), reservationScanAttemptKey("owner", "batch-12345678", second, imageHashes))
  assert.notEqual(reservationScanAttemptKey("owner", "batch-12345678", first, imageHashes), reservationScanAttemptKey("owner", "batch-87654321", first, imageHashes))
})

test("signed scanner extraction snapshot is owner-bound, tamper-evident and short-lived", () => {
  const bookings = [{ passengerName: "Original AI name", imageIndices: [1] }]
  const token = signReservationScanResult("owner-a", bookings, "synthetic-secret", 1_000_000)
  assert.deepEqual(verifyReservationScanToken(token, "owner-a", "synthetic-secret", 0, 1_000_100), bookings[0])
  assert.equal(verifyReservationScanToken(token, "owner-b", "synthetic-secret", 0, 1_000_100), null)
  assert.equal(verifyReservationScanToken(token + "x", "owner-a", "synthetic-secret", 0, 1_000_100), null)
  assert.equal(verifyReservationScanToken(token, "owner-a", "synthetic-secret", 1, 1_000_100), null)
  assert.equal(verifyReservationScanToken(token, "owner-a", "synthetic-secret", 0, 1_000_000 + 30 * 60 * 1000 + 1), null)
})

test("keeps airport, flight, luggage, fare extras and wait fields for BOOKINGS", () => {
  const result = sanitizeReservationScanBooking({
    pickupKind: "airport",
    airport: "JFK",
    airline: "Delta",
    flightNumber: "DL 123",
    flightDate: "2026-12-26",
    scheduledArrival: "9:35 PM",
    terminal: "4",
    gate: "B12",
    passengers: 2,
    luggageCount: 3,
    fare: 85,
    tolls: 8.5,
    tipAmount: 10,
    waitMinutes: 15,
  }, 1)
  assert.equal(result?.pickupKind, "airport")
  assert.equal(result?.airport, "JFK")
  assert.equal(result?.airline, "Delta")
  assert.equal(result?.flightNumber, "DL 123")
  assert.equal(result?.flightDate, "2026-12-26")
  assert.equal(result?.scheduledArrival, "9:35 PM")
  assert.equal(result?.terminal, "4")
  assert.equal(result?.gate, "B12")
  assert.equal(result?.luggageCount, 3)
  assert.equal(result?.tipAmount, 10)
  assert.equal(result?.waitMinutes, "15")
})

test("does not infer an airport pickup from an airport drop-off", () => {
  const result = sanitizeReservationScanBooking({
    pickupKind: "unknown",
    pickupAddress: "10 Main St, Copiague, NY",
    dropoffAddress: "JFK Airport, Queens, NY",
  }, 1)
  assert.equal(result?.pickupKind, null)
})


test("preserves platform and document classification plus all additional visible details", () => {
  const result = sanitizeReservationScanBooking({
    sourcePlatform: "Uber",
    documentType: "trip_detail",
    platformConfidence: 0.97,
    visibleDetails: [
      { label: "Driver earnings", value: "$24.50" },
      { label: "Trip ID", value: "UB-123" },
    ],
    passengerName: null,
    passengerPhone: null,
  }, 1)
  assert.equal(result?.sourcePlatform, "Uber")
  assert.equal(result?.documentType, "trip_detail")
  assert.equal(result?.platformConfidence, 0.97)
  assert.deepEqual(result?.visibleDetails, [
    { label: "Driver earnings", value: "$24.50" },
    { label: "Trip ID", value: "UB-123" },
  ])
  assert.equal(result?.passengerName, null)
  assert.equal(result?.passengerPhone, null)
})

test("bounds platform confidence and additional visible details", () => {
  const result = sanitizeReservationScanBooking({
    platformConfidence: 3,
    visibleDetails: [{ label: "x".repeat(200), value: "y".repeat(1200) }],
  }, 1)
  assert.equal(result?.platformConfidence, 1)
  assert.equal((result?.visibleDetails as Array<{label:string;value:string}>)[0].label.length, 120)
  assert.equal((result?.visibleDetails as Array<{label:string;value:string}>)[0].value.length, 1000)
})
