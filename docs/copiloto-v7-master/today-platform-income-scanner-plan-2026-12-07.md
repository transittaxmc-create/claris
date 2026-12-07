# TODAY Platform Income Scanner — implementation plan (2026-12-07)

Status: Draft implementation integrated and build-validated on 2026-12-07. Preview is READY. No production deployment, database migration, or live income write is authorized by this change.

## User outcome

Extend the existing TODAY / receipt scanner so a driver can photograph a screen or select an existing iPhone screenshot from Uber, Lyft, DoorDash, Instacart, or another platform. AI should identify the platform and document type from visible evidence, extract every legible field, prefill an editable review form, and save only after the user confirms.

Expenses remain a separate path and must continue to work unchanged.

## Repository audit (main at 42a02b699e367775e607beab1b2d66311faeeb73)

- `components/copiloto/copiloto-app.tsx` mounts `ReceiptScanner` as a shared modal.
- `components/copiloto/receipt-scanner.tsx` already has Expense / Income tabs, camera capture, image/PDF upload, AI prefill, and manual review. The current income callback only accepts description, category, amount, date, and notes.
- The scanner currently posts to `/api/scan-receipt` without an income-specific kind. The generic prompt is receipt/accounting oriented; the separate `kind: "trip"` prompt handles dispatch screens (passenger and route) but is not a rideshare earnings statement parser.
- `app/api/scan-receipt/route.ts` already uses Gemini and has separate trip/bill branches. A new explicit `kind: "platform-income"` branch is needed so platform statements are not confused with expenses or dispatch bookings.
- `saveScannedIncome` in `components/copiloto/copiloto-app.tsx` currently creates a one-time `ScheduledEntry`; it does not preserve trip-level metadata or the original screenshot in the income record.
- `CashFlowEntry` in `components/copiloto/types.ts` is the existing ledger type, but it has no platform-income provenance or itemized earning breakdown.
- `components/copiloto/receipts.ts` provides a hash and duplicate pattern for expense receipts. Income needs its own namespace and duplicate policy; do not let an expense receipt fingerprint block an income import.

## Required extraction contract

Return structured JSON with:

- `platform`: uber | lyft | doordash | instacart | other | unknown
- `platformEvidence` and `platformIdentified`: platform must be evidenced by visible name/logo/document wording; otherwise unknown and require manual selection.
- `documentType`: trip_receipt | trip_summary | earnings_summary | weekly_statement | adjustment | unknown
- `date`, `time`, `startTime`, `endTime`, `pickup`, `dropoff`, `durationMinutes`, `distance`, `distanceUnit`, `tripId`
- `lineItems[]`: preserve every visible earning/adjustment row independently with label, type, amount, currency, and any visible note. Types include base_fare, tip, bonus, incentive, surge, toll, fee, deduction, adjustment, tax, other, unknown.
- `grossAmount`, `deductionsTotal`, `netAmount`, `displayedTotal`, and `currency` only when those values are explicitly visible or can be derived by an explicitly identified subtotal relationship.
- `unrecognizedFields[]`, `uncertainFields[]`, `confidence`, and `sourceText` for review traceability.

Never convert tips, bonuses, incentives, surge, tolls, fees, or adjustments into base fare. Do not invent hidden values or missing trip data. If the platform is not evidenced, leave it unknown and let the user choose.

## Reconciliation rule

Use integer cents for arithmetic. Compare the sum of the applicable visible line items with the displayed total only when the screenshot makes their relationship clear. If they differ by even one cent, preserve every source amount and return a discrepancy with the exact difference and a review-required status. Never change line amounts to force a match. Do not assume gross and net are interchangeable.

## Review and persistence requirements

1. AI output is a draft only. Show all extracted fields and itemized rows for correction before saving.
2. The Save action remains disabled while required values are invalid or an unresolved discrepancy is present, unless the UI offers an explicit reviewed/accepted discrepancy action with an audit note.
3. Store a stable SHA-256 image hash and a semantic duplicate key (platform + source trip/statement ID when available; otherwise conservative platform/date/amount/document fingerprint). A duplicate must stop the save and explain the match.
4. Save the original screenshot as a private, access-controlled artifact only after the user confirms Save. Do not expose a public URL or copy the image into localStorage/finance sync. **Not implemented:** the existing receipt-image route lacks authentication/authorization; only a hash is retained until a secure owner-scoped storage path is built and tested.
5. Preserve the expense scanner behavior and existing expense record shapes. Do not merge expense and income rows.
6. Persist platform metadata and itemized lines in a versioned income record, and ensure the correct ledger representation is created exactly once.
7. Allow manual platform correction and preserve both the AI-detected value and the user's correction for provenance.

## Security gate discovered during audit

The existing `app/api/receipt-image/route.ts` writes to `app_state` using a service-role key when present, but its POST and GET handlers do not authenticate or authorize the caller. It is therefore **not approved for reuse** for new platform-income screenshots. Before using it, implement and test owner/session authorization and private access controls (or use an authenticated private storage flow). Do not add new screenshots to this endpoint as-is.

## Planned implementation sequence

- [x] Add a typed, versioned platform-income record and pure cents-based reconciliation / duplicate helpers.
- [x] Add the explicit `platform-income` AI prompt and strict server-side sanitation; keep `trip`, `bill`, and generic receipt branches intact.
- [x] Wire the existing Income mode to the new extraction branch and add editable platform, document, trip, time, route, distance, currency, and line-item review fields.
- [x] Add cent-level discrepancy UI; require an explicit review acceptance for discrepancies or uncertain fields.
- [x] Persist versioned platform metadata and itemized lines in the existing finance schedule store; block duplicate image/trip/semantic keys.
- [ ] Resolve the private screenshot storage authorization gate before enabling screenshot archival. (Blocked: existing receipt-image endpoint lacks caller authorization; original image is not persisted.)
- [x] Run platform-income unit tests in CI; they passed. Next.js source build/typecheck passed and Vercel Preview is READY on the exact PR head. The unrelated AI Team regression step still fails on the base commit as well (7 existing AI-workspace assertions; no AI Team files are changed here).
- [ ] Test with user-provided Uber/Lyft/DoorDash/Instacart screenshots. No source screenshots were available in this work block, so extraction accuracy remains unverified.

## Acceptance tests

- An Uber/Lyft/DoorDash/Instacart screen is identified only when the visible evidence supports it; otherwise manual selection is required.
- Pickup, destination, times, duration, distance, trip ID, and all visible money rows are prefilled without silently dropping rows.
- Base fare, tips, bonuses, incentives, surge, fees, deductions, and adjustments remain separate.
- A $0.01 mismatch is flagged and the original values remain unchanged.
- Re-uploading the same image or same source trip/statement does not create a second income record.
- No record or screenshot is persisted before explicit user confirmation.
- Expense scanning, bill scanning, dispatch scanning, and existing trip flows pass regression tests.
- No production deployment, migration, merge, real-client message, or real payment is part of this Draft PR.
