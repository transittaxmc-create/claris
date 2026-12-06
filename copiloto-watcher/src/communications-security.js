// Independent fail-closed guard for the Node.js Samsung/Muse runtime.
// The owner authorization ledger, exact payload binding, atomic consume and
// final physical receiver check are implemented in this branch. Keep false
// until the database migrations are safely applied, every installed executor
// is upgraded, the Samsung receiver is verified, and adversarial/live-owner
// testing is complete. CI passing alone never enables physical sends.
export const OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY = false;
export const OUTBOUND_LOCK_ERROR = "owner_single_use_authorization_gate_not_ready";
