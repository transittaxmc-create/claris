# Copiloto V7 — Reservation Scanner native-message, evidence and deduplication proposal

Date: 2026-11-29  
Status: DESIGN PROPOSAL — no live schema or provider change is authorized by this document.  
Tracking: Issue #87 · PR #89  
Target branch: `feat/copiloto-v7-reservation-scanner-audit`

## 1. Current verified gap

The current AI Reservation Scanner:
- accepts a batch of 1–8 JPEG/PNG/WebP screenshots;
- sends them to the authenticated server-side Gemini endpoint;
- returns editable extracted booking fields with missing/uncertain markers and image indices;
- opens the existing reservation form for manual review.

It does **not** yet create a native pending CRM message, persist the original screenshots as private evidence, or persist first-class source/provenance and deduplication metadata. Platform, Online by, distance, duration and reference are currently copied into notes during form handoff. The current CRM message row has no scanner source type, structured extraction or evidence metadata.

## 2. Canonical native CRM message

Reuse `public.crm_messages`; do not create a second inbox or a parallel scanner table.

A scanner result becomes one message per extracted booking:
- `channel = 'Other'` (it is not an SMS or WhatsApp conversation);
- `lane = 'transport_reservations'`;
- `fn = 'transport'`;
- `direction = 'inbound'`;
- `source_type = 'reservation_scan'`;
- `status = 'pending'`;
- `source_review_state = 'pending'`;
- `reservation_id = NULL` until the owner saves the reservation form;
- `client_id` is set only when the owner selects/confirms an existing client or explicitly creates a client file.

The Messages workspace gets a distinct **AI Scanner** view. Scanner messages do not show a suggested-reply composer or Approve & Queue action. They show the source platform/reference, extracted fields, uncertainty/missing fields, private screenshot evidence, duplicate warnings and a **Review reservation** action.

## 2A. Origin classes and contact requirements (confirmed in the shared specification)

Keep three distinct Transport/CRM origins; do not infer them from message wording:

1. **Direct customer request** — a real customer contacts the Transport WhatsApp Business number or another direct channel. It is a conversation (`source_type=conversation`) in the Transport reservation lane. Preserve the contact details needed to manage/follow up with that customer.
2. **Platform-imported reservation** — Uber, Lyft or another dispatch platform is represented by a screenshot uploaded to AI Scanner (`source_type=reservation_scan`). It is not a WhatsApp conversation. Do not require or invent a passenger phone number when the platform screenshot does not show one or the platform does not expose it. The owner must still explicitly select/create the required CRM client file; a minimal platform client record may have a visible passenger name/reference and a blank phone. The current Client type/save path permits a blank phone, but the reservation form's validation is not yet origin-aware; implementation must make direct-customer contact requirements distinct from platform-import requirements.
3. **Dispatch/job offer** — a platform/group offer (`source_type=job_offer`) goes to a separate job-offer review queue. It is not automatically a customer reservation and must never create a client or reservation without owner confirmation.

For platform imports, retain `Online by`, platform name/reference, booking/created time, pickup time, estimated arrival, passenger count, addresses, fare/tolls and source image indices as structured extraction data. Do not collapse `Online by`, pickup time and estimated arrival into one timestamp or bury all provenance in notes. One booking may use several complementary screenshots; one screenshot may contain more than one booking. Confirm image-to-booking grouping before saving.

## 2B. WhatsApp business separation

The Tax Preparation and Transport WhatsApp Business numbers are separate businesses and must remain separate CRM lanes:
- Route by the provider's exact `phone_number_id`/sender-account identity, never by message text or display name.
- Tax uses the owner-enrolled CLIENTE TAX registry; prefer provider contact ID/BSUID, with normalized phone only as a unique fallback. Unknown, duplicate, disabled or conflicting identity remains in review.
- Transport customer booking/change/confirmation messages stay in the Transport conversation/reservation flow.
- Dispatch/job offers are separately classified for review, not treated as direct customer requests.
- ZapClaw Coexistence currently documents group messages as unsupported. If job offers arrive only in WhatsApp groups, a group-capable approved provider/API path is required; do not claim those group offers are ingested.

## 3. Source and extraction provenance

