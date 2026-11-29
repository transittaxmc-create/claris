import "server-only"
import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { getSquareSandboxAccessToken } from "@/lib/square/token-service"
import { SQUARE_API_VERSION } from "@/lib/square/oauth"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const SQUARE_API_BASE = "https://connect.squareupsandbox.com/v2"

function safeSquareInvoiceUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) return null
  try {
    const url = new URL(value)
    const allowed = ["squareup.com", "square.site"]
    if (url.protocol !== "https:" || !allowed.some((host) => url.hostname === host || url.hostname.endsWith("." + host))) {
      return null
    }
    return url.toString()
  } catch {
    return null
  }
}

type SquareInvoice = {
  id?: string
  status?: string
  title?: string
  invoice_number?: string
  order_id?: string
  public_url?: string
  delivery_method?: string
  due_date?: string
  scheduled_at?: string
  created_at?: string
  updated_at?: string
  version?: number
  primary_recipient?: { customer_id?: string }
}

export async function GET(request: Request) {
  const supabase = await crmSupabaseServer()
  if (!supabase) return NextResponse.json({ error: "crm_not_configured" }, { status: 503 })
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const locationId = process.env.SQUARE_SANDBOX_LOCATION_ID
  if (!locationId) return NextResponse.json({ error: "square_location_not_configured" }, { status: 503 })

  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ error: "crm_server_not_configured" }, { status: 503 })
  const { data: connection, error: connectionError } = await admin.from("crm_square_connections")
    .select("environment,connection_status,scopes")
    .eq("user_id", userId)
    .eq("environment", "sandbox")
    .maybeSingle()
  if (connectionError) return NextResponse.json({ error: "square_connection_unavailable" }, { status: 503 })
  if (!connection || connection.connection_status !== "connected" || connection.environment !== "sandbox") {
    return NextResponse.json({ error: "square_not_connected" }, { status: 409 })
  }
  if (!Array.isArray(connection.scopes) || !connection.scopes.includes("INVOICES_READ")) {
    return NextResponse.json({ error: "square_invoice_scope_required" }, { status: 409 })
  }

  const url = new URL(request.url)
  const cursor = url.searchParams.get("cursor") || ""
  if (cursor.length > 1000) return NextResponse.json({ error: "invalid_cursor" }, { status: 400 })

  const token = await getSquareSandboxAccessToken(userId)
  if (!token.ok) return NextResponse.json({ error: "square_not_connected" }, { status: 409 })

  const query = new URLSearchParams({ location_id: locationId, limit: "50" })
  if (cursor) query.set("cursor", cursor)

  let response: Response
  try {
    response = await fetch(SQUARE_API_BASE + "/invoices?" + query.toString(), {
      method: "GET",
      headers: {
        Authorization: "Bearer " + token.accessToken,
        "Square-Version": SQUARE_API_VERSION,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    })
  } catch {
    return NextResponse.json({ error: "square_invoice_request_failed" }, { status: 502 })
  }
  if (!response.ok) return NextResponse.json({ error: "square_invoice_request_failed" }, { status: 502 })

  let payload: { invoices?: SquareInvoice[]; cursor?: string }
  try {
    payload = await response.json()
  } catch {
    return NextResponse.json({ error: "square_invoice_response_invalid" }, { status: 502 })
  }

  const invoices = (payload.invoices || []).flatMap((invoice) => {
    if (!invoice.id) return []
    return [{
      id: invoice.id,
      status: invoice.status || "UNKNOWN",
      title: invoice.title || "",
      invoiceNumber: invoice.invoice_number || "",
      orderId: invoice.order_id || null,
      customerId: invoice.primary_recipient?.customer_id || null,
      publicUrl: safeSquareInvoiceUrl(invoice.public_url),
      deliveryMethod: invoice.delivery_method || null,
      dueDate: invoice.due_date || null,
      scheduledAt: invoice.scheduled_at || null,
      createdAt: invoice.created_at || null,
      updatedAt: invoice.updated_at || null,
      version: typeof invoice.version === "number" ? invoice.version : null,
    }]
  })

  return NextResponse.json({
    ok: true,
    environment: "sandbox",
    invoices,
    nextCursor: payload.cursor || null,
  }, { headers: { "Cache-Control": "no-store" } })
}
