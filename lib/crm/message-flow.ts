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

/**
 * Trip Detail MESSAGE STATE — the failure lookup must cover the
 * trip's whole thread (PR #107 follow-up, 2026-12-03). The persistent
 * approval/queue failure registry is keyed PER MESSAGE ROW, and the
 * failure is recorded on the row Miguel actually confirmed in the
 * inbox. That row is normally linked to the trip by CLIENT alone: a
 * row carries reservationId only when it was created against the
 * reservation itself. Trip Detail used to consult the registry for
 * ONE row only — the newest reservationId-stamped row — so whenever
 * the confirmed row was a different row of the same conversation,
 * the block painted the stamped row's chip with no reason at all
 * (verified QA 2026-12-03 07:12–07:18 EST on build 555496ef: the
 * block read "Incoming · PENDING — WAITING FOR APPROVAL" while the
 * inbox card and sheet showed "APPROVAL NOT SAVED IN THE CLOUD …
 * (approval_unavailable · 42703)" for the confirmed row).
 *
 * The trip's thread = rows stamped with THIS reservation, plus rows
 * of the same client that are not stamped with a DIFFERENT
 * reservation. Newest first.
 */
export type TripThreadMessageFields = {
  id: string
  reservationId?: string | null
  clientId?: string | null
  createdAt?: string | null
  sendState?: string | null
  sendError?: string | null
}

export type ApprovalFailureRecord = {
  reason: string
  at: string
  stage: "approval" | "queue"
}

const FAILURE_HIDDEN_SEND_STATES = ["queued", "sending", "sent"]

export function tripThreadMessages<T extends TripThreadMessageFields>(
  messages: readonly T[],
  reservation: { id: string; clientId?: string | null },
): T[] {
  return messages
    .filter(
      (m) =>
        m.reservationId === reservation.id ||
        (!m.reservationId && !!reservation.clientId && m.clientId === reservation.clientId),
    )
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
}

/** Newest recorded approval/queue failure anywhere in the trip's thread. */
export function findTripApprovalFailure<T extends TripThreadMessageFields>(
  thread: readonly T[],
  failureFor: (id: string) => ApprovalFailureRecord | null,
): { message: T; failure: ApprovalFailureRecord } | null {
  for (const m of thread) {
    if (FAILURE_HIDDEN_SEND_STATES.includes(String(m.sendState || ""))) continue
    const failure = failureFor(m.id)
    if (failure) return { message: m, failure }
  }
  return null
}

/** Newest row-level send error in the thread (fallback when no registry failure exists). */
export function findTripSendError<T extends TripThreadMessageFields>(thread: readonly T[]): T | null {
  for (const m of thread) {
    if (FAILURE_HIDDEN_SEND_STATES.includes(String(m.sendState || ""))) continue
    if (String(m.sendError || "").trim()) return m
  }
  return null
}
