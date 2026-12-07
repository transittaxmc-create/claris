# PR #160 — Income scanner and temporary iPhone capture folder
Date: 2026-12-07

## Current source checkpoint
- Branch: `fix/income-document-type-options`
- HEAD: `ae84281daa29d632c25c93bb6b637b16c8fe638`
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
- Previous checkpoint `27f69b77fe0f10f0b3b3ac44d1f08def46119a7f` had 2/2 GitHub Actions jobs successful. That result predates this continuation and does not certify the current HEAD.
- At the current HEAD, GitHub's combined status reports the Vercel check failed with the free daily deployment rate limit URL (`build-rate-limit`). No new Preview was produced.
- No GitHub Actions workflow run is currently returned for the latest commit SHA; therefore the newly added tests and build have not yet been reported as passing for this HEAD.
- No physical iPhone capture-to-EARNINGS end-to-end test has been performed in this continuation.

## Next gates
1. Obtain a fresh GitHub Actions run for the exact current HEAD and fix any failures.
2. After Vercel's daily quota resets or the owner resolves the quota, create a Preview for this exact HEAD only; do not merge or deploy Production.
3. Test on the owner's iPhone: capture → inbox → Income AI extraction → inspect every extracted field and line item → save → private evidence archive → EARNINGS inbox evidence display.
4. Record the physical result and any corrections here and in the PR conversation before calling the work complete.

## Handoff
**ÚLTIMO PASO:** The implementation checkpoint is committed to PR #160 at `ba3878ade5b3e31f992f91df7df6b0dd483c274e` (documentation follow-up may advance HEAD). The income routing fix and local temporary folder are coded; exact-HEAD CI, Preview, and physical iPhone verification remain open. Keep PR Draft and unmerged.
