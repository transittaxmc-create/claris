// Independent fail-closed guard for the Node.js Samsung/Muse runtime.
// Keep false until the central owner single-use authorization ledger is
// implemented, connected to this executor, and adversarially verified.
export const OWNER_SINGLE_USE_AUTHORIZATION_GATE_READY = false;
export const OUTBOUND_LOCK_ERROR = "owner_single_use_authorization_gate_not_ready";
