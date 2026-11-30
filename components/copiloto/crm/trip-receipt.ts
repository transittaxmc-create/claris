import type { CRMReservation, Vehicle } from "./types"
import { chargeTotal, waitFeeOf } from "./sheets"

export type TripReceiptSnapshot = {
  receiptId: string
  reservationId: string
  issuedAt: string
  companyName: string
  businessArea: "transport" | "taxes"
  driverName: string
  vehicleDescription: string
  vehiclePlate: string
  passengerName: string
  passengerPhone: string
  passengerCount: number
  luggageCount: number | null
  serviceDate: string
  pickupTime: string
  terminal: string
  gate: string
  fareAllIn: boolean
  pickup: string
  stop: string
  dropoff: string
  airport: string
  flight: string
  fare: number
  tip: number
  tolls: number
  waiting: number
  total: number
  paid: boolean
  paymentMethod: string
  paidAt: string
  paymentReference: string
  cashTendered: number
  cashChange: number
  testOnly: boolean
  currency: "USD"
}

export function buildTripReceiptSnapshot(
  reservation: CRMReservation,
  vehicle: Vehicle,
  passengerName: string,
  issuedAt = new Date().toISOString(),
  businessArea: "transport" | "taxes" = "transport",
): TripReceiptSnapshot {
  const fare = Number(reservation.fare) || 0
  const tolls = Number(reservation.tolls) || 0
  const tip = Math.max(0, Number(reservation.tipAmount) || 0)
  const waiting = reservation.fareAllIn ? 0 : waitFeeOf(reservation)
  const total = Math.round((chargeTotal(reservation) + tip) * 100) / 100
  const vehicleDescription = [vehicle.year, vehicle.make, vehicle.model, vehicle.color].filter(Boolean).join(" ")
  const testOnly = reservation.paymentMethod === "TEST_ONLY" || reservation.receiptChoice === "TEST_ONLY"
  return Object.freeze({
    receiptId: "TR-" + reservation.id.slice(0, 8).toUpperCase(),
    reservationId: reservation.id,
    issuedAt,
    companyName: businessArea === "taxes" ? "Brakha Group Tax Services" : "Island City Transit",
    businessArea,
    driverName: vehicle.driver || "",
    vehicleDescription,
    vehiclePlate: vehicle.plate || "",
    passengerName: passengerName || reservation.passengerName || "Passenger",
    passengerPhone: reservation.passengerPhone || "",
    passengerCount: Math.max(1, Number(reservation.passengers) || 1),
    luggageCount: Number.isFinite(Number(reservation.luggageCount)) ? Number(reservation.luggageCount) : null,
    serviceDate: reservation.serviceDate || "",
    pickupTime: reservation.pickupTime || "",
    terminal: reservation.terminal || "",
    gate: reservation.gate || "",
    fareAllIn: reservation.fareAllIn === true,
    pickup: reservation.pickupAddress || "",
    stop: reservation.stopAddress || "",
    dropoff: reservation.dropoffAddress || "",
    airport: reservation.airport || "",
    flight: [reservation.airline, reservation.flightNumber].filter(Boolean).join(" "),
    fare,
    tip,
    tolls,
    waiting,
    total,
    paid: reservation.paid === true && !testOnly,
    paymentMethod: testOnly ? "" : reservation.paymentMethod || "",
    paidAt: reservation.paidAt || "",
    paymentReference: reservation.payRef || "",
    cashTendered: Number(reservation.cashTendered) || 0,
    cashChange: Number(reservation.cashChange) || 0,
    testOnly,
    currency: "USD" as const,
  })
}
