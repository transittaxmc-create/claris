# SMS outbox / phone-dispatch synchronization audit

**Checkpoint:** 2026-11-30 (CRM 3 continuation)  
**PR under review:** #92 — `feat/copiloto-v7-independent-trip-receipts`  
**Reviewed branch:** `feat/copiloto-v7-independent-trip-receipts`  
**PR description's current documentation head:** `2f2e55f5db1b83967a9d87489d8de7176887ef0b`  
**Last code head with exact-head green workflow evidence:** `ba2077ba6ddac3e95feba04f06285275c4dfd13e`  
**Scope:** source-only audit; no code, schema, secret, phone, Supabase, Vercel, Square, customer data, or production state changed.

## Executive finding

**The current outbox synchronization is not safe against stale client writes.** The normal CRM state-sync endpoint upserts the complete client-supplied `crm_messages` row, including `send_state`, `send_error`, `send_via`, `dispatched_at`, `status`, and `sent_at`. A stale browser/device snapshot can therefore overwrite a newer dispatch result written by Amani or another trusted dispatcher. This is the exact race Miguel asked us to audit first.

There is also an important semantic mismatch: `POST /api/crm/send` currently verifies that a message row exists and validates the submitted destination/text, but **does not write or claim the queue state**. The UI then marks the local row `queued`; cloud persistence of that state occurs through the ordinary state-sync upsert. The dispatch endpoint `POST /api/crm/send/dispatch` is deliberately disabled and returns HTTP 501. Thus the repository currently has no working authenticated server-side dispatch callback or automatic queue-drain worker.

## Evidence by source

### 1. Client mapping includes dispatcher-owned fields
File: `lib/crm/crm-cloud.ts`

- `messageToRow()` serializes local `sendState`, `sendError`, `sendVia`, and `dispatchedAt` into `send_state`, `send_error`, `send_via`, and `dispatched_at`.
- It also serializes client-controlled `status`, `sentAt`, `approvedReply`, and timestamps.
- `rowToMessage()` trusts those returned cloud fields and maps them directly back into the UI model.

### 2. State sync blindly upserts the message snapshot
File: `app/api/crm/state/route.ts`

- The authenticated POST derives `userId` from verified Supabase claims, which is correct.
- For regular messages, it maps the browser's full object through `messageToRow()` and calls `crm_messages.upsert(regularRows, { onConflict: "id" })`.
- That upsert includes the dispatch fields listed above. There is no compare-and-swap, server-side merge, monotonic transition guard, or preservation of a newer server dispatch state.
- The fallback path strips the dispatch fields only after a schema error. It is not a concurrency safeguard when those columns exist.
- The same endpoint accepts owner-scoped message deletes. That is separate from dispatch state and remains an explicit user delete operation.

### 3. Queue API is a validation/read check, not a durable queue transition
File: `app/api/crm/send/route.ts`

- It verifies a CRM session, validates message ID, destination and text, and checks that the message row exists for the signed-in owner.
- On success it returns `{ ok: true, queued: true }`, but performs no UPDATE/INSERT and stores neither the approved text nor a queue transition.
- Therefore the durable queue is presently represented by the normal `crm_messages` state-sync write, not by this endpoint's successful response.

### 4. Client approval/outgoing flows
Files: `components/copiloto/crm-screen.tsx`, `lib/crm/outbox.ts`

- `approveMessage()` saves an approved local object with empty dispatch fields, calls `queueApproval()`, then locally sets `sendState: "queued"` after the API says success (or after the not-yet-synced fallback).
- `queueApproval()` handles `message_not_in_cloud` as `queued_on_sync`; it does not itself perform a post-sync server queue transition.
- `queueOutgoing()` saves a local outbound row, pushes the messages collection, then calls `/api/crm/send`; after the request it does not consume a durable server-side queue acknowledgement beyond the route's existence check.
- Both paths rely on the subsequent normal sync to persist the local send state.

### 5. Dispatch endpoint is intentionally disabled
File: `app/api/crm/send/dispatch/route.ts`

- Every POST returns HTTP 501 `phone_dispatch_not_connected`.
- No request authentication, claim/lease, idempotency key, server-side state transition, or Amani result callback exists in this branch's route.
- This is safer than accepting an arbitrary browser assertion of `sent`, but it means the route D-2 adapter is not yet operational in the CRM.

### 6. External runtime boundary
File: `docs/agent-integration-audit-2026-11-27.md`

- The paired Samsung S26 Ultra and Muse/Amani workflow exist outside this repository.
- The audit states no automatic process currently drains the CRM outbox.
- The actual callable Muse/Amani listener/worker contract is external and was not available to this repository session.
- Miguel's D-2 decision selects Samsung S26 Ultra → Muse/Amani and rejects Twilio; it does not itself expose the external runtime contract or authorize secret/configuration changes.

