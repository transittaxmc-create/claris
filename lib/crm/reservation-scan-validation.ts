export const RESERVATION_SCAN_TEXT_FIELDS = [
  "sourcePlatform", "documentType", "passengerName", "passengerPhone", "serviceDate", "pickupTime",
  "onlineBy", "bookingCreatedAt", "estimatedArrival", "pickupKind", "pickupAddress", "stopAddress", "dropoffAddress", "airport", "airline", "flightNumber", "flightDate", "scheduledArrival", "terminal", "gate", "waitMinutes", "distance", "duration",
  "reference", "notes",
] as const

export const RESERVATION_SCAN_NUMBER_FIELDS = ["passengers", "luggageCount", "fare", "tolls", "tipAmount"] as const

export function matchesReservationImageSignature(bytes: Uint8Array, mime: string): boolean {
  if (mime === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  if (mime === "image/png") return bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value)
  if (mime === "image/webp") {
    return bytes.length >= 12 &&
      String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  }
  return false
}

function boundedText(value: unknown, max = 1000): string | null {
  if (typeof value !== "string") return null
  return value.trim().slice(0, max) || null
}

export function sanitizeReservationScanBooking(value: unknown, imageCount: number): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const source = value as Record<string, unknown>
  const booking: Record<string, unknown> = {}
  for (const field of RESERVATION_SCAN_TEXT_FIELDS) {
    booking[field] = boundedText(source[field], field === "notes" ? 2000 : 1000)
  }
  for (const field of RESERVATION_SCAN_NUMBER_FIELDS) {
    const number = source[field]
    booking[field] = typeof number === "number" && Number.isFinite(number) && number >= 0 && number <= 1_000_000
      ? number
      : null
  }
  booking.platformConfidence = typeof source.platformConfidence === "number" && Number.isFinite(source.platformConfidence) ? Math.max(0, Math.min(1, source.platformConfidence)) : null
  booking.visibleDetails = Array.isArray(source.visibleDetails) ? source.visibleDetails.filter((item): item is { label: string; value: string } => !!item && typeof item === "object" && typeof (item as any).label === "string" && typeof (item as any).value === "string").slice(0, 80).map(item => ({ label: item.label.trim().slice(0, 120), value: item.value.trim().slice(0, 1000) })) : []
  booking.pickupKind = source.pickupKind === "airport" ? "airport" : source.pickupKind === "standard" ? "standard" : null
  if (typeof source.waitMinutes === "number" && Number.isFinite(source.waitMinutes) && source.waitMinutes >= 0 && source.waitMinutes <= 10000) booking.waitMinutes = String(source.waitMinutes)
  booking.missingFields = Array.isArray(source.missingFields)
    ? source.missingFields.filter((item): item is string => typeof item === "string").slice(0, 30).map(item => item.slice(0, 120))
    : []
  booking.uncertainFields = Array.isArray(source.uncertainFields)
    ? source.uncertainFields.filter((item): item is string => typeof item === "string").slice(0, 30).map(item => item.slice(0, 120))
    : []
  booking.imageIndices = Array.isArray(source.imageIndices)
    ? source.imageIndices.filter((item): item is number => Number.isInteger(item) && item >= 1 && item <= imageCount).slice(0, imageCount)
    : []
  return booking
}

export function parseReservationScanResponse(raw: string, imageCount: number, maxBookings = 8): Record<string, unknown>[] {
  const parsed: unknown = JSON.parse(raw)
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid_extraction_response")
  const bookings = (parsed as Record<string, unknown>).bookings
  if (!Array.isArray(bookings) || bookings.length > maxBookings) throw new Error("invalid_extraction_response")
  return bookings
    .map(value => sanitizeReservationScanBooking(value, imageCount))
    .filter((value): value is Record<string, unknown> => value !== null)
}
