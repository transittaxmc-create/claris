/**
 * §298 — Screenshot de plataforma → trabajo en CRM TRIPS (Miguel,
 * 2026-12-25: la reserva UberXL de mañana no salía en Copiloto).
 *
 * Al guardar un escaneo de plataforma que ES un viaje de hoy o futuro
 * con recogida, nace TAMBIÉN su reserva en el CRM, enlazada al viaje
 * de Earnings/TODAY por la nota [scan:<clave>] y el id del viaje.
 * Reglas que no se negocian:
 * - Plataforma NUNCA crea cliente ni mensajes: clientId vacío,
 *   passengerName = la plataforma, passengerPhone vacío. Sin cliente
 *   no hay a quién mandarle status: nada automático sale de aquí.
 * - El dinero vive UNA vez: en el viaje de Earnings/TODAY. Esta
 *   reserva lleva el fare solo como referencia visual de TRIPS; no
 *   suma a ningún total de dinero (paid=false, sin paidAt).
 * - Anti-duplicado: misma clave de escaneo, o misma fecha+hora+
 *   recogida+destino de la misma plataforma → ya existe, no se crea.
 * - Dato que falta (hora, destino o monto) → la reserva nace igual
 *   marcada NEEDS REVIEW en notas; lo que la foto no trae queda
 *   vacío, nunca inventado.
 * - Viaje pasado (completado) no entra a TRIPS: su dinero ya vive en
 *   Earnings y una reserva vieja abierta solo ensucia la lista.
 */

export type PlatformScanReservationInput = {
  entryId: string
  tripId: string
  platformLabel: string
  serviceDate: string
  todayKey: string
  pickupTime?: string
  pickup?: string
  stops?: string[]
  dropoff?: string
  amount: number
  duplicateKey?: string
  confirmationNo?: string
  voucherNo?: string
  nowIso: string
  newId: string
}

export type PlatformScanReservationOutcome =
  | { kind: "created"; reservation: Record<string, unknown>; needsReview: boolean }
  | { kind: "duplicate"; existingId: string }
  | { kind: "skip"; reason: string }

const norm = (s: unknown): string =>
  String(s ?? "").toLowerCase().replace(/\s+/g, " ").trim()

export function platformScanKey(input: PlatformScanReservationInput): string {
  return input.duplicateKey || input.confirmationNo || input.voucherNo || input.entryId
}

export function buildPlatformScanReservation(
  existing: Array<Record<string, unknown>>,
  input: PlatformScanReservationInput,
): PlatformScanReservationOutcome {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.serviceDate || "")) {
    return { kind: "skip", reason: "missing_date" }
  }
  if (input.serviceDate < input.todayKey) {
    return { kind: "skip", reason: "past_trip" }
  }
  const pickup = String(input.pickup || "").trim()
  if (!pickup) return { kind: "skip", reason: "missing_pickup" }

  const key = platformScanKey(input)
  const marker = `[scan:${key}]`
  const pickupTime = String(input.pickupTime || "").trim()
  const dropoff = String(input.dropoff || "").trim()
  const stops = (input.stops || []).map((s) => String(s || "").trim()).filter(Boolean)

  for (const r of existing || []) {
    if (!r || typeof r !== "object") continue
    if (String(r.notes || "").includes(marker)) {
      return { kind: "duplicate", existingId: String(r.id || "") }
    }
    if (
      norm(r.passengerName) === norm(input.platformLabel) &&
      String(r.serviceDate || "") === input.serviceDate &&
      norm(r.pickupTime) === norm(pickupTime) &&
      norm(r.pickupAddress) === norm(pickup) &&
      norm(r.dropoffAddress) === norm(dropoff) &&
      r.status !== "Cancelled"
    ) {
      return { kind: "duplicate", existingId: String(r.id || "") }
    }
  }

  const missing: string[] = []
  if (!pickupTime) missing.push("pickup time")
  if (!dropoff) missing.push("dropoff")
  if (!(Number(input.amount) > 0)) missing.push("amount")
  const needsReview = missing.length > 0

  const route = [pickup, ...stops, dropoff].filter(Boolean).join(" → ")
  const notes = [
    `${input.platformLabel} · screenshot scan ${marker}`,
    `Linked Earnings trip: ${input.tripId}`,
    route ? `Route: ${route}` : "",
    input.confirmationNo ? `Conf# ${input.confirmationNo}` : "",
    input.voucherNo ? `Voucher # ${input.voucherNo}` : "",
    needsReview ? `NEEDS REVIEW — missing: ${missing.join(", ")}` : "",
  ].filter(Boolean).join("\n")

  const reservation: Record<string, unknown> = {
    id: input.newId,
    clientId: "",
    passengerName: input.platformLabel,
    passengerPhone: "",
    serviceDate: input.serviceDate,
    pickupTime,
    passengers: 1,
    status: "Confirmed",
    pickupKind: "standard",
    pickupAddress: pickup,
    stopAddress: stops.join(" → "),
    dropoffAddress: dropoff,
    airport: "",
    airline: "",
    flightNumber: "",
    flightDate: "",
    scheduledArrival: "",
    terminal: "",
    gate: "",
    notes,
    photos: [],
    createdAt: input.nowIso,
    updatedAt: input.nowIso,
    stage: "",
    tolls: 0,
    tollHits: [],
    fare: Number(input.amount) > 0 ? Number(input.amount) : 0,
    tip: 0,
    tipAmount: 0,
    luggage: 0,
    fareAllIn: false,
    waitMinutes: "",
    paymentMethod: "",
    paid: false,
    paidAt: "",
    payRef: "",
    payVia: "",
    receiptChoice: "",
    cashTendered: 0,
    cashChange: 0,
    stageProofs: [],
    marketUber: 0,
    marketLyft: 0,
    marketEmpower: 0,
    marketThroo: 0,
    marketCheckedAt: "",
  }
  return { kind: "created", reservation, needsReview }
}
