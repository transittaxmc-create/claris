# Reservation Scanner migration — read-only technical review

Date: 2026-11-30  
Branch: `feat/copiloto-v7-reservation-scanner-audit`  
PR #89 / Issue #87  
Review scope: proposal SQL only; read-only CRM catalog verification. **No SQL/migration was executed.**

## Verified target and live state

- Target CRM Supabase ref: `mimgwleghecseoymgdug`; not the legacy Claris/Finance project.
- Read-only catalog query confirms `public.crm_messages` currently has only its legacy columns; the proposed scanner fields and `lane/fn/direction` are absent.
- Existing `reservation_id` and `client_id` are UUIDs; owner composite foreign keys exist for both relationships.
- RLS is enabled (not forced).
- Authenticated SELECT/INSERT/UPDATE/DELETE policies are owner-scoped.
- A separate anon INSERT grant and permissive `crm_messages_anon_insert` policy remain present. This is a separate blocker and is not remediated by the Scanner schema package.
- Current indexes are the primary-key index, user/status/created index and client index. Proposed scanner indexes do not collide by name with existing ones.
- Existing channel CHECK is limited to SMS/WhatsApp/Other; the proposal's scanner channel value Other is compatible.

## SQL design review — acceptable elements

- Additive schema on the existing inbox table, rather than a parallel inbox.
- JSON shape constraints, nullable high-confidence fingerprint, retry key separate from cross-batch dedupe, and owner-scoped uniqueness.
- One-to-one source/reservation linkage is constrained at the DB boundary; the state/link consistency check prevents a scanner source being marked linked without a reservation or vice versa.
- Existing Storage bucket is private and owner-folder policies were previously read-only verified; proposal does not broaden Storage access.
- The transaction contains preflight guards and reconciliation exceptions; it is not a rollback plan for post-commit data.

## Findings / refinements required before execution approval

1. **Legacy direction backfill needs a conservative review.** The current heuristic infers outbound from status `approved`/`sent` or `sent_at`, otherwise inbound. The existing table also has `send_state`, `send_via`, and `dispatched_at`. Before execution, reconcile these indicators and avoid silently classifying any ambiguous legacy outbound row as inbound. Prefer a targeted preflight report and explicit ambiguity guard or conservative manual reconciliation.
2. **Lock/statement duration.** The migration updates/backfills and validates several constraints, then builds indexes inside one transaction. On a populated table, assess row-lock and index-build duration in a disposable clone with synthetic volume representative of expected scale; avoid execution during active use until timing is known.
3. **Fingerprint / attempt-key semantics.** Confirm the app always generates non-empty, owner-scoped `scan_attempt_key` values for retries, that fingerprint inputs are stable and versioned, and that weak identity remains NULL/manual-review rather than fuzzy merge. Validate race handling against both unique indexes.
4. **Evidence path integrity.** SQL stores evidence metadata and hashes, not image bytes. The server and private Storage policy must verify object ownership/path segment, size, MIME/signature, upload compensation and signed URL authorization; metadata paths alone are not a security control.
5. **Source invariants.** Before applying, test synthetic rows against constraints: scanner rows must have canonical lane/fn/direction/channel/status, pending/unlinked initial state, owner and client/reservation composite-FK isolation, object/array JSON shapes and unique link. The proposal's checks should be complemented by route-level tests for these invariants.
6. **Separate security change.** Do not execute Scanner schema and webhook anonymous-write remediation as one implicit action. The anon INSERT finding remains independent and requires separate approval and execution planning.

## Decision

The migration proposal is **reviewable, but not execution-ready** until items 1–5 are addressed and a fresh preflight confirms the live schema. This review is not approval to execute. No DDL/DML, row content access, Storage upload, permissions, trigger, provider configuration, customer operation, deployment or merge occurred.
