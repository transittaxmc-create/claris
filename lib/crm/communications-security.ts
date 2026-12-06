/**
 * Fail-closed release gate for every outbound communications executor.
 *
 * Keep false until atomic single-use owner authorization is implemented and
 * tested for the exact message body, recipient, sender, channel, provider,
 * executor, expiry and MFA-authenticated owner session; the global kill
 * switch is enforced; all legacy dispatch/retry paths are blocked; and the
 * adversarial test suite passes.
 *
 * Provider environment flags and CRM row approval are not substitutes for
 * this gate. Never enable this constant merely because CI is green.
 */
export const OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY = false

export const OUTBOUND_LOCK_ERROR = "owner_single_use_authorization_gate_not_ready"
