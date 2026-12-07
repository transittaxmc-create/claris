# PR #160 — Income scanner and temporary iPhone capture folder
Date: 2026-12-07

## Current source checkpoint
- Branch: `fix/income-document-type-options`
- HEAD: `bddcd0c2286d1691deb1115760f6acb321ef584f`
- PR: https://github.com/transittaxmc-create/claris/pull/160
- State: OPEN / DRAFT / UNMERGED
- No production deployment, database migration, real client data, payment, or live-message action.

## Changes completed in this continuation
1. **Corrected the iPhone income inbox route.** A file delivered through the scan inbox now calls the scanner with an explicit `"ingreso"` direction override. The scanner sets Income mode before extraction and sends `kind: "platform-income"` to `/api/scan-receipt`. This avoids the previous default Expense mode misrouting a platform-income screenshot.
2. **Added a regression test** in `tests/platform-income.test.ts` for explicit Income routing and request kind.
3. **Added local temporary capture storage** in `components/copiloto/scan-temp-vault.ts`. Every Income scan source (iPhone inbox, camera, or gallery) is copied into IndexedDB in the current phone/browser only. It is not sent to a server by this helper and is not synced. It retains up to the 20 most recent captures; older local copies are pruned when a new one is saved.
4. **Added owner controls** in More → “Temporary captures on this phone”, with a saved-count display and “Delete all” action.
5. **Added regression assertions** for local-only storage, the 20-item cap, and the manual clear control.

## Storage boundary
The temporary folder is an in-app IndexedDB store in the browser on this phone and covers inbox, camera, and gallery income captures. It is not a directory visible in the iOS Files app. Clearing Safari/site data or removing the browser's stored website data may remove these temporary copies. The normal owner-authenticated private evidence archive remains a separate step required before saving a scanned platform-income entry to EARNINGS.

## Verification state
- **Exact-HEAD CI now passes:** GitHub Actions run `47907640685` for `bddcd0c2286d1691deb1115760f6acb321ef584f` completed successfully. Both jobs passed: `Synthetic push endpoint tests` and `Next.js source build (no production credentials)`. The build job includes TypeScript typecheck, TODAY platform income scanner/reconciliation tests, and Next.js build.
- **Vercel Preview remains blocked:** GitHub's Vercel status points to `build-rate-limit`; querying Vercel for the exact HEAD returned no deployment. The latest READY preview is for an older SHA and is not suitable for testing this current change.
- No physical iPhone capture-to-EARNINGS end-to-end test has been performed in this continuation.
- No physical iPhone capture-to-EARNINGS end-to-end test has been performed in this continuation.

## Next gates
1. After Vercel's daily quota resets or the owner resolves the quota, create a Preview for this exact HEAD only; do not merge or deploy Production.
2. Test on the owner's iPhone: capture → inbox → Income AI extraction → inspect every extracted field and line item → save → private evidence archive → EARNINGS inbox evidence display.
4. Record the physical result and any corrections here and in the PR conversation before calling the work complete.

## Handoff
**ÚLTIMO PASO:** The implementation is committed to PR #160 at `bddcd0c2286d1691deb1115760f6acb321ef584f`. Exact-HEAD GitHub Actions CI passes. Vercel has not produced a Preview for this SHA because of the build-rate limit. Physical iPhone verification remains open. Keep PR Draft and unmerged.


### Follow-up fix — visible temporary-capture confirmation
- Commit `e778eb42cbd7b7f8ff8cd5c63a5464eb40557317` updates the income scanner itself to show a live status while the local temporary copy is being written, then a clear success message with the count (for example, `Capture saved on this phone · 1 temporary copy`).
- If IndexedDB storage fails, the scanner now shows an explicit `Temporary copy NOT saved` error instead of silently swallowing the failure. AI scanning continues, but the user is no longer led to believe the local copy exists.
- This confirmation is separate from the final **Save Income** action: taking a photo creates only the temporary on-device copy; it does not itself create an EARNINGS ledger entry. The scanned photo remains visible in the scanner preview while the user reviews the extracted fields.
- Pending verification: exact-head CI and a repeat physical iPhone camera test on the latest Preview. No production deploy, merge, or live data action was performed.