## Required safe design — next implementation block

1. **Make dispatch fields server-owned.** Normal `/api/crm/state` sync must never overwrite `send_state`, `send_error`, `send_via`, `dispatched_at`, or `sent_at` from a stale client snapshot. Preserve them on existing rows; initialize them only for a new row. Keep ordinary message content editable under the existing owner RLS.
2. **Make approval a durable server transition.** The authenticated owner action must validate the exact message row, owner, destination, approved text and current state, then atomically place it in the outbox. The client must display queued only after the cloud confirms this transition. A message that has not synced must be synced and then retried, not locally declared queued.
3. **Define a dispatcher state machine.** Pending → queued → sending → sent/failed; claim with a lease and idempotency key; reject stale transitions; retain attempt identity and timestamps; never infer carrier delivery. A retry must not create a duplicate SMS.
4. **Provide a narrowly authenticated Amani callback.** It must authenticate the existing Muse/Amani runtime, accept only an existing owner-scoped claimed message, and write the result to the same row. Do not reopen the legacy unauthenticated dispatch path. No Twilio.
5. **Realtime UI.** Subscribe to owner-scoped `crm_messages` changes if the deployed Supabase Realtime publication and RLS support it; otherwise use bounded polling/focus refresh. Local sync must not overwrite newer dispatcher state.
6. **Test races and failures with synthetic records.** Include stale-device upsert after sending, duplicate claim, duplicate callback, expired lease, retry, failed send, owner mismatch, malformed callback, approval before first sync, and queue acknowledgement lost after server commit.

## Gates / not claimed

- D-2 route selection is **APPROVED**: Samsung S26 Ultra → Muse/Amani, no Twilio.
- The actual external Muse/Amani worker contract is **NOT AVAILABLE IN THIS repository session**; no external adapter can be honestly E2E-verified without it.
- No new secret was created or configured. No server environment was changed.
- No CRM production DDL or data was changed.
- No real SMS was sent; no delivery was claimed.
- PR #92 remains Draft/unmerged. No merge or Production deployment.

## ÚLTIMO PASO

The first-priority audit is complete and has identified a concrete stale-sync overwrite race: the browser's whole-row message upsert can overwrite dispatcher-owned state. The current `/api/crm/send` route only checks row existence; `/api/crm/send/dispatch` remains HTTP 501. Next: implement server-owned dispatch-field preservation and a durable owner-approved queue transition with synthetic regression tests, then build the authenticated Amani callback against the actual external runtime contract when Amani supplies it.

## Implementation progress — CRM 3 continuation (2026-12-01)

This section supersedes the earlier "Required safe design" status for the pieces implemented below. The implementation is source-level only and awaits the PR's exact-head CI.

### Implemented on the PR branch

- `app/api/crm/state/route.ts`: ordinary regular-message and scanner-message upserts now omit `approved_at`, `approved_reply`, `sent_at`, `send_state`, `send_error`, `send_via`, and `dispatched_at`. The browser can no longer overwrite those columns through the normal state-sync payload. Message `status` remains client-synced for the existing Ignore workflow; therefore status itself is not yet protected against stale-client regression and remains an explicit follow-up.
- `app/api/crm/send/route.ts`: after verifying the authenticated owner and validating destination/text, the route now performs an owner-scoped conditional UPDATE that writes `status=approved`, `approved_at`, `approved_reply`, and `send_state=queued`. It only transitions rows whose state is null/empty/failed. Repeated calls against an already-queued row return idempotent success; sending/sent rows are rejected; a lost race is re-read before a response is returned.
- `components/copiloto/crm-screen.tsx`: when an approved message is not yet in the cloud, the exact message is first synced, then the queue endpoint is called again. Outgoing messages likewise sync their row before asking the server to queue it. The UI reports queued only after the server acknowledges the queue transition.
- `tests/crm-outbox-durable-queue.test.mjs`: added source-contract regressions for protected dispatch columns, owner-scoped conditional queue updates, duplicate queue behavior, and client acknowledgement ordering.
- `.github/workflows/crm-push-tests.yml`: added the new test and the send endpoint to the PR workflow path filters/test command.

### Commit evidence

- `986ffbf6de010517521c80e1226f7cfcf6abb88e` — protect dispatcher-owned columns during normal state sync.
- `cc3b2ea68ef6446fa490284303a24e84d2cdcd73` — durable owner-approved queue transition.
- `ff5e9d991dbe4363be86003a949fc88d9d7a65e9` — UI waits for cloud queue acknowledgement.
- `244f7a126177c56784b9d79b7309fe83fd286200` — initial source-contract regression tests.
- `fa6d938dee464cbeaca0fef21db4355e682399d8` — include tests and send endpoint in workflow.
- `c55a224715887539861eb3df0f794ae402e1f465` — preserve existing client-editable message status behavior.
- Current branch head when this section was written: `3da4da67359b1099c5b33192125f99034a2b55a9`.

