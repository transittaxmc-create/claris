# ÚLTIMO PASO — AI Team / Coordinated conversation

Snapshot date: 2026-12-04

- Repository: transittaxmc-create/claris
- PR: https://github.com/transittaxmc-create/claris/pull/119
- Branch: feat/copiloto-agent-workspace-preview-2026-12-04
- Current implementation HEAD at handoff preparation: ef2098497937a61a72fd69ee877f11a77a050a1e
- Always re-read PR #119 for the newest exact HEAD before CI or Preview verification; this handoff commit itself may advance the branch.
- PR state: Draft; not merged.
- Production: unchanged.

## User's confirmed product decision

- Mode: **coordinated** only.
- ChatGPT/OpenAI is pinned as the fixed coordinator.
- Miguel can switch Dixie/DeepSeek, Claude/Anthropic, Gemini, and Grok into or out of the current topic.
- Selected specialists analyze the same user request in parallel. ChatGPT reviews their labelled findings and returns the coordinated conclusion in the same transcript.
- No free-conversation mode or peer-debate mode is part of the confirmed scope.
- Amani remains a separate Agent Gateway relay, not a direct provider connection.

## Implemented in branch

- Dedicated phone-responsive `/agents` workspace linked from Copiloto AI.
- Fixed ChatGPT coordinator and specialist participant switches.
- One topic thread with participant list, topic notes, chronological messages, and local device fallback.
- User-owned thread API with bounded messages, CRM authentication, RLS migration, and server-side provider membership checks.
- Topic notes are stored with the thread and passed only to providers in that topic.
- Scoped provider requests suppress the global project brief and account-wide service context.
- Per-agent, per-topic read permission controls for GitHub file reads, Vercel deployment reads, and Supabase schema reads.
- External research is opt-in for the next request, resets when the topic changes, and requires the server-side service-access switch plus an approved read grant for that agent and topic.
- Server-side service credentials are not exposed to browser code or provider messages.
- Write/execute permissions and public-web search are not enabled.
- Local browser storage is a fallback, not encrypted storage.

## Exact blockers and verification

1. Supabase migration `20261204200000_agent_threads.sql` is not applied. Manual database backup and Miguel's explicit approval are required first.
2. Vercel reports the team's Free-plan build-rate limit (`upgradeToPro=build-rate-limit`). The last observed Preview was an older commit and failed on escaped-newline syntax in the thread API and workspace component. Those source defects were corrected in later commits, but no Preview for the current exact HEAD has been produced.
3. GitHub combined status for current HEAD reports Vercel failure due to the build-rate limit. No GitHub Actions workflow runs or check-runs were returned for current HEAD. Do not report CI or Preview green.
4. Provider dispatch is intentionally blocked when the thread cannot first be persisted and verified server-side.
5. Read-only grant denial/allow behavior, all provider adapters, iPhone layout, and complete RLS isolation still require exact-head end-to-end tests.

## Next actions

- After Vercel quota reset or plan resolution, trigger Preview for the exact latest PR HEAD and inspect build logs.
- Fix any build/type/test errors and repeat until the exact HEAD is green.
- Back up Supabase manually, obtain explicit approval, then apply the migration and verify RLS policies.
- Test that excluded agents are rejected server-side and cannot access other topics.
- Test each read-only tool grant, including no grant, disabled grant, and approved grant cases.
- Test ChatGPT coordination plus each configured specialist on iPhone.
- Keep PR #119 Draft. Do not merge, deploy Production, modify live data, send customer messages, or initiate payments without separate explicit approval.

Do not claim the Preview is ready, the migration ran, or the multi-agent feature is production-complete without fresh evidence.