### Follow-up 2 — immediate capture persistence and verified save (2026-12-07)
- After the owner's physical test still showed no visible confirmation, the save sequence was changed: the original `File` is now written to the local IndexedDB vault before reading it into a data URL or beginning AI extraction.
- The in-progress / success / failure status was moved above the camera controls so it is visible without scrolling below the photo preview or extracted fields.
- The IndexedDB write now reads the same record back and verifies that a Blob exists with the same byte size before the app reports success. A transaction event alone is no longer treated as proof that the capture is stored.
- Added a regression test for immediate status ordering, visible placement, explicit failure text, and read-back verification.
- Commits: scanner `cbe21ad6b905f9f0f4783d764422808f9881a150`; vault `ca00101a53e746c0f6283e1efe0c31f5792121f6`; regression test / current source head `c2ed18c48661693112afb4ef585f947062ee05da`.
- Pending: exact-head CI, latest Preview availability, and physical iPhone verification. Do not reuse a Preview from an earlier commit as evidence for this change. PR remains Draft/unmerged; no Production action.

**ÚLTIMO PASO:** local capture is now saved first, read-back verified, and its status is placed directly above the capture controls. Await exact-head CI and Preview; then repeat the iPhone test and verify the copy count in More.


### Verification and deployment gate — follow-up 2
- GitHub Actions run `47910375225` for source/test commit `c2ed18c48661693112afb4ef585f947062ee05da` completed **SUCCESS, 2/2 jobs**.
- `Next.js source build (no production credentials)`: TypeScript typecheck passed; TODAY platform-income scanner/reconciliation tests passed, including the new immediate-visible/read-back-verified capture assertion; synthetic Next.js build passed.
- `Synthetic push endpoint tests`: synthetic validation, bank sync-request tests, and AI Team security boundary regression tests all passed.
- Attempted a new Vercel Preview for the exact branch HEAD `e19aba573457e1dcd435815c3a75d525e272fd71`. Vercel rejected the deployment with HTTP 402 `api-deployments-free-per-day`: more than 100 deployments; retry after 24 hours. This is a Vercel team quota / plan gate, not an application build failure. No Vercel settings or billing were changed.
- Existing READY preview `https://claris-68488rgtj-island-city.vercel.app` is from older SHA `b97cea21f91ac13a1c327b97641852777f557c72` and does not include the latest immediate-save UI / read-back verification. Do not ask the owner to test that old Preview for this fix.
- Next action after quota resets or owner resolves the Vercel plan gate: deploy Preview for latest branch HEAD, then repeat the physical iPhone camera test and verify count in More. Until then, the source is CI-green but the new UI is not deployed for device verification.
- PR #160 remains OPEN / DRAFT / UNMERGED. No production deployment, merge, live message, payment, or real client-data action.

**ÚLTIMO PASO:** Source/test HEAD `c2ed18c48661693112afb4ef585f947062ee05da` is CI-green (2/2). Latest PR head is documentation-only `e19aba573457e1dcd435815c3a75d525e272fd71`. A Preview attempt was blocked by Vercel's 24-hour free deployment quota. Wait for reset or have the owner resolve the Vercel plan gate, then deploy Preview and finish the physical iPhone test.

### Follow-up 3 — keep scanned income grouped by platform (2026-12-07)
- Owner clarified the intended behavior: preserve the existing platform grouping and running totals; the only new input method is AI scanning. Scanned data must appear on the same REGISTER/EARNINGS page, grouped under its detected platform, with each platform's scanned amounts accumulated together.
- Found a mismatch in the prior implementation: the PLATFORM INCOME INBOX rendered a flat list of scanned records. This did not match the requested platform-grouped presentation.
- Updated components/copiloto/register-screen.tsx to group scanned review records by platform, display each platform's accumulated scanned amount and item count, and keep every scanned document, line-item breakdown, source transcription, and private evidence preview inside its platform group on the existing page.
- The established trip grouping (groupByPlatform(visible)) and trip ledger totals remain unchanged. Scanned review totals are explicitly labeled as separate from trip earnings until review/approval, preventing an unreviewed screenshot from being counted again as a completed trip/ledger entry.
- Added a regression assertion that the scanner inbox groups by platform, sums the scanned amounts, renders each item inside its group, and leaves existing trip grouping intact.
- Commits: REGISTER grouping ecc2aed070e60058b965538708e171f0561d3cc2; regression test/current HEAD 479d54b7411799d980ecc0bacc04fa76e1278133.
- CI run 47924300694 was triggered for the new HEAD and was still in progress at handoff. Preview and physical iPhone verification remain blocked by the previously documented Vercel daily deployment quota; the old Preview must not be used.
- PR #160 remains Draft, open, and unmerged. No merge, Production deploy, database migration, payment, live message, or real-client-data action was performed.

