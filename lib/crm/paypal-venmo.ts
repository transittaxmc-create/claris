import "server-only"

const PAYPAL_SANDBOX_BASE = "https://api-m.sandbox.paypal.com"

type PayPalAccessToken = { access_token?: string; expires_in?: number }
type PayPalApiError = { name?: string; message?: string; details?: unknown }

export async function getPayPalSandboxAccessToken(): Promise<string> {
  const clientId = process.env.PAYPAL_SANDBOX_CLIENT_ID || ""
  const clientSecret = process.env.PAYPAL_SANDBOX_CLIENT_SECRET || ""
  if (!clientId || !clientSecret) throw new Error("paypal_venmo_sandbox_not_configured")

  const basic = Buffer.from(clientId + ":" + clientSecret, "utf8").toString("base64")
  const response = await fetch(PAYPAL_SANDBOX_BASE + "/v1/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: "Basic " + basic,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  })
  const payload = await response.json().catch(() => ({})) as PayPalAccessToken
  if (!response.ok || !payload.access_token) throw new Error("paypal_venmo_sandbox_auth_failed")
  return payload.access_token
}

export async function paypalSandboxRequest<T>(
  accessToken: string,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(PAYPAL_SANDBOX_BASE + path, {
    ...init,
    headers: {
      Authorization: "Bearer " + accessToken,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(init.headers || {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  })
  const payload = await response.json().catch(() => ({})) as T & PayPalApiError
  if (!response.ok) {
    const error = new Error("paypal_venmo_sandbox_api_error") as Error & { status?: number }
    error.status = response.status
    throw error
  }
  return payload as T
}

export function paypalSandboxConfigured(): boolean {
  return Boolean(
    process.env.PAYPAL_SANDBOX_CLIENT_ID &&
    process.env.PAYPAL_SANDBOX_CLIENT_SECRET &&
    process.env.NEXT_PUBLIC_PAYPAL_SANDBOX_CLIENT_ID,
  )
}


type VenmoReservationLike = {
  fare?: unknown
  fare_all_in?: unknown
  tolls?: unknown
  tip_amount?: unknown
  wait_minutes?: unknown
  pickup_kind?: unknown
  arrived_at?: unknown
  flight_status?: unknown
  flight_landed_at?: unknown
}

export type PayPalVenmoReservationSnapshot = {
  fare: number
  fare_all_in: boolean
  tolls: number
  tip_amount: number
  wait_minutes: number
  pickup_kind: "airport" | "standard"
  arrived_at: string | null
  flight_status: "landed" | null
  flight_landed_at: string | null
}

function normalizedNumber(value: unknown): number {
  const number = Number(value)
  return Number.isFinite(number) ? number : 0
}

function normalizedTimestamp(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null
  const timestamp = new Date(String(value))
  return Number.isFinite(timestamp.getTime()) ? timestamp.toISOString() : null
}

export function buildPayPalVenmoReservationSnapshot(
  reservation: VenmoReservationLike,
): PayPalVenmoReservationSnapshot {
  const landed = reservation.flight_status === "landed"
  return {
    fare: normalizedNumber(reservation.fare),
    fare_all_in: reservation.fare_all_in === true,
    tolls: normalizedNumber(reservation.tolls),
    tip_amount: normalizedNumber(reservation.tip_amount),
    wait_minutes: Math.max(0, Math.floor(normalizedNumber(reservation.wait_minutes))),
    pickup_kind: reservation.pickup_kind === "airport" ? "airport" : "standard",
    arrived_at: normalizedTimestamp(reservation.arrived_at),
    flight_status: landed ? "landed" : null,
    flight_landed_at: landed ? normalizedTimestamp(reservation.flight_landed_at) : null,
  }
}

export function samePayPalVenmoReservationSnapshot(
  reservation: VenmoReservationLike,
  snapshot: unknown,
): boolean {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return false
  const current = buildPayPalVenmoReservationSnapshot(reservation)
  const candidate = buildPayPalVenmoReservationSnapshot(snapshot as VenmoReservationLike)
  return JSON.stringify(current) === JSON.stringify(candidate)
}

export function paypalMoneyValue(amountCents: number): string {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new Error("paypal_venmo_amount_invalid")
  return (amountCents / 100).toFixed(2)
}
