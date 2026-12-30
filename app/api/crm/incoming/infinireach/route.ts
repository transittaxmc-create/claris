import { NextResponse } from "next/server"
import { crmSupabaseAdmin } from "@/lib/crm/supabase-admin"
import { handleInfiniReachWebhook } from "@/lib/crm/infinireach-webhook"
import { crmPushIsConfigured, sendCrmPushToUser } from "@/lib/crm-push"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * InfiniReach adapter (§122). The SMS gateway app on the business phone
 * signs its webhooks HMAC-SHA256 over the raw body only — a format the §96
 * door (/api/crm/incoming) can never accept, since it demands a
 * timestamp-bound signature. This route verifies InfiniReach's own
 * signature with the same CRM_WEBHOOK_SIGNING_SECRET, translates its
 * payload, and files the message through the untouched §96 handler: the
 * owner still comes only from CRM_WEBHOOK_ACCOUNT_MAP, and the moment a
 * message is filed the server itself pushes the instant alert.
 */
export async function POST(request: Request) {
  const result = await handleInfiniReachWebhook(request, {
    secret: process.env.CRM_WEBHOOK_SIGNING_SECRET,
    accountMap: process.env.CRM_WEBHOOK_ACCOUNT_MAP,
    createAdminClient: crmSupabaseAdmin,
    notify: async (notification) => {
      if (!crmPushIsConfigured()) return { sent: 0 }
      const title = notification.isOrder ? "🚨 POSSIBLE RESERVATION — open Copiloto now" : "New client message"
      const body = (notification.fromName + ": " + notification.body).slice(0, 1000)
      const push = await sendCrmPushToUser(notification.userId, {
        title,
        body,
        url: "/?message=" + encodeURIComponent(notification.messageId),
        tag: "crm-incoming-" + notification.messageId,
      })
      return { sent: push.sent }
    },
  })
  return NextResponse.json(result.body, { status: result.status })
}
