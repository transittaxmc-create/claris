import { createHash } from "node:crypto"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { getSquareSandboxAccessToken } from "@/lib/square/token-service"
import { SQUARE_API_VERSION } from "@/lib/square/oauth"

type ClarisCustomer = {
  id: string
  name: string
  company?: string | null
  email?: string | null
  phone?: string | null
  square_customer_id?: string | null
}

type SquareCustomer = {
  id: string
  email_address?: string
  phone_number?: string
}

type SearchResponse = { customers?: SquareCustomer[] }
type CreateResponse = { customer?: SquareCustomer }

export type SquareCustomerSyncResult =
  | { ok: true; squareCustomerId: string; outcome: "created" | "linked" | "already_linked" }
  | { ok: false; reason: "not_connected" | "server_not_configured" | "square_request_failed" | "multiple_matches" | "invalid_customer" | "save_failed" }

const SQUARE_API_BASE = "https://connect.squareupsandbox.com/v2"

function customerIdempotencyKey(userId: string, clientId: string) {
  return createHash("sha256")
    .update(`claris-square-customer:${userId}:${clientId}`)
    .digest("base64url")
    .slice(0, 40)
}

async function squareFetch(path: string, accessToken: string, body?: unknown) {
  return fetch(`${SQUARE_API_BASE}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Square-Version": SQUARE_API_VERSION,
      Accept: "application/json",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  })
}

function splitName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return {
    given_name: parts[0]?.slice(0, 300) || "Customer",
    ...(parts.length > 1 ? { family_name: parts.slice(1).join(" ").slice(0, 300) } : {}),
  }
}

/**
 * Links one CRM-owned client to exactly one Square Customer. The caller must
 * pass a client ID already read through the authenticated CRM session.
 */
export async function syncSquareCustomer(userId: string, client: ClarisCustomer): Promise<SquareCustomerSyncResult> {
  const admin = crmSupabaseAdmin()
  if (!admin) return { ok: false, reason: "server_not_configured" }

  const token = await getSquareSandboxAccessToken(userId)
  if (!token.ok) {
    return { ok: false, reason: token.reason === "server_not_configured" ? "server_not_configured" : "not_connected" }
  }

  await admin.from("crm_clients")
    .update({ square_sync_state: "pending" })
    .eq("id", client.id)
    .eq("user_id", userId)

  if (client.square_customer_id) {
    const existing = await squareFetch(`/customers/${encodeURIComponent(client.square_customer_id)}`, token.accessToken)
    if (existing.ok) {
      const { error } = await admin.from("crm_clients").update({
        square_sync_state: "synced",
        square_synced_at: new Date().toISOString(),
      }).eq("id", client.id).eq("user_id", userId)
      return error
        ? { ok: false, reason: "save_failed" }
        : { ok: true, squareCustomerId: client.square_customer_id, outcome: "already_linked" }
    }
    await admin.from("crm_clients").update({ square_sync_state: "failed" }).eq("id", client.id).eq("user_id", userId)
    return { ok: false, reason: "square_request_failed" }
  }

  const matches = new Map<string, SquareCustomer>()
  const email = client.email?.trim().toLowerCase()
  const phone = client.phone?.trim()

  try {
    if (email) {
      const response = await squareFetch("/customers/search", token.accessToken, {
        limit: 10,
        query: { filter: { email_address: { exact: email } } },
      })
      if (!response.ok) throw new Error("square_customer_search_failed")
      const result = await response.json() as SearchResponse
      for (const customer of result.customers || []) {
        if (customer.id && customer.email_address?.trim().toLowerCase() === email) matches.set(customer.id, customer)
      }
    }

    if (phone) {
      const response = await squareFetch("/customers/search", token.accessToken, {
        limit: 10,
        query: { filter: { phone_number: { exact: phone } } },
      })
      if (!response.ok) throw new Error("square_customer_search_failed")
      const result = await response.json() as SearchResponse
      for (const customer of result.customers || []) {
        if (customer.id && customer.phone_number?.trim() === phone) matches.set(customer.id, customer)
      }
    }

    if (matches.size > 1) {
      await admin.from("crm_clients").update({ square_sync_state: "failed" }).eq("id", client.id).eq("user_id", userId)
      return { ok: false, reason: "multiple_matches" }
    }

    let squareCustomerId: string
    let outcome: "created" | "linked"
    if (matches.size === 1) {
      squareCustomerId = [...matches.keys()][0]
      outcome = "linked"
    } else {
      const body = {
        idempotency_key: customerIdempotencyKey(userId, client.id),
        ...splitName(client.name),
        ...(client.company?.trim() ? { company_name: client.company.trim().slice(0, 300) } : {}),
        ...(email ? { email_address: email } : {}),
        ...(phone ? { phone_number: phone } : {}),
        reference_id: client.id,
      }
      const response = await squareFetch("/customers", token.accessToken, body)
      if (!response.ok) throw new Error("square_customer_create_failed")
      const result = await response.json() as CreateResponse
      if (!result.customer?.id) throw new Error("square_customer_create_invalid_response")
      squareCustomerId = result.customer.id
      outcome = "created"
    }

    const { error: saveError } = await admin.from("crm_clients").update({
      square_customer_id: squareCustomerId,
      square_sync_state: "synced",
      square_synced_at: new Date().toISOString(),
    }).eq("id", client.id).eq("user_id", userId)

    if (saveError) return { ok: false, reason: "save_failed" }
    return { ok: true, squareCustomerId, outcome }
  } catch {
    await admin.from("crm_clients").update({ square_sync_state: "failed" }).eq("id", client.id).eq("user_id", userId)
    return { ok: false, reason: "square_request_failed" }
  }
}
