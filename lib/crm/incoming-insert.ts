import "server-only"
import { createClient } from "@supabase/supabase-js"
import { parseMessageForReservation } from "@/lib/crm/parse-message"
import { isPickupAlert } from "@/lib/crm/pickup-alert"
import type { IncomingSmsPayload } from "@/lib/crm/incoming-validation"

const CRM_PROJECT_ORIGIN = "https://mimgwleghecseoymgdug.supabase.co"

/**
 * Narrow server-only ingestion operation.
 * Never export the Supabase client or accept owner/user/tenant identifiers.
 * The database trigger assigns the fixed Transport owner when user_id is omitted.
 */
export async function insertIncomingSms(payload: IncomingSmsPayload): Promise<boolean> {
  const configuredUrl = process.env.NEXT_PUBLIC_CRM_SUPABASE_URL || ""
  const serviceKey = process.env.CRM_SUPABASE_SERVICE_ROLE_KEY || ""

  let origin = ""
  try {
    origin = new URL(configuredUrl).origin
  } catch {
    return false
  }
  if (origin !== CRM_PROJECT_ORIGIN || !serviceKey) return false

  const supabase = createClient(configuredUrl, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: { headers: { "x-application-name": "copiloto-v7-sms-ingress" } },
  })

  const parsed = parseMessageForReservation(payload.body)
  const isOrder = isPickupAlert({ body: payload.body, lane: "sms_transport", direction: "inbound" }) || Boolean(parsed.pickupAddress || parsed.dropoffAddress || parsed.serviceDate)
  const { error } = await supabase.from("crm_messages").insert({
    channel: "SMS",
    from_phone: payload.from,
    from_name: payload.fromName || payload.from,
    body: payload.body,
    status: "pending",
    needs_follow_up: isOrder,
    // Intentionally omit user_id: the verified DB trigger supplies the fixed owner.
  })

  return !error
}
