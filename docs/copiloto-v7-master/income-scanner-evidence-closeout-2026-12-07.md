# Income scanner evidence closeout — 2026-12-07

## Scope
PR #160 — `fix/income-document-type-options` — remains OPEN / DRAFT / UNMERGED.
Repository: `transittaxmc-create/claris`.
Code head immediately before this documentation commit: `28994844b266975d900568fb8eabcb506d7bd5e8`.

## Implemented in this work block
- Corrected platform-income duplicate detection to read the EARNINGS inbox key `claris_platform_income_inbox_v1`, where scanned entries are actually stored. It no longer checks `FINANCE_SCHEDULES_KEY` for existing income screenshots.
- Made the original capture a required condition for scanned platform-income saves. If the private owner-only evidence upload fails or the original file is missing, the scanner stops and does not create the EARNINGS entry.
- Preserved orphan cleanup: if private evidence uploads but the local EARNINGS save fails, the evidence DELETE route is called.
- Added regression assertions for EARNINGS duplicate lookup and evidence-required save behavior.
- Restored scanner and test source line breaks that had been flattened during file updates; retained the selected-category text color.
- Aligned the OpenRouter Settings key URL with the room's canonical key URL.
- Updated stale AI Team security test expectations to match the actual navy sidebar color and the current Amani + 18 provider gates. The tests still assert every provider option and gated form; no security assertions were removed.

## Verification evidence
- GitHub Actions run `47905065678` on earlier code head `31cca2d94f40c5626c22518f9e83e3f40eabb862`: Next.js source build and TODAY platform-income scanner/reconciliation tests passed. The AI Team security job failed on three stale expectations (sidebar color, OpenRouter Settings URL, and 18-versus-19 gate count). The branch now contains targeted corrections for those three assertions; exact-head rerun remains required.
- Vercel Preview for `e760e5ce86437664d1bf0ff7d2d6efb206513fdb` was queued. The latest code head's Vercel status reports the team's build-rate-limit failure; no exact-head Preview is verified.
- Supabase private evidence bucket lookup returned no existing `platform-income/` objects before this repair. No production data was altered and no database migration was applied.

## Remaining gates — do not mark complete until observed
1. Run GitHub Actions on the exact current PR head and resolve every failing job without weakening security tests.
2. Obtain a Vercel Preview built from that exact same SHA after the deployment quota permits it.
3. Run a real owner-session capture test in Copiloto: image received from the phone, AI extraction reviewed, duplicate detection checked against EARNINGS, original archived privately, entry appears in EARNINGS with the image visible.
4. Verify failed evidence upload blocks saving and failed local save removes the orphaned private image.
5. Keep PR #160 Draft. No merge, Production deployment, live customer data, messages, or payments without Miguel's separate approval.

## ÚLTIMO PASO
Current handoff: exact-head CI + exact-head Preview + owner-session capture/archive E2E are still pending. Do not ask Miguel to repeat the upload until the Preview is ready and the capture flow is ready for one controlled test.