ÚLTIMO PASO: Scanned income now appears in the same REGISTER page, grouped and totaled by platform, while existing trip groups and ledger totals are unchanged. Verify exact-HEAD CI run 47924300694; after Vercel quota reset, publish only a Preview for 479d54b7411799d980ecc0bacc04fa76e1278133 and complete the physical iPhone capture/review test.

### Follow-up 3 verification correction
- First CI run for platform grouping (`47924300694`) completed with the synthetic endpoint/security job passing and the source-build job's TypeScript step passing. The scanner test suite found one stale assertion that still expected the old flat-list heading; the new grouping-specific regression test itself passed.
- Updated the legacy assertion to expect the new grouped heading. Test-only fix commit: `59aece6bea9ae7e9c36f5ed8c295240baedde801`. A fresh exact-HEAD workflow run had not appeared when this note was written; verify it before treating CI as green.
- The earlier failed run is not being represented as green. Preview and physical iPhone verification remain blocked by the Vercel deployment quota described above.

**ÚLTIMO PASO:** The platform grouping code and its new regression assertion are in the branch. A stale old-heading test was corrected in `59aece6bea9ae7e9c36f5ed8c295240baedde801`; wait for and verify fresh CI on this exact source/test HEAD, then deploy a Preview only after the Vercel quota gate clears.
### Follow-up 4 — exact-head CI green; Preview blocked by Vercel daily quota (2026-12-07)
- Final test-only correction aligned the legacy EARNINGS inbox assertion with the grouped UI's actual `pending review` wording. Commit: `fceb8f5e4190a2dce1ddfd43581e7b2832b788af`.
- Exact-head GitHub Actions run `47926699261` completed successfully: both jobs passed. TypeScript, all TODAY platform-income scanner/reconciliation tests (including the grouped-platform test), synthetic endpoint tests, bank sync-request tests, AI Team security boundary regression tests, and synthetic/no-production-credentials Next.js build all passed.
- Attempted a Vercel Preview deployment for this exact SHA and explicit `claris` project/team. Vercel rejected it with HTTP 402 `api-deployments-free-per-day`, retry after 86400 seconds (>100 deployments/day). The first attempt also surfaced that the deployment API accepts no `preview` target literal; corrected to omit target so the non-production branch defaults to Preview, then the actual daily quota rejection was returned.
- Checked for an existing Vercel sandbox session to use the documented CLI fallback; only stopped historical sessions were available, no active local checkout/CLI session. No new billed sandbox was created, no plan/billing change made, and no quota bypass attempted.
- PR #160 remains Draft/open/unmerged. Production URL, production deployment, and real data remain untouched. Current branch head is recorded separately from CI source commit only if this documentation commit advances the head.

**ÚLTIMO PASO:** Code and exact-head CI are green at `fceb8f5e4190a2dce1ddfd43581e7b2832b788af`. The only remaining blocker is Vercel Hobby daily deployment quota (`retryAfter: 86400`). After the quota resets, create a Preview for this exact branch/SHA, smoke-test the scanner, then have Miguel test the physical iPhone capture, save confirmation, grouped totals and detail breakdown. Only after that validation should the approved release-to-use step be considered; do not merge or deploy Production before that test.

