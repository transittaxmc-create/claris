# Samsung/Muse inbound SMS → CRM inbox contract

Date: 2026-12-06  
Route: `POST /api/crm/incoming/sms`  
Transport: Samsung S26 Ultra → Muse/Amani → signed HTTPS request  
Database: dedicated CRM Supabase project only (`mimgwleghecseoymgdug`)

## Purpose

The CRM inbox already polls `/api/crm/state` every 15 seconds while the app is visible. This route is the missing server-side intake adapter for SMS received by the paired Samsung phone. It writes an owner-bound inbound row to `crm_messages`; the next inbox poll displays it. It does not send a reply.

## Authentication

The phone signs the exact UTF-8 request body with HMAC-SHA256:

`HMAC(secret, timestamp + "." + requestId + "." + rawBody)`

Headers:
- `x-crm-dispatch-timestamp`: Unix seconds
- `x-crm-dispatch-request-id`: UUID
- `x-crm-dispatch-signature`: `sha256=<hex>`

The server verifies the existing `CRM_PHONE_DISPATCH_SECRET` with the shared phone-dispatch verifier. The timestamp window is ±300 seconds. The request ID must be a UUID. No secret or signature is logged.

## JSON body

```json
{
  "messageId": "stable-Android-SMS-provider-ID",
  "from": "+16315550100",
  "fromName": "Optional sender label",
  "body": "Original inbound SMS text",
  "receivedAt": "2026-12-06T13:00:00.000Z",
  "deviceId": "samsung-s26-ultra"
}
```

Only these fields are accepted. The phone cannot set `userId`, `ownerId`, `clientId`, `direction`, `lane`, `channel`, or `status`.

## Server behavior

- Owner comes from server-side `CRM_OWNER_USER_ID`; never from the payload.
- Admin client uses `crmSupabaseAdminReady()`, pinned to the CRM Supabase host and validated against that host.
- Sender phone is normalized and linked only if exactly one owner-scoped client matches.
- The inserted row is `direction=inbound`, `channel=SMS`, `lane=sms_transport`, `fn=transport`, `status=pending`.
- Provider identity is `ext_source=muse_phone`, `ext_id=messageId`; the existing owner-scoped unique index prevents duplicate inserts under concurrent webhook retries.
- Push notification is best-effort. A successful database insert is durable even if push is unavailable; the CRM's 15-second inbox poll remains the fallback.
- No automatic reply, customer message, production migration, or Twilio dependency is introduced.

## Response meanings

- `200 received=true`: the inbound message is stored in CRM.
- `200 duplicate=true`: the same Android message ID was already stored; no second row was created.
- `401 invalid_phone_sms_signature`: HMAC/timestamp/request ID did not verify.
- `403 phone_sms_device_mismatch`: configured device ID did not match.
- `503 phone_sms_ingress_not_configured`: owner or HMAC secret is absent.
- `503 crm_admin_unavailable`: no accepted CRM service key is available for the pinned CRM project.
- `502 crm_message_insert_failed`: durable write failed; the phone bridge should retain and retry the same message ID.

## External gate

Amani/Muse must connect the Samsung's inbound SMS event listener to this endpoint, sign the raw JSON with the existing shared secret, and retry the same stable `messageId` after transient failures. The watcher must never invent a success response. End-to-end acceptance requires one synthetic SMS sent from a Miguel-owned QA handset, a stored CRM row, and its appearance in the open inbox. No customer or Mr. Shah messages may be used for testing.
