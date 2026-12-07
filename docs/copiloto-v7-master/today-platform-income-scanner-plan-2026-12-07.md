# TODAY Platform Income Scanner — implementation plan (2026-12-07)

Status: Draft implementation integrated. Code head `72b8036be08ad84ecb6b543b50e389d2ebd92d81` passed TypeScript typecheck, platform-income tests, and Next.js source build; Vercel Preview is READY at `https://claris-ikdwttimr-island-city.vercel.app`. Later commits only update this continuity document. Overall CI remains red solely on the pre-existing AI Team security-boundary regression step, which also fails on the PR base. No production deployment, database migration, or live income write is authorized.

## User outcome

Extend the existing TODAY / receipt scanner so a driver can photograph a screen or select an existing iPhone screenshot from Uber, Lyft, DoorDash, Instacart, or another platform. AI should identify the platform and document type from visible evidence, extract every legible field, prefill an editable review form, and save only after the user confirms.

Expenses remain a separate path and must continue to work unchanged.

## Repository audit (main at 42a02b699e367775e607beab1b2d66311faeeb73)

- `components/copiloto/copiloto-app.tsx` mounts `ReceiptScanner` as a shared modal; the income callback now persists the versioned platform breakdown with a stable entry ID.
- `components/copiloto/receipt-scanner.tsx` has Expense / Income tabs, camera capture, image/PDF upload, AI prefill, manual correction, cent-level reconciliation, duplicate checks, and explicit confirmation. The income path archives the original file only after Save is pressed.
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
4. Save the original screenshot as a private, access-controlled artifact only after the user confirms Save. Do not expose a public URL or copy image bytes into localStorage/finance sync. **Implemented:** `/api/crm/platform-income/evidence` authenticates the CRM session with `getClaims()`, uploads to the private CRM Storage bucket under `<user_id>/platform-income/<entry_id>/<evidence_id>.<ext>`, returns a SHA-256 and object path, and serves only short-lived signed URLs to the authenticated owner. The route has MIME/signature/size validation and owner-scoped deletion for orphan cleanup.
5. Preserve the expense scanner behavior and existing expense record shapes. Do not merge expense and income rows.
6. Persist platform metadata and itemized lines in a versioned income record, and ensure the correct ledger representation is created exactly once.
7. Allow manual platform correction and preserve both the AI-detected value and the user's correction for provenance.

## Security gate discovered during audit

The existing `app/api/receipt-image/route.ts` writes to `app_state` using a service-role key when present, but its POST and GET handlers do not authenticate or authorize the caller. It remains **not approved for reuse**. Platform-income evidence uses a separate authenticated route and the existing private `crm-client-photos` Storage bucket. The bucket's existing Storage RLS policies restrict each object to the authenticated user's first path segment (`auth.uid()`); the income path uses a dedicated `platform-income/` subfolder. No service-role key, public bucket, or public URL is used. No database migration was applied.

## Planned implementation sequence

- [x] Add a typed, versioned platform-income record and pure cents-based reconciliation / duplicate helpers.
- [x] Add the explicit `platform-income` AI prompt and strict server-side sanitation; keep `trip`, `bill`, and generic receipt branches intact.
- [x] Wire the existing Income mode to the new extraction branch and add editable platform, document, trip, time, route, distance, currency, and line-item review fields.
- [x] Add cent-level discrepancy UI; require an explicit review acceptance for discrepancies or uncertain fields.
- [x] Persist versioned platform metadata and itemized lines in the existing finance schedule store; block duplicate image/trip/semantic keys.
- [x] Add authenticated private screenshot upload, owner-only signed retrieval, size/MIME/signature validation, and orphan cleanup; no new migration was needed because the existing private CRM Storage bucket already has owner-folder RLS.
- [x] Add CI assertions for owner-authenticated evidence storage and the private bucket policies.
- [x] TypeScript typecheck, platform-income unit/static-security tests, and Next.js source build passed on the final evidence-route code head; Vercel Preview for that code head is READY. The later PR commits only update this continuity document.
- [ ] Test with user-provided Uber/Lyft/DoorDash/Instacart screenshots and verify owner-session private upload + signed retrieval in Preview. No source screenshots were available in this work block, so extraction accuracy and runtime storage access remain unverified. The unrelated AI Team security regression step also fails on the PR base commit; no AI Team files are changed here.

## Acceptance tests

- An Uber/Lyft/DoorDash/Instacart screen is identified only when the visible evidence supports it; otherwise manual selection is required.
- Pickup, destination, times, duration, distance, trip ID, and all visible money rows are prefilled without silently dropping rows.
- Base fare, tips, bonuses, incentives, surge, fees, deductions, and adjustments remain separate.
- A $0.01 mismatch is flagged and the original values remain unchanged.
- Re-uploading the same image or same source trip/statement does not create a second income record.
- No record or screenshot is persisted before explicit user confirmation.
- Expense scanning, bill scanning, dispatch scanning, and existing trip flows pass regression tests.
- No production deployment, migration, merge, real-client message, or real payment is part of this Draft PR.


## Additional acceptance rules — 2026-12-07
- TODAY must require an explicit Expense or Income selection before camera/gallery controls are enabled. Existing expense entry points that supply an initial document/file retain their automatic expense path.
- Income extraction must preserve each earning, bonus, tip, incentive, surge, toll, fee, tax, deduction and adjustment as a separate line; deductions that reduce payout are represented as negative signed amounts, while their source wording is retained in the note/transcription.
- Reconciliation is performed in cents. Gross excludes withholding rows (deduction/fee/tax); net/displayed totals include signed rows. If the source does not state a comparable total, do not claim a match; calculate the ledger amount from visible rows only as a clearly marked estimate and require explicit review.
- Uber/Lyft trip fields include request/accepted time, time-to-pickup, pickup time, drop-off time, total duration, distance, full pickup/drop-off addresses, and trip ID when visible.
- Medical/platform vouchers remain income documents and have their own document type plus voucher, confirmation and reference identifiers.
- Detailed source transcription and unrecognized visible fields must be retained so fields that are not yet modeled are not silently discarded.


## Income category separation — 2026-12-07
- [x] Add a dedicated income-category taxonomy: Rideshare Earnings, Delivery Earnings, Medical Transportation Revenue, Platform Earnings, Toll Reimbursement, Adjustments, and Other Income.
- [x] Suggest a category from the detected platform and document type (medical vouchers → Medical Transportation Revenue; Uber/Lyft → Rideshare Earnings; DoorDash/Instacart → Delivery Earnings; adjustment documents → Adjustments; ambiguous sources → Other Income).
- [x] Use a separate income custom-category store (claris_custom_income_categories) so custom income categories never leak into the expense category selector.
- [x] Save the selected income category both on the finance entry and in the versioned platform-income provenance record.
- [x] Require a valid income category before saving. The user can override every AI suggestion.
- [x] Keep tips, bonuses, tolls and other components as separate line items; these remain detail rows rather than replacing the overall category.


## EARNINGS intake correction — 2026-12-07

- Scanner saves platform-income captures into the dedicated local EARNINGS intake key `claris_platform_income_inbox_v1` with `pending_review` status.
- REGISTER/EARNINGS renders the pending intake with category, amount, date, line-item breakdown and source transcription for the user's review.
- Scanner intake does not write to MONEY schedules, Projections, the cash-flow ledger, Accounts Receivable, or El Libro. Reconciliation and downstream accounting remain separate future work directed by Miguel.
- Persistence for this first production test is on the current device/browser local storage; cross-device inbox synchronization is not claimed or enabled by this change.
