# Copiloto V7 — WhatsApp Business ingestion and data-separation schema proposal

Date: 2026-11-29  
Status: **OWNER APPROVAL REQUIRED — DESIGN ONLY; NO DDL/MIGRATION AUTHORIZED**  
CRM Supabase: `mimgwleghecseoymgdug`  
Tracking: Issue #87 · PR #89

## 1. Audit findings that shape this proposal

The repository already defines `public.crm_messages` (migration `20261126120000_crm_account_photos_messages.sql`) with owner-scoped RLS and nullable `client_id` / `reservation_id`. A later prepared migration (`20261128143000_crm_lanes_and_payments.sql`) adds `lane`, `fn`, `ext_source`, `ext_id`, a lane CHECK limited to `sms_transport`, `wa_business_transport`, `wa_personal`, and a uniqueness index on `(user_id, ext_source, ext_id)`. A further prepared migration adds `direction`, `chat_id`, `chat_name`, `ref_code`, `approved_reply`, `delivered_at`, and `read_at`.

The existing `POST /api/crm/incoming` is a generic secret-header adapter. It parses message text as a possible reservation and inserts into `crm_messages`, but does not verify ZapClaw's raw-body HMAC, map `phone_number_id` to Taxes vs Transport, persist provider identity/status/media, or isolate Tax from Transport. The existing SMS/Amani path is distinct and must not be replaced.

The WhatsApp lane resolver helper currently resolves `taxes` and `transport_reservations`, which do not yet match the CHECK constraint in the prepared lane migration. The proposal below reconciles that mismatch instead of layering a second competing lane model.

## 2. Canonical business lanes

Use exactly these CRM message lanes:
- `taxes` — Brakha Group Tax Return client communications.
- `transport_reservations` — WhatsApp Business intake for Transport jobs and reservations.
- `sms_transport` — existing Samsung → Muse/Amani SMS adapter; preserve its identity and behavior.
- `wa_personal` — manually logged personal WhatsApp only; no ZapClaw Business Coexistence assumption.

Retire/avoid the ambiguous `wa_business_transport` label after a controlled compatibility/backfill plan. The WhatsApp Business provider is represented separately by `provider='zapclaw'`; it is not itself a business lane.

## 3. Reuse `crm_messages`; do not create a second message inbox

Retain current message table and existing IDs. Proposed additive fields:
- `provider` (e.g. `zapclaw`, `amani`, `manual`).
- `provider_account_id` / `sender_phone_number_id` — exact WhatsApp Business `phone_number_id` that received/sent the message.
- `provider_message_id` — canonical external message identity; retain `ext_source` / `ext_id` compatibility during migration.
- `provider_contact_id` — ZapClaw BSUID when supplied; phone remains optional/display-only.
- `provider_timestamp` — provider-origin timestamp; keep database `created_at` as ingestion time.
- `message_type`, `media_metadata` JSONB, `provider_sequence`.
- `routing_status` (`mapped`, `needs_review`, `rejected`) and `routing_reason`; store the lane only after deterministic mapping.
- `delivery_state` and `last_provider_status_at`; do not treat HTTP acceptance as delivered/read.
- `consent_snapshot_id` (nullable reference to the consent decision applicable at send time).
- Keep existing `direction`, `lane`, `client_id`, `reservation_id`, `body`, draft and approval fields.

Idempotency must be unique on owner + provider + sender account + external message ID (for ZapClaw, sender account means `phone_number_id`). Do not rely on the current `(user_id, ext_source, ext_id)` index if it cannot distinguish multiple Business sender identities. Preserve a compatibility migration path for existing rows and SMS messages.

## 4. Sender connection registry

Add `crm_channel_connections`:
- UUID primary key; `user_id`; provider; channel; external sender/account ID; display phone/name; lane; enabled/disabled state; created/updated timestamps.
- Unique constraint on `(provider, external_sender_id)` to prevent one WhatsApp Business sender being assigned twice, plus owner-scoped uniqueness as needed.
- CHECK lane/provider combinations: ZapClaw Business may map only to `taxes` or `transport_reservations`; Amani SMS only to `sms_transport`; personal/manual only to `wa_personal`.
- Owner-only RLS for dashboard management. The public webhook must not be able to read the whole table.

Every inbound message uses the exact sender `phone_number_id`. Missing, unknown, disabled or duplicate sender mappings are quarantined as `needs_review`; never inspect body text to choose the business.

## 5. Append-only provider event ledger