### Verification state and remaining gaps

- New CI run on the latest branch head: **NOT YET RETURNED / NOT VERIFIED**. The workflow file contains the test command, but no successful exact-head run has been observed yet.
- Vercel exact-head Preview remains blocked by HTTP 402 build-rate limit; no browser or live Supabase Auth E2E was performed.
- The `status` field remains client-synced because the current Ignore workflow writes `status=discarded` locally. A separate owner-scoped status-action endpoint or guarded transition is needed to protect it without regressing Ignore.
- No atomic claim/lease, dispatch attempt idempotency key, authenticated Amani callback, automatic worker, realtime subscription, or carrier delivery callback exists yet. `/api/crm/send/dispatch` remains HTTP 501.
- No live SMS, secret, external device configuration, CRM production DDL/data, merge, or deploy occurred.

## ÚLTIMO PASO — CRM 3

The first implementation slice is committed: ordinary sync no longer carries dispatch-owned columns; approval now creates a conditional owner-authenticated cloud queue transition; the UI waits for cloud acknowledgement; and static regression tests are wired into CI. The remaining status-field stale-write gap is explicitly open, and CI has not yet returned for current HEAD `3da4da67359b1099c5b33192125f99034a2b55a9`.

Next: obtain and inspect exact-head CI; fix any failures; then implement guarded status transitions, dispatch claim/lease/idempotency and the authenticated Muse/Amani result callback against the actual external runtime contract. Keep PR #92 Draft/unmerged and do not deploy or apply production migrations.


### CI follow-up after the first implementation attempt

- CRM synthetic workflow run `46548854046` on prior head `f06e55215af70133dbdacbc2e114b8d2c04261d4` failed only in the newly added source-contract test step. The two reported failures were test assertions: the route's explanatory comment mentioned Twilio (the test incorrectly treated that word as an integration), and the UI assertion sliced the branch before the failure handler it intended to inspect.
- Corrected the tests in commits `0b66498eaf3b888501dc0ed2c1cbb9da0d748144`, `3eceb7e449d3b5e24c4c52c1de74a6749eeaebfe`, and `5862e753bb239e79e807995453cd441f17323c1f`.
- Current branch head: `5862e753bb239e79e807995453cd441f17323c1f`.
- A new exact-head workflow run has **NOT YET BEEN OBSERVED**. Do not treat the corrected tests or source implementation as passing until the new run completes.


### Data-integrity correction — preserve inbound sender identity

Review of the recipient-idempotency change found that `from_phone` is the immutable **inbound customer sender** field populated by `/api/crm/incoming`. It must never be overwritten with the outbound destination. Corrected the queue route to store and compare the approved destination in a dedicated `to_phone` column. Added proposed migration `supabase/migrations/20261201090000_crm_message_outbox_recipient.sql`; it is not applied to production and remains behind the backup + migration-window gates. Regression test now explicitly rejects any `from_phone: to` assignment and verifies the new column/migration.

- Route correction commit: `f3054166599c3adb2eebdd1e54ce6b1e4b1ef15d`.
- Migration commit: `0723a3929dd8305508c000ebae98cc32a3b76cbf`.
- Regression test replacement: `488d975d14010c91861c879f0b8bdd0004293aba`.
- Workflow path update: `9bf018dbf847ced6e8a67d27b87d5e76ae92f8b2`.
- Exact-head CI has not yet been returned for the current branch head. Do not call this verified until the new run completes.


## CRM 3 continuation — protected status and signed phone-dispatch contract (2026-12-01)

### Additional implementation

