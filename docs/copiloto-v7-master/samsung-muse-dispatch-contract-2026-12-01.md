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

Only `sent` and `failed` are accepted. There is deliberately no `delivered` outcome. `sent` means the phone/Muse layer reported that it accepted the SMS send operation; it does not prove carrier delivery, handset delivery, or that the passenger read it.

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
- `failed`: SEND FAILED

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
