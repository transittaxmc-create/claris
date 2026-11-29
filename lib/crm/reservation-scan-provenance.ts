import { createHash } from "node:crypto"

export type ReservationScanFingerprintInput = {
  sourcePlatform?: unknown
  reference?: unknown
  passengerName?: unknown
  passengerPhone?: unknown
  serviceDate?: unknown
  pickupTime?: unknown
  pickupAddress?: unknown
  dropoffAddress?: unknown
}

function normalized(value: unknown): string {
  return typeof value === "string"
    ? value.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/[^\p{L}\p{N}]+/gu, " ")
    : ""
}

function digest(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex")
}

/**
 * Strong owner-scoped booking fingerprint. External platform references
 * take precedence; otherwise every conservative composite field is required.
 * Missing/ambiguous identity returns null rather than guessing.
 */
export function reservationScanDedupeKey(
  ownerId: string,
  booking: ReservationScanFingerprintInput,
): string | null {
  const owner = normalized(ownerId)
  if (!owner) return null
  const platform = normalized(booking.sourcePlatform)
  const reference = normalized(booking.reference)
  if (platform && reference) return digest(["platform-ref", owner, platform, reference].join("|"))

  const phone = normalized(booking.passengerPhone).replace(/ /g, "")
  const name = normalized(booking.passengerName)
  const identity = phone || name
  const date = normalized(booking.serviceDate)
  const time = normalized(booking.pickupTime)
  const pickup = normalized(booking.pickupAddress)
  const dropoff = normalized(booking.dropoffAddress)
  if (!identity || !date || !time || !pickup || !dropoff) return null
  return digest(["booking", owner, platform, identity, date, time, pickup, dropoff].join("|"))
}

export function reservationScanImageHash(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex")
}

export function reservationScanMessageBody(booking: Record<string, unknown>): string {
  const parts = [
    typeof booking.sourcePlatform === "string" ? booking.sourcePlatform : "Platform import",
    typeof booking.passengerName === "string" ? booking.passengerName : "",
    typeof booking.serviceDate === "string" ? booking.serviceDate : "",
    typeof booking.pickupTime === "string" ? booking.pickupTime : "",
    typeof booking.pickupAddress === "string" ? booking.pickupAddress : "",
    typeof booking.dropoffAddress === "string" ? booking.dropoffAddress : "",
  ].filter(Boolean)
  return "AI reservation scan · " + parts.join(" · ")
}

/** Idempotency for a retry of the same booking in the same scan batch.
 * Different bookings may legitimately cite the same screenshot; the normalized
 * booking payload keeps those as separate scan attempts. */
export function reservationScanAttemptKey(
  ownerId: string,
  scanBatchId: string,
  booking: Record<string, unknown>,
  imageHashes: string[],
): string {
  const stableBooking = Object.keys(booking).sort().map((key) => [key, booking[key]])
  return digest(JSON.stringify({
    owner: normalized(ownerId),
    batch: normalized(scanBatchId),
    booking: stableBooking,
    images: [...imageHashes].sort(),
  }))
}
