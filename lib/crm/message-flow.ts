/** Pure decisions for the CRM message path. No network. */

/** Miguel's business line — shown on receipts and message drafts. */
export const BUSINESS_PHONE_DISPLAY = "(934) 208-1400"

/** PostgREST filter that matches a message still waiting for approval. */
export const APPROVABLE_SEND_STATE_FILTER =
  'send_state.is.null,send_state.eq."",send_state.eq.failed,send_state.eq.pending'

export function canApproveSendState(state: unknown): boolean {
  const value = String(state ?? "").trim().toLowerCase()
  return value === "" || value === "failed" || value === "pending"
}
