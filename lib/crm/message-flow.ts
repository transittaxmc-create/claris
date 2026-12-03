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

/**
 * Confirmation binding (PR #107, section D): a customer-message
 * confirmation is valid only for the exact message id, recipient and
 * text it was opened with. The snapshot is taken when the dialog opens;
 * any later change to the bound message — status, send state, sender
 * phone, body, linked client, or the draft reply — invalidates it, on
 * mobile and desktop alike. The one tolerated draft change is the
 * approval's own save landing mid-dialog (the draft becomes the exact
 * confirmed text).
 */
export type ConfirmationBindingSnapshot = {
  messageId: string
  recipient: string
  text: string
  status: string
  sendState: string
  fromPhone: string
  body: string
  clientId: string
  draftReply: string
}

export type ConfirmationMessageFields = {
  status?: string | null
  sendState?: string | null
  fromPhone?: string | null
  body?: string | null
  clientId?: string | null
  draftReply?: string | null
}

export function confirmationSnapshot(args: {
  messageId: string
  recipient: string
  text: string
  message: ConfirmationMessageFields
}): ConfirmationBindingSnapshot {
  const m = args.message
  return {
    messageId: args.messageId,
    recipient: args.recipient,
    text: args.text.trim(),
    status: String(m.status || ""),
    sendState: String(m.sendState || ""),
    fromPhone: String(m.fromPhone || ""),
    body: String(m.body || ""),
    clientId: String(m.clientId || ""),
    draftReply: String(m.draftReply || ""),
  }
}

export function confirmationStillValid(
  snapshot: ConfirmationBindingSnapshot,
  current: ConfirmationMessageFields | undefined,
  currentRecipient: string,
): boolean {
  if (!current) return false
  if (currentRecipient !== snapshot.recipient) return false
  if (String(current.status || "") !== snapshot.status) return false
  if (String(current.sendState || "") !== snapshot.sendState) return false
  if (String(current.fromPhone || "") !== snapshot.fromPhone) return false
  if (String(current.body || "") !== snapshot.body) return false
  if (String(current.clientId || "") !== snapshot.clientId) return false
  const draft = String(current.draftReply || "")
  if (draft !== snapshot.draftReply && draft.trim() !== snapshot.text) return false
  return true
}