Additive fields on `crm_messages`:
- `source_type`: `conversation` (existing/default), `reservation_scan`, or `job_offer` (reserved for the separate dispatch-offer flow).
- `source_platform` and `source_reference`: first-class source identity; do not bury them in free-form notes.
- `source_metadata`: bounded JSON object containing scan batch ID, scanner/model/prompt version, capture/ingestion time and non-sensitive source context. Never store base64 image bytes or unfiltered provider payloads here.
- `extraction_original`: immutable normalized AI result, including missing/uncertain fields and source image indices.
- `extraction_reviewed`: owner-edited structured result used to prefill the reservation form. Edits never overwrite the original AI result.
- `evidence`: JSON array of private Storage object metadata: evidence ID, object path, original filename, MIME type, byte size, SHA-256 and image index.
- `evidence_hashes`: SHA-256 values for exact screenshot duplicate detection.
- `dedupe_key`: server-computed high-confidence booking fingerprint; nullable when identity is insufficient.
- `scan_attempt_key`: unique owner-scoped key for retrying the same booking payload and selected evidence within one scan batch; separate from the cross-batch booking fingerprint so weak identity can keep `dedupe_key=NULL`.
- `source_review_state`: `not_applicable` for ordinary conversations; scanner states `pending`, `needs_review`, `linked`, or `dismissed`.

The existing `crm_messages.reservation_id` remains the source-to-reservation link. It is written only after the existing reservation form's explicit Save succeeds. No client or reservation is created by extraction or by opening the form.

## 4. Private screenshot evidence

Reuse the existing private CRM Storage bucket `crm-client-photos`; do not make it public and do not put image bytes in PostgreSQL or localStorage.

Object path:
`<authenticated_user_id>/reservation-scans/<message_id>/<evidence_id>.<jpg|png|webp>`

The existing Storage policies are owner-folder scoped by the first path segment. Before enabling the feature, re-verify that the live bucket remains private and that the policies still enforce `storage.foldername(name)[1] = auth.uid()`. No policy broadening is proposed.

