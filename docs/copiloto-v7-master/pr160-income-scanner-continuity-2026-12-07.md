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
