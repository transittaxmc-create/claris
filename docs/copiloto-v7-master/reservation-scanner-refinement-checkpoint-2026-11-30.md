# Reservation Scanner — refinement checkpoint / pre-execution gate

Date: 2026-11-30
Branch: `feat/copiloto-v7-reservation-scanner-audit`
PR #89 / Issue #87
Status: READ-ONLY REVIEW AND DOCUMENTATION ONLY. No SQL was executed.

## Scope
Review the provenance migration proposal at `reservation-scanner-provenance-migration-proposal-2026-11-29.sql`. Target remains the dedicated CRM Supabase project `mimgwleghecseoymgdug`; never the legacy Finance project `zrcnpmipdhpjdjkfrrgt`.

## Gate A — conservative legacy direction classification
The proposed heuristic treats rows as outbound when `status` is `approved`/`sent` or `sent_at` is populated, otherwise inbound. This is not yet sufficiently conservative because the existing table also has `send_state`, `send_via`, and `dispatched_at`.

Before backfill, produce a read-only reconciliation report with:
- counts by status, send_state, send_via, sent_at-present, dispatched_at-present;
- counts of rows where indicators conflict;
- a sample-independent count (do not expose message bodies) of ambiguous rows;
- separate count of rows with no outbound indicators at all.

Do not automatically label ambiguous rows inbound. Require explicit reconciliation or a fail-closed migration guard. Preflight must avoid selecting message bodies or other customer content.

Read-only example (adapt only after confirming actual column names and types):
```sql
select
  status,
  send_state,
  send_via,
  (sent_at is not null) as has_sent_at,
  (dispatched_at is not null) as has_dispatched_at,
  count(*) as row_count
from public.crm_messages
group by status, send_state, send_via,
  (sent_at is not null), (dispatched_at is not null)
order by row_count desc;
```
This example is a review aid, not permission to query or execute SQL now.

## Gate B — disposable performance rehearsal
- Use an isolated disposable clone populated with synthetic rows and scale representative of expected usage.
- Record elapsed time, lock impact, transaction size, index-build time and rollback behavior.
- Do not rehearse against production or customer records.
- Consider whether index creation and constraint validation need staged execution; any redesign must be separately reviewed.

## Gate C — idempotency and concurrency
- Confirm scan_attempt_key generation is server-side, stable across retry of the same save operation, scoped to owner, and not reused for a different scan.
- Version fingerprint inputs and canonicalization; weak identity must remain NULL/manual review, never fuzzy auto-merge.
- Synthetic concurrency tests must race duplicate attempt keys, duplicate fingerprint keys, and duplicate reservation links. Verify deterministic duplicate acknowledgements and no orphan/partial source records.

## Gate D — evidence objects and authorization
- Server validates authenticated owner, exact owner path segment, allowed bucket, object path, MIME/signature, byte limit and evidence/message relationship.
- Private bucket, owner policies, signed URL scope and expiry must be verified.
- Test upload failure compensation, orphan cleanup and unauthorized cross-owner retrieval using synthetic objects only.
- Metadata/hash alone is not proof of object authorization or integrity.

## Gate E — route and DB invariants
Synthetic tests must cover:
- owner isolation and composite-FK boundaries for clients and reservations;
- canonical lane/fn/direction/channel/source/state;
- initial scanner state and one-to-one source/reservation linking;
- malformed JSON shapes, empty/invalid values and payload spoofing;
- uniqueness races and rollback on failure.

## Independent webhook blocker
The separate anonymous INSERT policy/grant remediation is not part of this scanner migration. Keep it separately reviewed and approved. Do not assume removing one named policy eliminates all anonymous write paths; enumerate policies and effective grants read-only, including permissive policies and trigger/function behavior.

## Decision
Execution gate remains CLOSED. Refinements and synthetic tests are required; then fresh read-only preflight, a separate final SQL review, and separate explicit authorization for the exact migration/project. No SQL, DDL/DML, permissions, deployment, merge, provider traffic, customer data or real communication has been changed or used by this checkpoint.