Rules:
- upload original screenshot bytes with the original allowed MIME type; never overwrite an existing evidence object (`upsert=false));
- retain only the private object path and bounded metadata in the message row;
- display evidence through owner-authorized short-lived signed URLs (target TTL: 5 minutes);
- if any required upload fails, do not create a message that claims to have retained all evidence; show the failure and allow retry;
- never create public URLs, anonymous read access or cross-owner object paths.

## 5. Deduplication policy

Two distinct checks are required; neither should silently discard uncertain evidence.

### Exact image duplicate
Compute SHA-256 over the original uploaded bytes. Store hashes in `evidence_hashes` and index them with GIN. An overlap with an existing scanner message is a duplicate-evidence warning. If the booking identity is not strong enough, keep the result in `needs_review`; do not auto-merge based only on a shared screenshot.

### Booking duplicate
The server computes a normalized, owner-scoped SHA-256 `dedupe_key`:
1. Prefer `source_platform + source_reference` when a stable external reference exists.
2. Otherwise require a conservative composite: normalized passenger phone (or exact normalized passenger name), service date, pickup time, pickup address and drop-off address.
3. If those fields are incomplete or ambiguous, leave `dedupe_key = NULL`; do not guess.

A partial unique index on `(user_id, dedupe_key)` for `source_type='reservation_scan'` prevents concurrent duplicate message creation for strong fingerprints. On a collision, the server returns the existing message and records the new evidence as an additional scan attempt only after explicit review rules; it does not create a second reservation or overwrite the original extraction. A hash overlap without a strong booking fingerprint sets `source_review_state='needs_review'`.

No fuzzy AI similarity score is allowed to auto-merge records. AI may suggest a possible match; Miguel decides.

## 6. Lane compatibility

The prepared migration `20261128143000_crm_lanes_and_payments.sql` currently constrains `lane` to `sms_transport`, `wa_business_transport`, and `wa_personal`. The separate WhatsApp proposal already identifies canonical lanes `taxes` and `transport_reservations`.

The scanner must use `transport_reservations`, not pretend that a screenshot is an SMS or WhatsApp message. The proposed SQL therefore reconciles the lane CHECK additively while retaining `wa_business_transport` as a compatibility value for existing records. No existing lane values are rewritten in this migration.

## 7. Human-confirmation lifecycle

1. Upload screenshots and run extraction.
2. Review/edit extracted data and confirm image grouping.
3. Persist one pending native CRM message with private evidence.
4. Open **Review reservation** from that message.
5. If no client match exists, the owner must explicitly create/select a client file; the scanner does not create one automatically.
6. The existing reservation form remains the only reservation-creation surface. The owner must complete required fields and press Save.
7. Only after Save succeeds does the CRM link `message.reservation_id` and set `source_review_state='linked'`.
8. Dismissal is explicit and preserves the source/evidence according to the retention policy.

The source message remains the provenance record. The reservation link is one-to-one in both directions: the UI/server prevent a second reservation from the same source, and the SQL proposal adds a check that `linked` always has a reservation ID plus a unique owner-scoped partial index preventing multiple scanner sources from linking to the same reservation.

## 8. Migration and verification gates

The accompanying SQL file is a **proposal only**:
`reservation-scanner-provenance-migration-proposal-2026-11-29.sql`.

Before any execution:
- perform a read-only audit of actual CRM Supabase migration history, current columns, lane CHECK definition, existing lane values, RLS and Storage policies;
- reconcile the known migration-history drift; do not blindly replay prepared migrations;
- inspect existing scanner/source rows and duplicate keys (expected none before rollout);
- review the exact SQL and rollback/recovery plan with Miguel;
- obtain explicit authorization to execute against CRM Supabase.

Synthetic tests required before E2E:
- exact image duplicate and different-image same-booking cases;
- complementary screenshots grouped by image indices;
- missing/ambiguous identity does not produce a strong dedupe key;
- concurrent same-key inserts resolve to one source message;
- duplicate evidence is retained or flagged without silent loss;
- failed/partial Storage upload does not create a falsely complete message;
- owner A cannot read/sign owner B's evidence;
- reservation link is written only after owner-confirmed Save;
- a linked scanner message cannot create a second reservation.

## 9. Explicitly not done

No migration has been applied or executed. No live CRM rows or Storage objects were changed. No new bucket or policy was created. No client/reservation was created. No live Gemini screenshot containing real passenger data was processed. No merge, deployment, payment or customer communication occurred.

**Design approval received:** Miguel approved the source/provenance/deduplication model and exact SQL proposal on 2026-11-29. This authorizes implementation in the non-production PR branch only. It does NOT authorize SQL execution, migration application, production changes, deployment, secrets or provider actions. Migration execution remains blocked pending read-only schema/RLS/Storage audit, reconciliation and a separate explicit execution approval.


## 10. Implementation checkpoint — design approved, migration still gated (2026-11-29)

Miguel approved the design and exact SQL proposal in chat on 2026-11-29. This authorizes implementation on the non-production PR #89 branch, not execution of the SQL.

Implemented on the feature branch:
- A dedicated authenticated persistence endpoint creates one native `crm_messages` row per confirmed extracted booking, with `channel=Other`, `lane=transport_reservations`, `fn=transport`, `direction=inbound`, `source_type=reservation_scan`, `status=pending` and `source_review_state=pending`.
- Original screenshots are uploaded to the existing private `crm-client-photos` bucket under the authenticated owner's folder. Uploads use `upsert=false`; partial upload or row-insert failures remove already-uploaded objects. Evidence metadata stores path, filename, MIME, size, SHA-256 and image index; no base64 bytes are persisted in PostgreSQL.
- The endpoint fails closed with HTTP 409 while the approved schema/lane constraint is absent. It uses the authenticated cookie session and RLS; no service-role key.
- The UI requires explicit per-booking screenshot grouping before saving. AI extraction remains editable; original and reviewed extraction are separate. The native AI Scanner inbox is distinct from SMS/WhatsApp, has no reply/approve/send actions, and shows owner-authorized 5-minute signed evidence URLs.
- Strong booking fingerprints use platform + external reference, or a conservative composite requiring identity/date/time/pickup/drop-off. Weak identity yields NULL. Same-batch retries use `scan_attempt_key` with a unique partial index, so concurrent retries resolve to one source message even when booking identity is too weak for `dedupe_key`; distinct bookings can legitimately cite the same screenshot. Cross-batch exact-image overlap becomes `needs_review`, never silent merge.
- The existing reservation form remains the only creation surface. The scanner does not create a client or reservation. The source is linked and marked `linked` only after the owner saves a reservation; the UI blocks a second reservation from the same source. SQL proposal now also enforces one-to-one scanner-source/reservation linkage.
- CRM type/mapping/state sync preserves scanner provenance; it refuses legacy fallback that would silently strip scanner fields. Added EN/ES labels and synthetic tests.

Not yet verified:
- Live CRM schema/migration history, lane constraint, RLS and Storage policies have not been inspected in this continuation.
- No migration applied; the persistence endpoint therefore remains schema-gated and will not write scanner messages until migration is separately authorized and applied.
- No live screenshots, Gemini processing of real passenger data, private Storage upload, signed URL, DB persistence or reservation-link E2E was run.
- The build/typecheck for the latest scanner implementation is pending; the exact code checkpoint `4c2e9ac20fa68fb56b2665e8a969067cf2a0a53f` had a successful source build and 44 synthetic tests on later branch changes are pending fresh build evidence.
