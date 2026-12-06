/**
 * Temporary hard lock for all outbound communications.
 *
 * This stays false until the owner approval ledger, single-use atomic consume,
 * sender/channel/body binding, and emergency kill switch are implemented and
 * covered by adversarial tests. Do not flip this constant to enable sending.
 */
export const OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY = false

export const OUTBOUND_LOCK_ERROR = "owner_single_use_authorization_gate_not_ready"
