import { createHash, randomUUID } from "node:crypto"

type ReservationRow = Record<string, unknown>
export type ReceiptBusinessArea = "transport" | "taxes"

const money = (value: unknown) => Math.round((Math.max(0, Number(value) || 0) + Number.EPSILON) * 100) / 100
const string = (value: unknown) => typeof value === "string" ? value : value == null ? "" : String(value)

export function buildServerTripReceiptSnapshot(
  row: ReservationRow,
  businessArea: ReceiptBusinessArea,
  receiptVersion: number,
  issuedAt = new Date().toISOString(),
  vehicle: Record<string, unknown> = {},
) {
  const fare = money(row.fare)
  const tolls = money(row.tolls)
  const tip = money(Math.max(Number(row.tip) || 0, Number(row.tip_amount) || 0))
  const waitMinutes = Math.max(0, Number.parseFloat(string(row.wait_minutes)) || 0)
  const grace = row.pickup_kind === "airport" ? 30 : 15
  const waitingRaw = money(Math.max(0, waitMinutes - grace))
  const meta = (() => { const m = /\[Copiloto receipt:([^\]]*)\]/.exec(string(row.notes)); if (!m) return { fees: [] as Array<{label:string;amount:number;includeInReceiptTotal?:boolean}>, driver: "", tollsInc: undefined as boolean|undefined, waitInc: undefined as boolean|undefined, overage: "" }; try { const o = JSON.parse(Buffer.from(m[1].trim(), "base64url").toString("utf8")); return { fees: Array.isArray(o.fees) ? o.fees.filter((f: {label?:unknown;amount?:unknown}) => typeof f?.label === "string" && Number(f.amount) > 0).map((f: {label:string;amount:number;includeInReceiptTotal?:boolean}) => ({ label: f.label, amount: money(f.amount), includeInReceiptTotal: f.includeInReceiptTotal })) : [], driver: typeof o.driver === "string" ? o.driver : "", tollsInc: typeof o.tollsInc === "boolean" ? o.tollsInc : undefined, waitInc: typeof o.waitInc === "boolean" ? o.waitInc : undefined, overage: o.overage === "tip" || o.overage === "change" ? o.overage : "" } } catch { return { fees: [], driver: "" } } })()
  /* §289: switches INCLUDE IN RECEIPT TOTAL también en el snapshot
     del servidor; lo OFF no suma ni sale como línea del cliente. */
  const tollsInc = typeof meta.tollsInc === "boolean" ? meta.tollsInc : row.fare_all_in !== true
  const waitInc = typeof meta.waitInc === "boolean" ? meta.waitInc : row.fare_all_in !== true
  const waiting = waitInc ? waitingRaw : 0
  const fees = meta.fees.filter((f: { includeInReceiptTotal?: boolean }) => f.includeInReceiptTotal !== false)
  const feesTotal = money(fees.reduce((s: number, f: { label: string; amount: number }) => s + f.amount, 0))
  const total = money(fare + (tollsInc ? tolls : 0) + waiting + tip + feesTotal)
  const testOnly = row.payment_method === "TEST_ONLY" || row.receipt_choice === "TEST_ONLY"
  const companyName = businessArea === "taxes" ? "Brakha Group Tax Services" : "Island City Transit"
  const receiptId = "TR-" + string(row.id).replace(/-/g, "").slice(0, 12).toUpperCase() + "-V" + receiptVersion
  return Object.freeze({
    receiptId,
    receiptVersion,
    reservationId: string(row.id),
    issuedAt,
    companyName,
    businessArea,
    driverName: meta.driver || "Miguel",
    vehicleDescription: [vehicle.year, vehicle.make, vehicle.model, vehicle.color].map(string).filter(Boolean).join(" "),
    vehiclePlate: string(vehicle.plate),
    passengerName: string(row.passenger_name) || "Passenger",
    passengerPhone: string(row.passenger_phone),
    passengerCount: Math.max(1, Number(row.passengers) || 1),
    luggageCount: Number.isFinite(Number(row.luggage_count)) ? Number(row.luggage_count) : null,
    serviceDate: string(row.service_date),
    pickupTime: string(row.pickup_time),
    terminal: string(row.terminal),
    gate: string(row.gate),
    fareAllIn: row.fare_all_in === true,
    pickup: string(row.pickup_address),
    stop: string(row.stop_address),
    dropoff: string(row.dropoff_address),
    airport: string(row.airport),
    flight: [string(row.airline), string(row.flight_number)].filter(Boolean).join(" "),
    fare,
    tip,
    tolls: tollsInc ? tolls : 0,
    tollsIncludedInPrice: !tollsInc && tolls > 0,
    waiting,
    total,
    extraFees: fees,
    paid: row.paid === true && !testOnly,
    paymentMethod: testOnly ? "" : string(row.payment_method),
    paidAt: string(row.paid_at),
    paymentReference: string(row.pay_ref),
    cashTendered: money(row.cash_tendered),
    cashChange: meta.overage === "tip" ? 0 : money(row.cash_change),
    testOnly,
    currency: "USD" as const,
  })
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(stableJson).join(",") + "]"
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => left.localeCompare(right))
    return "{" + entries.map(([key, item]) => JSON.stringify(key) + ":" + stableJson(item)).join(",") + "}"
  }
  return JSON.stringify(value) ?? "null"
}

export function canonicalReceiptHash(snapshot: Record<string, unknown>): string {
  return createHash("sha256").update(stableJson(snapshot)).digest("hex")
}

/**
 * Content identity deliberately excludes the receipt's generated identity,
 * version and issue timestamp. Reopening an unchanged trip must reuse its
 * saved receipt instead of creating a duplicate version.
 */
export function canonicalReceiptContentHash(snapshot: Record<string, unknown>): string {
  const content = Object.fromEntries(
    Object.entries(snapshot).filter(([key]) => key !== "receiptId" && key !== "receiptVersion" && key !== "issuedAt"),
  )
  return createHash("sha256").update(stableJson(content)).digest("hex")
}

export function newReceiptRecordId(): string {
  return randomUUID()
}