### Follow-up 5 — verified income save and automatic clean form for the next scan (2026-12-07)
- Owner clarified that after each scanned income document is saved, the scanner must stay open, show an immediate same-screen confirmation, and clear every income form field so the next job starts empty.
- Found that the prior flow closed the scanner immediately after a boolean save result. The app wrote the EARNINGS inbox entry to localStorage but did not read it back before treating the save as successful.
- Updated `saveScannedIncome` to reject a duplicate race, write the pending-review EARNINGS entry, read the inbox back, locate the exact entry by ID, and compare the persisted JSON with the submitted entry before returning success.
- Updated the scanner to keep the screen open after successful income save, show **INCOME SAVED & VERIFIED** with platform, amount, date and read-back confirmation, and clear the amount, platform, category, date, line items, trip details, pickup/drop-off, times, IDs, notes, evidence references, image preview and temporary per-document state. It remains in Income mode ready for the next capture.
- Save failures continue to leave the user's fields intact; the existing error path does not clear the form. The original screenshot must still be archived privately before the EARNINGS entry is created.
- Added regression coverage for exact-record read-back, visible same-screen confirmation, complete form reset and no scanner close on successful income save.
- Scope remains EARNINGS pending-review intake only; no MONEY ledger posting, no change to existing trip grouping/totals, no database migration, no real messages or payments.
- New isolated branch: `fix/income-scan-verified-save-reset`, based on PR #160 head `f6525f3392b4b2e2a0382dd5d88ef797b9ece3cc`. This follow-up is intended for a separate Draft PR; PR #160 remains untouched.
- Exact-head CI, Preview and physical iPhone test are pending.

**ÚLTIMO PASO:** Verified-save/reset implementation and regression test are on `fix/income-scan-verified-save-reset`. Next verify exact-head CI, create a Preview for this branch, and test two consecutive scans on the iPhone: first save shows verified confirmation and clears the form; second scan starts with no fields or line items from the first. Keep the PR Draft/unmerged; no Production deployment.


### Follow-up 5 verification — exact-head CI and Preview gate
- Draft PR #161: https://github.com/transittaxmc-create/claris/pull/161
- PR #161 is intentionally stacked on PR #160's branch so its diff contains only the four follow-up files; PR #160 remains separate and untouched.
- Code/test head `2810c4d150a908e673326cfd8d6c2d8c42ffa974` completed GitHub Actions run `47932142407` with **SUCCESS, 2/2 jobs**: TypeScript, TODAY scanner/reconciliation tests (including verified save/reset), synthetic endpoint tests, bank sync-request tests, AI Team security boundary tests, and synthetic/no-production-credentials Next.js build.
- A Preview was requested for the exact SHA and project/team. Vercel rejected it with HTTP 402 `api-deployments-free-per-day` and `retryAfter: 86400` (daily deployment quota). The GitHub Vercel check reports `build-rate-limit`. No plan/billing/settings changes and no quota bypass were attempted.
- No physical iPhone two-document test has been performed; this Preview is not available for device testing. Production remains untouched.
- Final refinement makes the date field blank after reset and clears the prior success banner when switching scanner mode. Exact-head GitHub Actions run `47932494553` for source/test SHA `c84b53aeb7242eeed8dd1897a01960a72522bfdb` completed **SUCCESS, 2/2 jobs**: TypeScript, TODAY scanner/reconciliation tests, synthetic endpoint tests, bank sync-request tests, AI Team security boundary tests, and synthetic/no-production-credentials Next.js build all passed.

**ÚLTIMO PASO:** Core verified-save/reset source/test HEAD `2810c4d150a908e673326cfd8d6c2d8c42ffa974` is CI-green 2/2. The final date-blank refinement is being committed separately and must receive its own exact-head CI. Vercel Preview is externally blocked by the 24-hour free daily deployment quota. Once available, test two consecutive income documents on iPhone; keep PR #161 Draft and unmerged until Miguel approves.


**FINAL ÚLTIMO PASO:** Source/test SHA `c84b53aeb7242eeed8dd1897a01960a72522bfdb` passed exact-head CI run `47932494553` (2/2). Draft PR #161 contains only four follow-up files and is stacked on PR #160. Vercel Preview creation for this SHA is blocked by HTTP 402 `api-deployments-free-per-day` (`retryAfter: 86400`); no Preview or physical iPhone two-document test is available yet. Keep both PRs Draft/unmerged and Production untouched until Preview/device verification and Miguel's approval.


