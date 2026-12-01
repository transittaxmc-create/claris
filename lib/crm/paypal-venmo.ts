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

export function paypalMoneyValue(amountCents: number): string {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new Error("paypal_venmo_amount_invalid")
  return (amountCents / 100).toFixed(2)
}
