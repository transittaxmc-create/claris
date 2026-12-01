import { insertIncomingSms } from "@/lib/crm/incoming-insert"
import { handleIncomingSms } from "@/lib/crm/incoming-handler"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * SMS intake for messages arriving through the authenticated phone bridge.
 * The paired-phone listener is external; this HTTP endpoint is only its
 * receiving boundary. No sender-supplied owner or user_id is accepted.
 */
export async function POST(request: Request) {
  return handleIncomingSms(
    request,
    process.env.CRM_WEBHOOK_SECRET,
    insertIncomingSms,
  )
}
