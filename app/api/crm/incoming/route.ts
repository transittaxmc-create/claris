import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { handleCrmIncomingWebhook } from "@/lib/crm/incoming-webhook-handler"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * Server-only inbound CRM webhook. Requires a timestamp-bound HMAC and an
 * exact provider account mapping (CRM_WEBHOOK_ACCOUNT_MAP). Never accepts
 * an owner ID from the provider payload or uses anon INSERT. The moment a
 * message is filed, the server itself pushes the instant alert to the
 * owner's devices — no agent pass, no phone bridge.
 */
export async function POST(request: Request) {
  const result = await handleCrmIncomingWebhook(request, {
    secret: process.env.CRM_WEBHOOK_SIGNING_SECRET,
    accountMap: process.env.CRM_WEBHOOK_ACCOUNT_MAP,
    createAdminClient: crmSupabaseAdmin,
  })
  return NextResponse.json(result.body, { status: result.status })
}
