"use client"

export async function confirmTripArrival(reservationId: string): Promise<{ arrivedAt: string }> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    throw new Error("GPS is unavailable. Arrival was not marked.")
  }
  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 12_000,
      maximumAge: 0,
    })
  }).catch(() => {
    throw new Error("Could not get a fresh GPS fix. Arrival was not marked.")
  })
  const response = await fetch(`/api/crm/trips/${encodeURIComponent(reservationId)}/arrive`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy,
      capturedAt: new Date(position.timestamp).toISOString(),
    }),
  })
  const data = await response.json().catch(() => ({})) as { arrivedAt?: string; error?: string }
  if (!response.ok || !data.arrivedAt) {
    const messages: Record<string, string> = {
      pickup_location_unverified: "Pickup GPS pin is missing. Reopen the reservation and capture the pickup with GPS.",
      inaccurate: "GPS accuracy is too low (must be 50 m or better). Try again in an open area.",
      stale: "GPS fix is too old. Try again.",
      future: "GPS timestamp is invalid. Try again.",
      too_far: "You are not within 100 meters of the pickup. Arrival was not marked.",
      invalid_coordinates: "GPS coordinates are invalid. Arrival was not marked.",
      invalid_stage: "This trip is not in the On the way stage.",
      reservation_not_found: "Reservation was not found.",
    }
    throw new Error(messages[data.error || ""] || "Server could not verify arrival. Arrival was not marked.")
  }
  return { arrivedAt: data.arrivedAt }
}
