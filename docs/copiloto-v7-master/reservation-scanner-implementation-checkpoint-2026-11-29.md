# Copiloto V7 — implementation checkpoint 2026-11-29 (scanner MVP)

## Implemented in branch
- Added authenticated server-side endpoint `POST /api/crm/reservation-scan` using CRM session claims and Gemini API key on the server.
- Endpoint accepts 1–8 image attachments; checks MIME allow-list, payload size, auth and configured AI key; timeout/error paths; JSON-only extraction response.
- Prompt supports batch grouping/complementary screenshots and source, passenger/name/phone, date/time, separate Online by, addresses/stops, passengers, fare/tolls/distance/duration/reference/notes, uncertainty/missing fields and source image indices. It directs the model not to invent.
- Added BOOKINGS batch-upload scanner/review component. Editable extracted fields; missing/uncertain flags; sends selected extraction into the existing reservation form for human review and confirmation. No booking is automatically saved by extraction.
- Integrated scanner in BOOKINGS list and added EN/ES dictionary labels.

## Important limitations (not complete)
- The user must still select/associate a CRM client in the standard reservation form if no client is preselected; scanner does not automatically create a client.
- Platform, online-by, distance, duration and reference are appended to notes when passed into review, since the current reservation schema does not have dedicated fields for these. Passenger/date/time/address/fare/tolls/passengers are mapped where existing form fields support them.
- AI deduplication/grouping is prompt-guided, not separately algorithmically validated. The provider output needs synthetic test fixtures and edge-case tests.
- Upload supports the endpoint's MIME allow-list; HEIC/HEIF are not necessarily accepted by the browser/provider path and should be converted or rejected gracefully. Upload UI currently accepts generic images.
- No runtime/build/test result has been run from this GitHub-only editing session. The branch changes have not been deployed or applied to live CRM.
- Rate limiting/abuse controls, file-type byte sniffing, storage/retention review, automated extraction tests, and accessibility/mobile test passes remain.
- AI API credentials/configuration must be checked in preview only; no live screenshots or real passenger records used during tests.

## Payment audit — status
Initial repository evidence: Square approval in the charge sheet is simulated pending live Terminal integration. Settings contain Zelle/Venmo/Cash App destination details/links/QR/message flows; no verified payment-receipt reconciliation evidence yet. Cash is a manual recorded method; On Account is receivables. This is not a verified end-to-end operational audit. No live transaction was initiated.

## Next verification gates
1. Build/test/CI check and inspect PR diffs; repair syntax/typing/translation issues.
2. Add synthetic screenshot fixtures and extraction tests, plus upload limits, dedupe checks and client-link review UX.
3. Mobile/iPhone and EN/ES visual/accessibility review across CRM screens.
4. Verify payment paths in a sandbox for Square; distinguish manual informational methods from actual transaction verification. Never use live funds without explicit authorization.
5. Update How This Works and Issue #87 with evidence and remaining gates.
