/**
 * Retired generic CRM inbound webhook handler.
 *
 * The former handler linked clients, classified inbound messages and emitted
 * push notifications before owner review. All inbound traffic must now use
 * the dedicated provider adapters and remain in owner quarantine.
 */
export type IncomingWebhookResult = { status: number; body: Record<string, unknown> }
export type IncomingWebhookNotification = {
  userId: string
  messageId: string
  channel: "SMS" | "WhatsApp" | "Other"
  fromName: string
  fromPhone: string
  body: string
  isOrder: boolean
}
export type IncomingWebhookDeps = {
  secret?: string
  accountMap?: string
  createAdminClient: () => any
  nowMs?: number
  notify?: (notification: IncomingWebhookNotification) => Promise<{ sent: number } | void>
}

export const CRM_WEBHOOK_EXT_SOURCE = "crm_webhook"

export async function handleCrmIncomingWebhook(
  _request: Request,
  _deps: IncomingWebhookDeps,
): Promise<IncomingWebhookResult> {
  return {
    status: 410,
    body: { ok: false, error: "legacy_generic_inbound_webhook_permanently_disabled" },
  }
}