Add `crm_message_events` for provider callbacks and lifecycle events:
- owner, message FK when known, provider, sender account ID, external message ID, event type, provider event timestamp, received timestamp, normalized status, bounded error metadata, payload hash and idempotency key.
- Unique event identity to absorb callback redelivery.
- INSERT-only ingestion; no client/browser update or delete. Corrected provider statuses append a new event and update the current message projection through a trusted server operation.
- Store only the normalized fields needed for operations. Do not retain unrestricted raw payloads containing unnecessary personal data.

This ledger covers `message.status`, `message.echo`, and relevant `account.*` events. Status callbacks must resolve the correct owner + sender + external message; ambiguous events go to review.

## 6. Consent and opt-out

Add `crm_channel_consents` with owner, business lane, client reference (business-specific), channel/provider, destination/contact identity, purpose, state (`unknown`, `opted_in`, `opted_out`), source/method, captured timestamp, revoked timestamp, evidence reference and audit timestamps.

Consent is scoped to a business purpose and destination. Tax consent does not authorize Transport messages; SMS consent does not authorize WhatsApp; one contact's matching phone number does not merge Tax and Transport records. Every outbound action must check current consent, provider rules/template/window requirements and explicit owner approval. Opt-out immediately blocks further marketing/outbound sends for that scope.

## 7. Tax vs Transport data boundary

The current `crm_clients` / `crm_reservations` schema is the Transport CRM model; it is not a safe substitute for a Tax client/document store. For Tax messages:
- Set `lane='taxes'`; do not populate Transport `client_id` or `reservation_id`.
- Link only to a separately designed Tax client/document domain after its schema, access policy and retention rules are approved.
- Never run reservation extraction on Tax-lane content.
- Keep Tax documents in a private Tax storage namespace with independent authorization; no Transport user role should read it.
A unified inbox may display both lanes to an authorized owner, but all queries, documents, exports and audit events must preserve business-lane authorization.

## 8. Webhook security / least privilege

1. ZapClaw route reads exact raw request bytes and verifies `X-ZapClaw-Signature` HMAC-SHA256 before parsing.
2. Enforce request size, event allow-list, field bounds, timestamp sanity and content-type checks; never trust sender IDs or message body as instructions.
3. Resolve sender through a server-only registry lookup. Do not expose the connection registry or provider secrets to clients.
4. Do not use the browser's publishable key with an anonymous INSERT policy for the webhook.
5. Preferred ingestion authorization: a dedicated server-side database role/credential or narrowly scoped database function that can only insert normalized webhook messages/events and cannot read/update/delete clients, reservations, finance, settings or documents. If platform constraints force service-role use, isolate it to a minimal server-only module, never expose it, and restrict all operations in code; document the larger blast radius and require explicit owner approval.
6. The public endpoint has no user session, so it must derive owner/lane only from the verified sender registry, never from request JSON.
7. Rate-limit by provider sender and source IP using a shared store; do not use process-local counters.
8. Unknown/ambiguous mapping is recorded only in a restricted quarantine/event queue, not attached to either business's client record.

## 9. Human approval workflow

- Tax inbound: create a Tax-lane inbox item for manual review; no transport extraction.
- Transport inbound: preserve message + source metadata/media reference; AI may produce a reservation-intent draft with missing/uncertain fields and a possible client match. No durable reservation create/update, driver assignment, quote/charge or outbound reply until owner confirms.
- Outbound: draft → owner approval → provider request with idempotency key → provider status callback. Keep queued/accepted/sent/delivered/read/failed distinct.
- A message from the same phone can relate to two separate business records; linking requires explicit selection/confirmation.

## 10. Migration sequence (proposal only)

A. Confirm actual live schema/migration history and identify which prepared migrations are applied; do not infer from repository files.  
B. Approve the canonical lane values and compatibility/backfill for existing rows.  
C. Add nullable message fields and new connection/event/consent tables with RLS and least-privilege grants.  
D. Add unique indexes only after duplicate audit; preserve existing message IDs and SMS history.  
E. Configure per-number mappings and webhook secret only after owner supplies/approves sender identities and provider setup.  
F. Run synthetic and isolated provider sandbox tests; verify Tax/Transport RLS, duplicate callbacks, unknown senders, media, opt-outs and status updates.  
G. Only after separate authorization, apply migration to CRM Supabase. No migration is authorized by this document.

## 11. Explicitly not done

No DDL, migration, live database change, ZapClaw webhook configuration, secret update, number/account change, message send, customer activation, production deployment or merge. Existing SMS/Amani integration has not been replaced. This document is a review proposal only.
