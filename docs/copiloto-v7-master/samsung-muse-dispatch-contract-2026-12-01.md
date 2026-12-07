# Samsung S26 Ultra → Muse/Amani dispatch contract

**Date:** 2026-12-01  
**Workstream:** Copiloto V7 CRM — D-2 approved phone dispatch  
**Branch:** `v0/port-pr94-isolated` / PR #95 (Draft)  
**Tracking:** GitHub Issue #87

## Scope and safety boundary

Miguel approved implementation of the Samsung S26 Ultra → Muse/Amani automatic SMS dispatch route without Twilio. Copiloto provides the authenticated cloud queue API. Amani/Muse provides the continuous phone watcher and the actual Android/Muse send operation.

The API is **disabled by default**. No secrets have been created or changed, no live database migration has been applied, no watcher has been connected, and no real SMS was sent. Do not enable the route until the backup/migration, secret provisioning, owner/device binding, security review and synthetic phone test gates are complete.

## Endpoint

`POST /api/crm/send/dispatch`

Runtime: Node.js. The route requires all of:
- `CRM_PHONE_DISPATCH_ENABLED=true`
- `CRM_PHONE_DISPATCH_SECRET` (minimum 32 characters)
- `CRM_PHONE_DISPATCH_OWNER_ID` (the CRM owner's Supabase Auth UUID)
- `CRM_SUPABASE_SERVICE_ROLE_KEY` (the Copiloto V7 CRM project key only)
- `NEXT_PUBLIC_CRM_SUPABASE_URL` or `CRM_SUPABASE_URL` (the Copiloto V7 CRM URL)
- `CRM_PHONE_DISPATCH_DEVICE_ID` (optional; defaults to `samsung-s26-ultra`)

No generic `SUPABASE_SERVICE_ROLE_KEY`, old Finance project key, or client-side key may be used for this route.

## Request authentication

Every request signs the exact raw JSON body. Do not parse and reserialize before signing.

Headers:
- `Content-Type: application/json`
- `X-CRM-Dispatch-Timestamp: <Unix seconds>`
- `X-CRM-Dispatch-Signature: <lowercase hex HMAC>`

Signature:

```text
hex(HMAC-SHA256(CRM_PHONE_DISPATCH_SECRET, timestamp + "." + exact_raw_body))
```

The server uses timing-safe comparison and rejects timestamps outside a five-minute clock window. Keep the secret only in Secure Vault/server environment and the phone's protected configuration. Never place it in chat, GitHub, logs, screenshots or source code.

## Claim pending messages

Request:

```json
{
  "action": "claim",
  "deviceId": "samsung-s26-ultra",
  "requestId": "fresh UUID generated once per logical claim batch",
  "limit": 5
}
```

The server accepts only the configured device ID. PostgreSQL atomically claims up to 20 owner-scoped rows using `FOR UPDATE SKIP LOCKED`, and only when:
- `status = approved`
- `channel = SMS`
- `send_state = queued`
- `to_phone` is present
- `approved_reply` is present

The database changes each row to `send_state = sending`, sets `send_via = muse_phone`, generates a per-message `dispatch_claim_token`, records `dispatch_device_id` and `dispatch_claimed_at`, and increments `dispatch_attempts`.

Successful response shape:

```json
{
  "ok": true,
  "deviceId": "samsung-s26-ultra",
  "messages": [
    {
      "messageId": "CRM message UUID",
      "idempotencyKey": "same CRM message UUID",
      "toPhone": "normalized recipient phone",
      "text": "exact owner-approved message text",
      "claimToken": "one-time claim UUID",
      "claimedAt": "ISO timestamp",
      "attempt": 1,
      "createdAt": "ISO timestamp"
    }
  ],
  "pollAfterSeconds": 5,
  "deliveryMeaning": "A sent result means Muse/Android accepted the send operation; carrier delivery is not confirmed."
}
```

An empty `messages` array means there is currently no eligible SMS. Do not claim WhatsApp, email, tax-lane messages or unapproved drafts. Reuse the exact same `requestId` when retrying the same network request; generate a new UUID only for a genuinely new poll/claim batch. The endpoint rejects a missing or malformed request ID.

## Report the phone result

After Muse/Android reports the local send result, send a second signed request.

Success:

```json
{
  "action": "result",
  "deviceId": "samsung-s26-ultra",
  "messageId": "same CRM message UUID",
  "claimToken": "same claim UUID",
  "outcome": "sent",
  "providerMessageId": "optional Muse/Android message ID"
}
```

Failure:

```json
{
  "action": "result",
  "deviceId": "samsung-s26-ultra",
  "messageId": "same CRM message UUID",
  "claimToken": "same claim UUID",
  "outcome": "failed",
  "error": "short diagnostic without secrets or message body"
}
```

`sent`, `failed` and `indeterminate` are accepted. There is deliberately no `delivered` result outcome; delivery is a separate signed `delivery` callback. `sent` means the phone/Muse layer reported that Android accepted the SMS send operation; it does not prove carrier delivery, handset delivery, or that the passenger read it. `indeterminate` means the phone cannot prove whether the OS accepted the send. It is held for reconciliation and is never automatically retried.

The database checks the owner, message ID, claim token and device ID. Repeating the same result callback is idempotent. A stale claim token or conflicting callback is rejected.

## Mandatory no-duplicate behavior on the phone

1. Use the CRM message ID as the durable local idempotency key.
2. Before sending, check the phone's durable local dispatch ledger for that message ID.
3. Persist the phone send result locally before calling the result callback.
4. If the callback request fails, retry **the same result callback with the same claim token**. Do not send the SMS again.
5. Never infer delivery from Android's local send acceptance.
6. Never auto-send a message that is not returned by the claim API.

The server intentionally does **not** automatically reclaim stale `sending` rows. This avoids duplicate SMS if the phone sent a message but the callback was lost. If a row remains `sending`, Amani must check the phone's local dispatch ledger and message history before asking Miguel to authorize a manual recovery/requeue. Do not blindly resend.

## UI status

- `queued`: IN OUTBOX — NOT SENT YET
- `sending`: SENDING FROM YOUR PHONE…
- `sent`: SENT FROM YOUR PHONE — DELIVERY NOT CONFIRMED
- `failed`: SEND FAILED — REVIEW REQUIRED
- `indeterminate`: SEND OUTCOME UNKNOWN — DO NOT RETRY UNTIL DEVICE RECONCILES

The CRM refreshes messages every 15 seconds while visible, every 60 seconds while hidden, and immediately on focus/visibility return. This is polling; no Supabase Realtime subscription is claimed.

## Database proposal

Migration proposal: `supabase/migrations/20261201171000_crm_message_phone_dispatch_claims.sql`

It adds claim/result metadata and two service-role-only RPCs:
- `crm_claim_outbox_messages`
- `crm_record_outbox_dispatch_result`

The migration is additive and idempotent. It has only been added to the Draft branch and disposable CI; it has **not** been applied to the live CRM. Apply only after Miguel confirms a recent restorable backup and separately approves the exact migration window.

## External handoff

**Amani/Muse must implement:** continuous polling, HMAC signing, local durable idempotency ledger keyed by CRM message ID, Android/Muse send, local result persistence, callback retry, and alerting on stuck `sending` rows.

**Copiloto implements:** signed API, owner/device binding, atomic database claim, one-time token, idempotent result callback, status persistence, and UI polling.

No real customer message is authorized by this technical contract alone. Existing owner approval in the CRM is required for each message; Mr. Shah receives no message without Miguel's specific approval.


## Provider exclusion correction — 2026-12-01

The only approved SMS transport is the Samsung S26 Ultra → Muse/Amani phone bridge. Any earlier provider-gateway implementation is excluded. The generic provider-send route rejects SMS and directs it to the phone-dispatch lane; the provider-status route does not query an SMS gateway. The phone result `sent` remains local-send acceptance only, not carrier delivery. Incoming SMS through the phone is a separate signed-ingress work item and is not yet verified end to end.


## SMS inbound, carrier receipts and retry contract — 2026-12-01

### Backend implemented

- Security boundary: no anonymous `INSERT` policy or grant is added to `crm_messages`. Phone ingress, provider-event records and claim snapshots use signed server-side routes/service-role access; the provider-event and claim-request tables revoke anon/authenticated privileges.

- `POST /api/crm/send/dispatch` accepts three signed actions from the configured Samsung/Muse device: `claim`, `result`, and `inbound`; the carrier-delivery callback is `delivery`.
- `inbound` accepts a unique external message ID, normalized sender, configured business destination, body and timestamp. It authenticates the exact raw request body with the device HMAC, deduplicates through `crm_message_provider_events`, stores the inbound SMS in `crm_messages`, links a client only when exactly one normalized phone match exists, and applies SMS STOP/START preferences. MMS media is explicitly rejected (422) and is not represented as processed.
- `claim` atomically returns only approved/queued SMS that pass the explicit-consent guard, the protected-recipient rule and the configured test/live send gate. Claim request IDs persist an immutable JSON snapshot of the returned batch, including original claim tokens; the API compares each snapshot with current row state and filters stale tokens before returning it, so replay after a retry cannot deliver an old claim to the phone.
- `result` accepts `sent`, `failed` or `indeterminate`. A `sent` result must include the phone-side provider message ID; `failed` and `indeterminate` require a bounded reason. `indeterminate` is a no-retry/manual-reconciliation state. A later signed `SMS_SENT` result or `delivery` receipt may resolve it to `sent`; a delivery receipt itself proves the message was accepted by the phone/carrier. No indeterminate state is automatically requeued.
- `delivery` accepts a signed Android carrier-delivery receipt tied to the same message, device and provider message ID. Only an explicit `SMS_DELIVERED`/carrier receipt can set `provider_status=delivered` and `delivered_at`. A carrier failure remains distinct from local send acceptance.
- Local send failures can be explicitly requeued through the normal approved outbox. A carrier-reported failure can be retried only through the AAL2-protected `POST /api/crm/messages/retry` action. It clears the old provider ID and claim token, preserves the approved text and recipient, and queues a new dispatch attempt. No automatic resend is made after ambiguous delivery.
- Inbound WhatsApp and outbound WhatsApp delivery remain on ZapClaw coexistence. Outbound send rows persist the ZapClaw external identity and a fresh per-attempt Idempotency-Key, so webhook echoes/status receipts reconcile to the original row and explicit retries cannot reuse a cached failed key.

### Device-side obligations — not yet verified

Muse/Amani must still implement and verify the Android-side receiver/watcher on Miguel's Samsung S26 Ultra:

1. Poll `claim` with a new UUID requestId per polling cycle; persist the complete returned batch and each message's claim token locally before sending.
2. Use the message ID as the durable local idempotency key. Never send the same claimed message twice after app restart or a retried HTTP request; report the stored result instead.
3. Send through Android SMS APIs and return `result: sent` only after the OS send-result callback succeeds, with a stable providerMessageId. Return `failed` only when the OS definitively reports that the send was not accepted. If the app crashes, times out, or cannot determine the OS outcome, return `indeterminate` with a reason and never resend until the local ledger or a later signed callback resolves it.
4. Register the Android delivery PendingIntent and call `delivery` only after the OS/carrier delivery broadcast reports success or failure. A signed delivery callback may resolve a previously indeterminate send to SENT plus DELIVERED/FAILED. If the carrier does not provide a delivery report, leave the state at SENT / DELIVERY NOT CONFIRMED.
5. Forward received SMS through `inbound`, including STOP/START messages. Do not forward MMS until private media upload and storage are implemented.

All outbound routes hard-block the protected contact until specific approval is separately granted. `CRM_MESSAGE_TEST_MODE=true` requires `CRM_MESSAGE_TEST_PHONE_ALLOWLIST` to contain only Miguel's test numbers; otherwise `CRM_LIVE_MESSAGE_SEND_ENABLED=true` is required in addition to the existing channel feature flags. Both gates are currently unconfigured; no send is enabled. No actual device test has been performed in this code review. The phone-side watcher, Android permissions, background execution, SIM selection, carrier delivery-report support, and real inbound/outbound tests with Miguel's own numbers remain the external test gate. Do not contact Mr. Shah or any other customer during these tests.
