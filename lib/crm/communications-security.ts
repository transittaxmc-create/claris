/**
 * Temporary hard lock for all outbound communications.
 *
 * The owner authorization ledger, AAL2 issue flow, atomic consume, exact
 * payload binding, inbound quarantine and independent kill switch are now
 * implemented in this branch. Keep this false until the migrations are
 * safely applied, every deployed executor is upgraded, the physical Samsung
 * receiver is verified, and the full adversarial/live-owner test plan passes.
 * Never flip this flag merely because CI is green.
 */
export const OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY = false

export const OUTBOUND_LOCK_ERROR = "owner_single_use_authorization_gate_not_ready"
