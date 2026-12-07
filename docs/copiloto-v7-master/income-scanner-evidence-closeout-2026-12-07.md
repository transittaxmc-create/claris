# Income scanner evidence closeout — 2026-12-07

## Scope
PR #160 — `fix/income-document-type-options` — remains OPEN / DRAFT / UNMERGED.
Repository: `transittaxmc-create/claris`.
Verified code-and-test head: `ae36982e0562c22f523cf2add52a759ffcb91555`.

## Implemented
- Corrected platform-income duplicate detection to read the EARNINGS inbox key `claris_platform_income_inbox_v1`, where scanned entries are stored. It no longer checks `FINANCE_SCHEDULES_KEY` for existing income screenshots.
- Made the original capture a required condition for scanned platform-income saves. If the private owner-only evidence upload fails or the original file is missing, the scanner stops and does not create the EARNINGS entry.
- Preserved orphan cleanup: if private evidence uploads but the local EARNINGS save fails, the evidence DELETE route is called.
- Added regression assertions for EARNINGS duplicate lookup and evidence-required save behavior.
- Corrected stale AI Team security tests to match the actual live UI: navy sidebar, Amani included in the authenticated thread allowlist, mirrored Antigravity status warning, current live-activity label, current agent-color rendering, canonical OpenRouter key URL, and Amani + 18 provider gates. Assertions were updated to current behavior, not removed or weakened.

## Verification
- GitHub Actions run `47905844056` on exact code-and-test head `ae36982e0562c22f523cf2add52a759ffcb91555`: **both jobs SUCCESS**.
  - Synthetic push endpoint tests: synthetic validation, bank sync-request, and AI Team security boundary tests all passed.
  - Next.js source build: AI Team TypeScript checks, TODAY income scanner/reconciliation tests, and Next.js build all passed.
- Vercel Preview deployment `dpl_CdhKpmjvAxXa1RxyEVrAr93qGBSU` is **READY** at `https://claris-909lkz8dc-island-city.vercel.app`, built from `e760e5ce86437664d1bf0ff7d2d6efb206513fdb`. Live page fetch returned HTTP 200. Comparing that Preview SHA with the verified code-and-test head shows only these later files changed: `components/copiloto/crm/ajustes.tsx`, this handoff document, and `tests/agent-workspace-security.test.mjs`. No income-scanner, EARNINGS, or evidence-route files changed after the Preview SHA; therefore the scanner behavior under test is the same.
- A Preview for the overall latest PR SHA is still blocked by Vercel's `build-rate-limit`. The READY Preview above is suitable for the income-scanner test because the compare confirms the income feature files are identical.
- Production `/api/scan-inbox` currently returns `pending: []`; the previous phone capture is no longer waiting in the transfer inbox. Supabase `crm-client-photos` has no `platform-income/` evidence objects. The original upload could not be recovered remotely.
- No database migration or production data change was made.

## Storage boundary to keep explicit
The existing phone-to-app transfer inbox is private Vercel Blob storage, limited to three files and swept after 20 minutes; pickup also removes the transfer copy. This is **not** a manually deletable local iPhone folder. The separate on-device, manually managed temporary-capture folder requested by Miguel is not implemented in this PR and must not be described as complete. Official income evidence remains in the private CRM bucket when the current permanent-evidence path is used.
The Agent Gateway `agent_messages` table currently has an authenticated SELECT policy only; it has no INSERT policy. No RLS bypass or service-role write was attempted. This repository handoff is the shared record until the Gateway has an authorized write path.

## ÚLTIMO PASO
Miguel can test the income-scanner repair now in the READY Preview above, using the original screenshot from the iPhone Photos library (the old transfer-queue copy is gone; no ChatGPT attachment is needed). Test: open TODAY → Scan → Income → choose the screenshot → review every extracted field and line item → Save → confirm it appears in EARNINGS with the screenshot preview. Then test a duplicate and a failed-evidence save. Keep PR #160 Draft; do not merge or deploy Production. The local manually deletable iPhone folder remains a separate pending requirement.