### Follow-up 6 — REGISTER prior-day unreconciled balance and editable scanned income (2026-12-07)
- Owner clarified that selected-day production must remain separate from older unreconciled work; existing per-platform trip subtotals and job lists must remain intact.
- Audited the current calculation before changing it: selected-day GROSS/NET and platform groups are derived from `visible`, which is filtered to `tripDateOf(t) === selectedDate`. Scanned income is a separate pending-review inbox and is intentionally not added to trip earnings or MONEY.
- Added a separate **PRIOR-DAY UNRECONCILED** summary for trips dated before the selected day whose reconciliation state is not `ok`. It shows the combined gross amount, number of jobs, and per-platform subtotals. It explicitly states that these older records are excluded from the selected-day total. Existing day totals and per-platform trip groups were not changed.
- Added **EDIT SCAN** to each scanned income record. The correction sheet supports description, amount, date, category, platform, notes, and individual earning line labels/amounts. Saving validates required fields, writes the updated record, reads it back, verifies the exact record, then refreshes the inbox and dispatches the existing update event. A failed save keeps the editor open with an error.
- Corrections mark the platform-income draft as user-reviewed but preserve the inbox status as pending review; editing alone does not approve/post the record to trip earnings or MONEY.
- Regression coverage added to `tests/platform-income.test.ts` for the separate prior-day balance and editable/read-back-verified scan correction flow.
- Branch: `fix/register-pending-balance-edit-scans`, stacked on PR #161's branch. PR #161 remains untouched. No production deployment, merge, payment, live message, database migration, or real-client-data action.
- **Suggestions found but not silently added:** (1) scanned inbox subtotal currently sums all currencies as if they were one currency and formats using the first record's currency; if different currencies are ever scanned, show separate currency subtotals; (2) the current scanner edit form changes line labels and amounts but not line-item kind, document type, or original source transcription; those should be editable only if the owner wants a more extensive correction workflow; (3) add a distinct approve/reconcile action only after defining exactly when a scanned document becomes an official trip earning, to avoid duplicate posting.
- Verification still required: exact-head GitHub Actions CI and a Vercel Preview for this branch, followed by iPhone testing. Keep PR Draft/unmerged and Preview-only.

**ÚLTIMO PASO:** REGISTER now has a prior-day unreconciled gross summary separated from selected-day production, and scanned income entries can be corrected with read-back verification. Confirm exact-head CI, deploy a Preview only, then test an older pending trip, a short/over reconciliation, and editing/saving a scanned record on the iPhone. Do not merge or deploy Production.


### Follow-up 6 verification checkpoint
- PR #162: https://github.com/transittaxmc-create/claris/pull/162 (Draft/open/unmerged), stacked on PR #161.
- First PR build exposed a JSX formatting error in the newly inserted editor; this was corrected in source commit `c8830c903ca87b313d2e2dce47b8d473d1c842f9`.
- Exact-source PR workflow run `47939443125`: synthetic endpoint/security job passed; TypeScript typecheck passed; all 21 TODAY platform-income tests passed, including the new prior-day summary/editor regression. Synthetic Next.js build was still running at this checkpoint; verify its final result before calling CI green.
- Vercel Preview deployment attempted for source SHA `1c9498662f8ef0066cc8e4399e7e0bd9587313d0`; Vercel rejected with HTTP 402 `api-deployments-free-per-day`, retry after 86400 seconds (>100 deployments/day). No CLI fallback session with the linked local source is available. This is an external Vercel team quota/plan gate; do not change billing or settings automatically.
- Current branch includes the source correction at `c8830c903ca87b313d2e2dce47b8d473d1c842f9`; PR #162 remains Draft/unmerged. No Production deploy, merge, real data, payment, or live message.

**ÚLTIMO PASO:** Verify completion of workflow `47939443125` for source SHA `c8830c903ca87b313d2e2dce47b8d473d1c842f9`. Once green, Preview deployment is the only remaining technical gate, blocked for 24 hours by Vercel's >100 deployments/day quota. Ask owner to resolve the Vercel plan/quota gate; then create Preview for the exact latest branch head and test REGISTER prior-day balances plus scan correction on iPhone.
