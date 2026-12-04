# Copiloto V7 — hybrid multi-agent conversation

## Product decision

**Current mode: coordinated hybrid foundation.** One topic thread is the shared room. Miguel can include or remove specialist agents with switches. Selected specialists receive the current topic transcript; ChatGPT coordinates their findings into one answer. A direct peer-debate round is planned but is not yet implemented.

Amani remains a separate Agent Gateway relay, not a directly connected provider.

## Thread and topic isolation

- Each thread has its own UUID, topic key, participant list, topic-memory field, and chronological messages.
- The signed-in CRM owner is verified server-side; Supabase RLS limits thread rows and permission records to that owner.
- Scoped provider requests verify that the signed-in owner owns the thread and that the requested provider is included in its participant list.
- The global project brief is suppressed for scoped provider requests. The UI supplies only the active topic transcript.
- The thread API stores bounded messages and a bounded topic-memory note. Browser local storage is a device-local fallback, not an encrypted vault.
- Do not combine Transport and Tax context unless Miguel explicitly creates a shared thread and chooses the context.

## External research and connected tools

- The migration defines per-agent/per-thread tool grants, disabled by default.
- A permission API supports owner-controlled read grants for GitHub file reads, Vercel deployment reads, and Supabase schema reads.
- The server-side service context checks the signed-in owner, thread ownership, per-agent grant, and the separate server-side service-access switch before performing a read.
- The chat UI still keeps external tools disabled pending full permission-control UI and end-to-end verification. Do not claim research is available from the visible chat yet.
- General public-web search is not connected to the app runtime.
- No GitHub writes, PR creation, Vercel deployments, Supabase data changes, migrations, merges, production release, customer messages, or payments are enabled from agent chat.
- Write/execute permissions require a future server-side broker and action-specific owner approval; the schema alone is not authorization to execute.

## Delivery and release gates

- PR #119 remains Draft. No merge or production deployment.
- Supabase migration 20261204200000_agent_threads.sql is included but unapplied. It requires the manual backup and explicit database approval already established for Copiloto.
- The previous Vercel Preview build failed on escaped-newline syntax errors in the thread API and workspace component. Those exact source defects were corrected in later branch commits.
- A new Vercel deployment attempt is currently blocked by the team's Free-plan deployment quota: HTTP 402 api-deployments-free-per-day, retry after 24 hours. No Preview exists for the latest HEAD yet.
- No GitHub Actions workflow runs were returned for the latest HEAD. The Vercel status is failure due to quota; exact-head build is not verified.
- Production remains unchanged.

## Remaining work

1. Resolve the Vercel deployment quota (wait for reset or Miguel resolves the plan requirement).
2. Run a fresh Preview build on the exact PR HEAD and fix every new build/test error.
3. Test the /agents UI on iPhone and verify all configured providers.
4. Back up the CRM database manually and obtain Miguel's explicit approval before applying the migration.
5. Finish the per-agent permission controls in the UI and test grant denial/allow behavior for GitHub, Vercel, and Supabase.
6. Add public-web research only after selecting and configuring an approved provider.
7. Implement the peer-debate round and write/execute broker only after the read-only phase is verified.
8. Keep PR Draft until exact-head CI and Preview are green and Miguel approves. No production action without separate explicit approval.
