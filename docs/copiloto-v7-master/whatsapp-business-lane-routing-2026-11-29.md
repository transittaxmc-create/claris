# Copiloto V7 — WhatsApp business-lane routing decision

Date: 2026-11-29
Status: design clarification recorded; implementation pending owner-approved schema and provider setup.
Related: Issue #87, PR #89, CRM Supabase project `mimgwleghecseoymgdug`.

## Owner clarification

WhatsApp is required for more than one business purpose:
1. Tax Preparation / Tax Return clients (Brakha Group).
2. Transport work and reservation intake (new bookings, changes, confirmations, pickup details and dispatch-related conversations).
3. Existing SMS remains a separate transport channel through the paired Samsung → Muse/Amani path.
4. Any personal WhatsApp account/number remains separate from Business numbers and is not assumed to be available through ZapClaw.

Do not collapse Tax and Transport into one undifferentiated inbox. Do not assume the two business purposes use the same WhatsApp sender number. Preserve all currently connected numbers and accounts.

## Routing model

- Preferred routing is explicit sender identity: each WhatsApp Business `phone_number_id` maps to exactly one owner and one CRM business lane (`taxes` or `transport_reservations`). A shared ZapClaw native webhook may receive all connected numbers; `account.phone_number_id` selects the lane.
- If one sender number is intentionally shared by Tax and Transport, do not infer the business from message text or run both business workflows automatically. Place the message in a clearly labelled routing-review queue until the owner or an explicitly configured deterministic rule assigns it.
- Tax-lane messages belong to the Tax client history and tax workflow only. Do not run reservation extraction on tax messages or attach tax documents to Transport records.
- Transport-reservation messages belong to Transport and may invoke reservation-intent detection / AI extraction. Detection creates an inbox suggestion or draft only. It must never create/confirm a reservation, assign a driver, quote/charge, or send a reply without owner approval.
- SMS/Amani remains a separate provider adapter and remains Transport-only unless the owner later explicitly changes that rule.
- Personal WhatsApp stays separate/manual unless a separately approved supported connector is configured. Do not re-register or convert the personal number to Business.

## Unified inbox, separated records

The CRM may show a common communications workspace, but every message must retain:
- channel and provider;
- inbound/outbound direction;
- exact WhatsApp Business sender identity (`phone_number_id`) or SMS sender identity;
- mapped business lane and routing decision source;
- provider message ID, durable contact ID (BSUID when supplied), optional phone/profile display values;
- provider timestamp, delivery/read/failure state and redelivery identity;
- consent/opt-out status for that exact channel and business purpose;
- links to the correct Tax client or Transport client/reservation only after a verified match/owner confirmation.

A contact may exist in both Tax and Transport, but the two business records and their documents must remain independently permissioned and linked. Do not auto-merge records solely because phone numbers match.

## Transport reservation detection

For an inbound Transport WhatsApp:
1. Verify ZapClaw signature against the exact raw body.
2. Deduplicate by owner + provider + Business sender `phone_number_id` + external message ID.
3. Store the message/event and source provenance.
4. Detect whether it appears to be a reservation request/change/question; preserve the original message and media metadata.
5. Present a draft with missing/uncertain fields and a possible client match.
6. Owner reviews, edits and confirms before a durable booking is created or changed.
7. Outbound confirmation requires an approved draft, WhatsApp-specific consent/policy checks and explicit owner approval. Record provider acceptance separately from delivered/read status.

For Tax messages, route to Tax intake and use a separate tax workflow; no transport booking extraction.

## Schema and implementation gate

This is a routing decision, not permission to apply DDL or configure ZapClaw. The live `crm_messages` table currently lacks the lane/provider/external identity fields needed for durable ingestion. A consolidated proposal is still required for:
- message direction, provider, lane, sender identity, external message/contact IDs and provider timestamps;
- append-only delivery/status/account events;
- per-number sender-to-owner/lane mappings;
- per-client/per-channel consent and revocation;
- RLS and a narrowly scoped server-side webhook ingestion mechanism;
- audit-safe linking between messages, Tax records and Transport reservations.

No migration has been applied, no ZapClaw webhook configured, no secrets changed, and no WhatsApp/SMS message sent. Before SQL/DDL, present the complete consolidated schema and ingestion authorization pattern to the owner for approval.

## Verification matrix

| Area | State |
|---|---|
| ZapClaw signature/event parsing helper | VERIFIED by synthetic CI |
| Business Tax vs Transport routing rule | DECIDED; sender mapping still pending |
| WhatsApp inbound persistence in CRM | NOT IMPLEMENTED |
| WhatsApp outbound sender/status callbacks | NOT IMPLEMENTED |
| Tax CRM message/document workflow | NOT VERIFIED end-to-end |
| Transport reservation detection from WhatsApp | NOT IMPLEMENTED end-to-end |
| SMS/Amani callback and outbox | BLOCKED pending recovered authenticated device/agent contract |
| Personal WhatsApp connector | NOT CONNECTED / manual separate lane |
| Live migration / external configuration / message test | NOT AUTHORIZED / NOT PERFORMED |
