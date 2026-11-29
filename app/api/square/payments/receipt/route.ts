import "server-only"
import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { getSquareSandboxAccessToken } from "@/lib/square/token-service"
import { SQUARE_API_VERSION } from "@/lib/square/oauth"
import { squarePaymentMatchesLedger } from "@/lib/square/webhook-security.mjs"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const SQUARE_API_BASE = "https://connect.squareupsandbox.com/v2"

function safeSquareReceiptUrl(value: unknown) {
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

type SquarePaymentReceipt = {
  id?: string
  status?: string
  receipt_url?: string
  location_id?: string
  created_at?: string
  updated_at?: string
  source_type?: string
  reference_id?: string
  amount_money?: { amount?: number; currency?: string }
  cash_details?: { buyer_supplied_money?: { amount?: number; currency?: string }; change_back_money?: { amount?: number; currency?: string } }
}

export async function GET(request: Request) {
  const supabase = await crmSupabaseServer()
  if (!supabase) return NextResponse.json({ error: "crm_not_configured" }, { status: 503 })
  const { data, error } = await supabase.auth.getClaims()
  const userId = (data?.claims as { sub?: string } | undefined)?.sub
  if (error || !userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const paymentId = new URL(request.url).searchParams.get("paymentId") || ""
  if (!/^[A-Za-z0-9_-]{1,200}$/.test(paymentId)) {
    return NextResponse.json({ error: "invalid_payment_id" }, { status: 400 })
  }

  // Prove the requested Square payment belongs to this CRM user's ledger
  // before making any provider request.
  const { data: ledger, error: ledgerError } = await supabase.from("crm_square_payments")
    .select("id,user_id,square_payment_id,status,square_response,receipt_status,amount_minor,currency,payment_method,cash_tendered_minor,cash_change_minor")
    .eq("user_id", userId)
    .eq("square_payment_id", paymentId)
    .maybeSingle()
  if (ledgerError) return NextResponse.json({ error: "payment_ledger_unavailable" }, { status: 503 })
  if (!ledger) return NextResponse.json({ error: "payment_not_found" }, { status: 404 })

  if (ledger.status !== "completed") return NextResponse.json({ error: "payment_not_completed" }, { status: 409 })
  const locationId = process.env.SQUARE_SANDBOX_LOCATION_ID
  if (!locationId) return NextResponse.json({ error: "square_location_not_configured" }, { status: 503 })

  const stored = ledger.square_response && typeof ledger.square_response === "object"
    ? ledger.square_response as Record<string, unknown>
    : {}
  const storedReceipt = safeSquareReceiptUrl(stored.receipt_url)
  if (storedReceipt) {
    return NextResponse.json({
      ok: true,
      paymentId,
      status: ledger.status,
      receiptStatus: "available",
      receiptUrl: storedReceipt,
      delivery: "not_sent",
    }, { headers: { "Cache-Control": "no-store" } })
  }

  const token = await getSquareSandboxAccessToken(userId)
  if (!token.ok) return NextResponse.json({ error: "square_not_connected" }, { status: 409 })

  let response: Response
  try {
    response = await fetch(SQUARE_API_BASE + "/payments/" + encodeURIComponent(paymentId), {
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
    return NextResponse.json({ error: "square_receipt_lookup_failed" }, { status: 502 })
  }
  if (!response.ok) return NextResponse.json({ error: "square_receipt_lookup_failed" }, { status: 502 })

  let payment: SquarePaymentReceipt | undefined
  try {
    const payload = await response.json() as { payment?: SquarePaymentReceipt }
    payment = payload.payment
  } catch {}
  if (!payment?.id || payment.id !== paymentId || payment.reference_id !== ledger.id
    || !squarePaymentMatchesLedger(payment, ledger, locationId)) {
    return NextResponse.json({ error: "square_receipt_response_invalid" }, { status: 502 })
  }

  const receiptUrl = safeSquareReceiptUrl(payment.receipt_url)
  const safeSnapshot = {
    status: payment.status || ledger.status,
    receipt_url: receiptUrl,
    location_id: payment.location_id || stored.location_id || null,
    created_at: payment.created_at || stored.created_at || null,
    updated_at: payment.updated_at || stored.updated_at || null,
    amount_minor: Number(payment.amount_money?.amount),
    currency: payment.amount_money?.currency || null,
    source_type: payment.source_type || null,
    reference_id: payment.reference_id,
    cash_change_minor: ledger.cash_change_minor ?? null,
  }

  const admin = crmSupabaseAdmin()
  if (!admin) return NextResponse.json({ error: "crm_server_not_configured" }, { status: 503 })
  const { error: updateError } = await admin.from("crm_square_payments").update({
    square_response: safeSnapshot,
    receipt_status: receiptUrl ? "available" : "not_available",
  }).eq("id", ledger.id).eq("user_id", userId)
  if (updateError) return NextResponse.json({ error: "receipt_status_save_failed" }, { status: 502 })

  return NextResponse.json({
    ok: true,
    paymentId,
    status: payment.status || ledger.status,
    receiptStatus: receiptUrl ? "available" : "not_available",
    receiptUrl,
    delivery: "not_sent",
  }, { headers: { "Cache-Control": "no-store" } })
}