- Normal state sync now strips `status` as well as approval/dispatch lifecycle fields. This closes the stale-device status overwrite path.
- Existing Ignore action now calls `POST /api/crm/messages/status`; that route authenticates the CRM owner and conditionally transitions only `pending → discarded`. It is idempotent for already-discarded rows and cannot discard another owner's row.
- Outbound destination is stored in a separate `to_phone` field. The inbound customer's `from_phone` remains unchanged. A safe one-time repair permits an already-queued legacy row with matching approved text and an empty `to_phone` to save only its missing recipient; it does not change the text or inbound sender.
- `POST /api/crm/send/dispatch` is no longer a 501 stub in the PR source. It now defines a signed HMAC-SHA256 phone bridge contract: timestamp freshness (±5 minutes), request UUID, request-body hash ledger for replay/idempotency, owner-data server access via the CRM-only admin helper, conditional one-message claim, two-minute lease, attempt UUID, expired-lease reclaim, and attempt-bound sent/failed callback. A phone success records SENT FROM YOUR PHONE / DELIVERY NOT CONFIRMED only.
- Proposed schema files: `20261201090000_crm_message_outbox_recipient.sql`, `20261201100000_crm_phone_dispatch_lease.sql`, `20261201110000_crm_phone_dispatch_request_idempotency.sql`. Added disposable PostgreSQL integration script `tests/crm-phone-dispatch-postgres.integration.sql` and a sixth workflow job to apply all three migrations twice and verify sender/recipient separation, lease columns, RLS and grants.
- Contract document: `docs/copiloto-v7-master/phone-dispatch-contract-2026-12-01.md`.

### Verification boundary

- Exact-head CI run `46549572701` (CRM synthetic validation) and `46549572825` (Square security) passed on PR head `4e8d30394ccc4c8fd136c22bf89d0c418190a33a`. The CRM run included all five jobs and the guarded Ignore/status change, recipient separation, and outbox tests.
- Signed dispatch, lease/replay ledger, SQL integration job, latest test corrections and later documentation commits were added after that run. Their exact-head CI is **NOT YET OBSERVED / NOT VERIFIED**. Do not extrapolate the earlier green result to the newer HEAD.
- Vercel Preview remains HTTP 402 build-rate limited. No exact-head browser test or phone E2E is available.
- The watcher process on Muse/Amani/Samsung is still an external runtime not present in this repository. No secret is configured, no device settings changed, and no SMS was sent.
- Production schema remains unchanged. All three migrations are proposals pending Miguel's backup/restoration confirmation and separate exact-window approval. PR #92 remains Draft/unmerged; no Production deployment.

## ÚLTIMO PASO — CRM 3 (latest code slice)

The outbox now has server-owned message status, a guarded Ignore action, separate immutable inbound sender/outbound recipient fields, and a signed HMAC claim/result API with leases and replay protection. The schema changes and a dedicated disposable PostgreSQL job are prepared but not applied to production. The most recent confirmed green CI is still the earlier HEAD `4e8d30394ccc4c8fd136c22bf89d0c418190a33a`; latest signed-dispatch code has not yet been verified by CI.

Next: obtain exact-head CI for the latest branch state and fix any failures; inspect the six-job disposable PostgreSQL run; then build/attach the Muse/Amani watcher using the published contract when that runtime is accessible. No waiting on Miguel/Amani for source work. External gates remain explicitly: secret provisioning and phone runtime connection; restorable-backup confirmation plus migration-window approval; Vercel Preview quota. No merge, migration, or Production deploy.


### Exact-head verification completed — 2026-12-01

- Current verified PR HEAD: `0f5fe12cf4f5c01afc28b8dbe07fc6a05f080c48`.
- CRM synthetic validation run `46550542120`: **6/6 jobs SUCCESS** — synthetic source/endpoint tests (including real HMAC signature tests), Next.js type-check + production build, Trip Detail migration integration, receipt ownership/immutability PostgreSQL integration, payment-correction audit PostgreSQL integration, and phone-dispatch schema/replay-ledger PostgreSQL integration.
- Square payment/OAuth security run `46550542827`: **SUCCESS**.
- The run immediately before this one exposed one stale static assertion after extracting the HMAC verifier into `lib/crm/phone-dispatch-security.ts`; the test was updated to assert against the extracted helper and the new run passed. No code failure remains in the current exact-head automated suite.
- Vercel Preview remains HTTP 402 build-rate limited. No browser/iPhone Preview E2E or physical printer test is claimed.
- PR #92 remains OPEN / DRAFT / UNMERGED, based on `feat/copiloto-v7-reservation-scanner-audit`. No secrets, production schema/data, external device settings, real SMS, merge or deployment changed.


### Final exact-head CI after documentation-triggered rerun — 2026-12-01

- Exact PR HEAD: `a5abff2c38cc6145236977ec0f1f48523d466af3`.
- CRM synthetic workflow `46550735573`: **6/6 jobs SUCCESS** — synthetic endpoint and HMAC tests; Next.js TypeScript scope check + production build; Trip Detail PostgreSQL; receipt ownership/immutability PostgreSQL; payment-correction audit PostgreSQL; phone-dispatch schema/replay/RLS PostgreSQL.
- Square payment/OAuth security workflow `46550735587`: **SUCCESS**.
- Both workflows completed on the exact current PR HEAD. Vercel Preview contexts still fail HTTP 402 due the project build-rate limit; this is a separate external Preview gate, not a CI code failure.
