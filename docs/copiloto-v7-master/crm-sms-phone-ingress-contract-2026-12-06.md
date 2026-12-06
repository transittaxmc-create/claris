# Samsung/Muse inbound SMS → CRM inbox contract

Date: 2026-12-06  
Route: `POST /api/crm/send/dispatch`, signed body action `inbound`  
Transport: Samsung S26 Ultra → Muse/Amani → signed HTTPS request  
Database: dedicated CRM Supabase project only (`mimgwleghecseoymgdug`)

## Root cause

The current main branch had a signed Samsung/Muse outbox claim/result route but did not include the inbound action documented in the earlier phone-dispatch contract. The inbound action existed only in the unmerged Draft PR #95 branch. This change restores it on the canonical route instead of creating a second competing endpoint.

## Authentication

The phone signs the exact UTF-8 request body with HMAC-SHA256:

`HMAC(secret, timestamp + "." + requestId + "." + rawBody)`

Headers:
- `x-crm-dispatch-timestamp`: Unix seconds
- `x-crm-dispatch-request-id`: UUID
- `x-crm-dispatch-signature`: `sha256=<hex>`

The server verifies the exact raw body with the existing phone-dispatch verifier. The timestamp window is ±300 seconds. Request ID reuse with a different body is rejected by the dispatch idempotency ledger. No secret or signature is logged.

## JSON body

```json
{
  "action": "inbound",
  "deviceId": "samsung-s26-ultra",
  "externalMessageId": "stable-Android-SMS-provider-ID",
  "fromPhone": "+16315550100",
  "toPhone": "+19342081400",
  "fromName": "Optional sender label",
  "text": "Original inbound SMS text",
  "receivedAt": "2026-12-06T13:00:00.000Z"
}
```

The payload is strict. The phone cannot set `userId`, `ownerId`, `clientId`, `direction`, `lane`, `channel`, `status`, consent state, or delivery state. MMS media is explicitly rejected with 422 until a separate private-media path is approved.

## Required server configuration

- `CRM_PHONE_DISPATCH_SECRET` — existing shared HMAC secret (minimum 32 characters).
- `CRM_PHONE_DISPATCH_OWNER_ID` — owner UUID; falls back to `CRM_OWNER_USER_ID`.
- `CRM_PHONE_DISPATCH_DEVICE_ID` — expected phone device ID; defaults to `samsung-s26-ultra`.
- `CRM_PHONE_DISPATCH_PHONE_NUMBER` — exact business SIM number to which the inbound SMS was addressed. This value was not present in the current Vercel environment-variable name inventory and must be provisioned through the approved secure path before inbound is enabled.
- A valid CRM-only service-role key accepted by the pinned CRM Supabase project. Variable presence alone is not proof that the key is valid.

## Server behavior

- Owner comes from server-side environment only; the phone cannot choose the owner.
- The database client uses `crmSupabaseAdminReady()`, pinned to the CRM Supabase host.
- The inbound destination must exactly match the configured business SIM; the device ID must match the configured phone.
- Sender phone is normalized and linked only if exactly one owner-scoped CRM client matches.
- The event is persisted in `crm_message_provider_events` with a stable provider event key; the message row uses `ext_source=muse_phone` and the stable Android ID in `ext_id`. Existing owner-scoped unique indexes make retries duplicate-safe.
- The message is stored as `direction=inbound`, `channel=SMS`, `lane=sms_transport`, `fn=transport`, `status=pending`.
- STOP/STOPALL/UNSUBSCRIBE/CANCEL/END/QUIT records SMS opt-out. START/UNSTOP/YES records opt-in. HELP/INFO prepares a draft reply for owner review. No automatic response is sent.
- Push notification is best-effort; the CRM's 15-second inbox poll remains the durable display fallback.

## Outbound RPC mismatch — release blocker

The external watcher calls `crm_claim_outbox_messages` with seven parameters: owner, device, limit, request ID, request hash, test mode and allowlist. The live CRM database currently exposes only the four-parameter function `crm_claim_outbox_messages(uuid,text,integer,uuid)`. This exact signature mismatch prevents the current watcher from using its canonical claim request.

The seven-parameter hardened replacement is prepared in Draft PR #103 and migration `20261202060000_crm_phone_dispatch_canonical_hardening.sql`. It adds server-side outbound-only, test/live separation, allowlist, consent and protected-recipient gates. It has not been applied to the live CRM database. Do not weaken the watcher to use the four-parameter function: that would remove the intended server-side allowlist/test and direction protections.

**Production migration gate:** manual restorable backup, exact migration review, and Miguel's explicit migration window approval are required before applying this migration. No migration is applied by this PR.

## Response meanings

- `200 received=true`: inbound SMS and provider event are stored.
- `200 duplicate=true`: the same Android message ID was already stored; no second message is created.
- `401 invalid_dispatch_signature`: HMAC/timestamp/request ID did not verify.
- `403 dispatch_device_not_allowed` / `phone_inbound_recipient_mismatch`: device or destination number does not match.
- `503 phone_inbound_number_not_configured`: the exact business SIM number is not configured.
- `503 crm_api_key_rejected`: no accepted service-role key is available for the pinned CRM project.
- `503 phone_inbound_message_persist_failed`: durable write failed; Muse must retry the same stable external message ID with a new signed request ID.

## External completion gates

1. Amani/Muse connects the Samsung inbound SMS listener to the `action=inbound` contract and confirms the phone's stable Android message ID and retry behavior.
2. Amani verifies the watcher process is actually running, its RPC mode, owner/device binding, test-mode flag and QA allowlist (never reveal secret values).
3. Amani runs a signed, no-send dispatch ping to establish whether the CRM service key is accepted; do not claim an outbox send test from a ping.
4. Miguel approves the manual backup and exact migration window before PR #103's migration is applied.
5. After the migration and approved configuration, run one synthetic inbound and one owner-QA outbound E2E; confirm the stored CRM row, inbox appearance, phone result callback and honest send state. No customer or Mr. Shah messages may be used.
