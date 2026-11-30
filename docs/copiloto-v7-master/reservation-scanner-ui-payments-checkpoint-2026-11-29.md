# Copiloto V7 — Reservation Scanner, UI inventory & payment readiness (checkpoint)

Date: 2026-11-29
Branch: `feat/copiloto-v7-reservation-scanner-audit` (created from `main`)
Status: IN PROGRESS; this checkpoint records verified repository inspection, not a completed implementation.

## Scope approved
1. Implement multi-image AI reservation intake/review inside BOOKINGS or a dedicated entry reachable from BOOKINGS.
2. Inventory and correct layout, spacing/alignment, mobile presentation, and inconsistent language (English/Spanish) across CRM surfaces.
3. Audit payment methods and their actual readiness, connections, configuration, and operational behavior. Do not falsely mark simulated paths as operational.

## Repository evidence observed (main)
- `components/copiloto/crm/reservas.tsx`: BOOKINGS list and reservation detail/form components.
- `components/copiloto/crm/ctx.ts`: shared CRM context; `saveReservation`, `updateReservation`, `findOrCreateClient`, navigation/form APIs; tabs TODAY, CLIENTS, RESERVATIONS, AGENDA, MESSAGES, CHARGES.
- `components/copiloto/crm/types.ts`: `CRMReservation` schema; reservation source currently not represented as a dedicated field; reservation extras are noted as local/prototype fields in parts of the implementation.
- `components/copiloto/crm/i18n.ts`: EN/ES dictionary translation layer; hardcoded labels or strings absent from dictionary may be inconsistent.
- `components/copiloto/crm/sheets.tsx`: charge sheet; comment explicitly describes Square as a connection point with a simulated approval return until the live Terminal step is completed. This is not evidence of live Square charging.
- `components/copiloto/crm/cobros.tsx`: CHARGES history and outstanding amounts; depends on existing reservation payment state.
- `components/copiloto/crm/ajustes.tsx`: payment-info settings contain Zelle, Venmo and Cash App identifiers/phones; these are user-presented payment destinations, not proof of APIs/transaction processing.
- `components/copiloto/crm/crm-styles.ts`: CRM scoped stylesheet, mobile max-width design and shared layout rules.
- `components/copiloto/how-it-works-screen.tsx`: manual currently has CRM inventory sections and is a required continuity update after verified changes.

## Scanner design / acceptance
- Multi-image intake (single or batch) from iPhone-compatible picker; previews, removal, upload limits, supported formats, progress, retry and error feedback.
- Extract visible information into validated structured fields, including source/platform, passenger, phone, service date, pickup time and distinct “Online by”/preparation time, pickup, stop, destination, passenger count, fare, tolls, distance, duration, reference and notes.
- Identify complementary screenshots of one trip versus independent trips; do not create duplicate bookings.
- Unknown/ambiguous/unreadable/missing fields explicitly flagged; do not invent data.
- Editable review cards for each booking, with confirm/save only after human review.
- Use the existing reservation contract/persistence and TODAY/AGENDA workflows; avoid parallel storage.
- EN/ES translations and responsive review interface.

## Payment methods audit status (repository-level)
The shared list in `types.ts` is: Cash (Efectivo), Zelle, Venmo, Cash App, Square, On account (Cuenta).
- Cash: manual recording path exists; verify cash-tender/change and record flow.
- Zelle: payment destination/info and message/QR-related UX appears in charge sheet/helpers; no bank-side payment confirmation evidence yet. Must be classified as instructions/manual confirmation, not live payment API.
- Venmo: destination details and payment-link/QR/message UX; no live transaction confirmation evidence yet.
- Cash App: destination details and payment-link/QR/message UX; no live transaction confirmation evidence yet.
- Square: charge-sheet source comments state live terminal integration is not yet completed and the approval result is simulated. Do not label as live/ready.
- On account: ledger/outstanding-balance path exists; it records a receivable, not an immediate payment method.
Next: inspect each path and helper/API/config, test with synthetic scenarios, record statuses and gaps; require explicit approval and provider-specific setup before live money operations.

## UI inventory to perform
Review all CRM surfaces and mobile screenshots/DOM-equivalent code:
- TODAY, CLIENTS, BOOKINGS list and detail/form, AGENDA, MESSAGES, CHARGES, SETTINGS, payment sheets/popups, cloud/auth panels.
- Alignment, overflow, clipping, spacing, tap targets, hierarchy, text sizes, contrast, inconsistent icons/labels, keyboard and iPhone safe-area behavior.
- Language audit: all user-facing labels, empty/error states, dialogs, button text and payment flow strings should use EN/ES translation layer; identify uncovered literal strings.
- Fix in small reviewed batches; don't broadly rewrite components or change user-facing business logic without tests.

## Safety boundaries
Synthetic-only testing during development. No real client screenshots, real payment operations, messages, migrations, production configuration/secrets changes or deployment without separate approval. Do not use legacy Finance Supabase `zrcnpmipdhpjdjkfrrgt`. CRM database target remains separate.

## Next actions
1. Inspect CRM root/shell navigation and persistence/cloud mapping, upload/OCR/AI endpoints, security, tests and current branches/continuity docs.
2. Build scanner module, server-side secure extraction contract, review/dedupe, integration and tests on this branch.
3. Audit/fix visuals and bilingual coverage systematically.
4. Verify payment method flows individually, separate manual/ledger/simulated/live, and document prerequisites. No live charging until explicitly approved and verified.
5. Update issue #87 and How This Works with verified commits, test output, blockers and handoff.
