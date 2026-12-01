# CRM phone dispatcher contract — Samsung S26 Ultra / Muse-Amani

**Status:** source contract implemented on PR #92; external phone watcher, secret provisioning and end-to-end dispatch remain NOT VERIFIED. This is the approved no-Twilio route. No production secrets or settings were changed.

## Authorization boundary

Miguel approved implementation of the Samsung S26 Ultra → Muse/Amani bridge. Approval of an individual CRM message moves that message to the cloud outbox; it is the owner's authorization for the phone dispatcher to send that approved text. The phone bridge may send only rows it successfully claims from this outbox. Do not send arbitrary drafts, inbound bodies, WhatsApp rows, or messages that are not in `send_state=queued`.

## Server configuration

The server route expects `CRM_PHONE_DISPATCH_SECRET` (minimum 32 characters) and the dedicated CRM-only `CRM_SUPABASE_SERVICE_ROLE_KEY` plus `NEXT_PUBLIC_CRM_SUPABASE_URL`. The existing CRM admin helper hard-pins the Supabase hostname to `mimgwleghecseoymgdug.supabase.co`. These values are NOT configured or changed by this code change. Never put secrets in GitHub, this document, chat, logs, or client code.

## Signed request format

Endpoint: `POST /api/crm/send/dispatch`.

Headers:
- `x-crm-dispatch-timestamp`: Unix epoch seconds.
- `x-crm-dispatch-request-id`: fresh UUID for each logical HTTP request; reuse the same UUID only when retrying the exact same request.
- `x-crm-dispatch-signature`: `sha256=<lowercase hex HMAC>`.

Signature input is UTF-8 `<timestamp>.<request-id>.<raw-request-body>`, signed with HMAC-SHA256 using `CRM_PHONE_DISPATCH_SECRET`. The server rejects timestamps outside ±5 minutes, invalid signatures and reused request IDs with different bodies. The `crm_dispatch_requests` table stores the request hash and response so a retried identical request receives the original response instead of claiming a second message.

## Claim

Body: `{"action":"claim"}`.

The server claims at most one oldest eligible SMS row with `send_state=queued`, a non-empty `to_phone`, and non-empty `approved_reply`. It conditionally changes the row to `sending`, assigns a random `dispatch_attempt_id`, increments `dispatch_attempts`, and grants a two-minute `dispatch_lease_expires_at`. If a worker disappears, a later claim may reclaim an expired lease with a new attempt ID. A stale worker cannot record a result for a superseded attempt.

A successful claim returns `message.id`, `message.ownerId`, `message.to`, `message.text`, `message.attemptId`, and `message.leaseExpiresAt`. The phone dispatcher must send exactly this approved text to exactly this destination. It should not transform the message body.

## Result callback

Body for phone-send success:
`{"action":"result","messageId":"<id>","attemptId":"<attempt-id>","outcome":"sent"}`

Body for phone-send failure:
`{"action":"result","messageId":"<id>","attemptId":"<attempt-id>","outcome":"failed","error":"<short reason>"}`

The server updates only a row matching both the message ID and current attempt ID while it is in `sending`. Duplicate callbacks are idempotent; stale attempt callbacks are rejected. A phone-send success records `send_state=sent`, `status=sent`, `send_via=phone`, `sent_at` and `dispatched_at`. This means only that the phone bridge reported its send action successful. **It does not prove carrier delivery or that the recipient received/read the SMS.** Never label it DELIVERED.

## Schema and operational gates

Two proposed migrations are required in the dedicated CRM database:
- `20261201100000_crm_phone_dispatch_lease.sql` — lease, attempt ID and retry count.
- `20261201110000_crm_phone_dispatch_request_idempotency.sql` — signed-request replay ledger.
- `20261201090000_crm_message_outbox_recipient.sql` — separate outbound `to_phone`; inbound `from_phone` remains the customer sender and is never overwritten.

None has been applied to production. Applying any migration requires Miguel's explicit confirmation of a recent restorable backup and separate approval of the exact migration window.

## Remaining implementation / verification

- Amani/Muse's continuous watcher must poll the signed claim endpoint, send only the returned payload from the S26 Ultra, and post the result callback using a fresh request UUID and the same HMAC contract.
- The external watcher must securely hold the shared secret and must not log it.
- No phone runtime contract, secret, or external device configuration has been installed by this code change. No live SMS was sent.
- Preview and phone E2E remain unverified until Vercel Preview is available and the approved device bridge is configured. PR #92 remains Draft/unmerged; no Production deployment.


## Latest automated verification — 2026-12-01

- PR HEAD `0f5fe12cf4f5c01afc28b8dbe07fc6a05f080c48`.
- CRM synthetic workflow `46550542120`: all six jobs SUCCESS, including the HMAC helper unit tests, Next.js production build/type-check, and disposable PostgreSQL application of the recipient, lease and replay-ledger migrations twice.
- Square payment/OAuth security workflow `46550542827`: SUCCESS.
- This proves the repository code and schema proposals in isolated test infrastructure. It does not configure the server secret, install the Muse/Amani watcher, send a live SMS, or prove physical-device behavior.


### Final exact-head rerun — 2026-12-01

The documentation-triggered rerun completed on exact PR HEAD `a5abff2c38cc6145236977ec0f1f48523d466af3`: CRM workflow `46550735573` passed all six jobs; Square security workflow `46550735587` passed. This includes the HMAC helper tests and disposable PostgreSQL migration/RLS/replay-ledger checks. Vercel Preview remains separately blocked by HTTP 402.
