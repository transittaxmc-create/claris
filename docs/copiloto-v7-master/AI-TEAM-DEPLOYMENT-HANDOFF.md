# ÚLTIMO PASO — AI Team / Coordinated conversation

Snapshot date: 2026-12-04

- Repository: transittaxmc-create/claris
- PR: https://github.com/transittaxmc-create/claris/pull/119
- Branch: feat/copiloto-agent-workspace-preview-2026-12-04
- Implementation HEAD before this handoff update: cb98ffe2567cf93ac62ba1746416b31b015f053d
- This documentation update advances the branch; fetch PR #119 again before any exact-HEAD test.
- PR state: Draft; not merged.
- Production: unchanged.

## Confirmed product decision

- Mode is **coordinated only**.
- ChatGPT/OpenAI is pinned as the fixed coordinator; the UI has no free-conversation mode or coordinator selector.
- Miguel can include or remove Dixie/DeepSeek, Claude, Gemini, and Grok with participant switches.
- Selected specialists analyze the same user request in parallel. ChatGPT reconciles their labelled findings and writes the final response in the same thread.
- Amani remains a separate Agent Gateway relay, not a direct provider connection.

## Implemented in branch

- Phone-responsive `/agents` workspace linked from Copiloto AI.
- Topic-scoped thread API, local device fallback, topic notes, participant list, and bounded chronological message history.
- Before provider dispatch, the user message and participant list must be saved to the owner-scoped thread. If Supabase persistence or membership verification fails, no agent receives the message.
- CRM session authentication, owner-scoped RLS, per-topic provider membership checks, and topic-memory context retrieval.
- Scoped provider requests suppress the global Copiloto project brief and account-wide service context.
- Per-agent/per-topic read grants for GitHub file reads, Vercel deployment reads, and Supabase schema reads; server checks owner, thread, participant, grant, enabled state, and explicit read approval.
- External research is off by default, opt-in for the next request, and resets when the topic changes.
- Write/execute operations and general public-web search are not enabled.
- Browser localStorage is a fallback, not encrypted storage.

## Blockers and evidence

1. Supabase migration `20261204200000_agent_threads.sql` is included but **not applied**. Manual database backup and Miguel's explicit approval are required first.
2. Exact current PR HEAD at handoff preparation: `cb98ffe2567cf93ac62ba1746416b31b015f053d`. Re-read the PR for the newest HEAD after this doc commit.
3. GitHub combined status for that HEAD reports Vercel failure due to `upgradeToPro=build-rate-limit`. No GitHub Actions workflow runs or check-runs were returned for that exact HEAD.
4. The last observed Preview was an older commit and failed on escaped-newline syntax in the thread API and workspace component. Those source defects were corrected later, but Vercel has not produced a Preview for the current exact HEAD.
5. Provider adapters, read-grant allow/deny cases, cross-topic isolation, RLS, and iPhone layout still require exact-head end-to-end verification.

## Next actions

- After Vercel build quota reset or plan resolution, create Preview for the latest PR HEAD and inspect logs.
- Fix all exact-head build/type/test errors before considering the Preview ready.
- Back up Supabase manually, obtain Miguel's explicit approval, apply the migration, then verify RLS.
- Test ChatGPT coordination with each configured specialist on iPhone.
- Test that excluded agents cannot call the scoped API and cannot read other topic histories.
- Test each connected-service read grant with no grant, disabled grant, and approved grant.
- Keep PR #119 Draft. Do not merge, deploy Production, modify live data, send customer messages, or initiate payments without separate explicit approval.

Do not claim Preview readiness, migration completion, or production completion without fresh evidence.