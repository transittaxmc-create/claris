# Copiloto V7 — hybrid multi-agent conversation

## Product decision

**Interaction mode: hybrid.** One topic thread is the shared room. ChatGPT is the fixed coordinator; Miguel can include or remove specialist agents with switches. Specialists respond to the same request, and ChatGPT reviews their findings and organizes the conclusion. An optional debate switch runs one additional peer-review round so specialists can critique the other selected agents' findings before ChatGPT synthesizes the result.

Amani remains a separate Agent Gateway relay, not a directly connected provider.

## Thread and topic isolation

- Each thread has its own UUID, topic key, participant list, topic-memory field, and chronological message history.
- The signed-in CRM owner is verified server-side; Supabase RLS limits thread rows and permission records to that owner.
- Provider requests marked as scoped threads do not receive the global project brief.
- Each provider receives only the current thread transcript and its own fixed provider instructions.
- Browser local storage is a device-local fallback, not an encrypted vault. Cloud-saved threads use authenticated Supabase access and owner-scoped RLS.
- Do not combine Transport and Tax context unless Miguel explicitly creates a shared thread and chooses the context.

## External research and connected tools

- Research is opt-in per request; it is off by default.
- The first phase supports server-side read-only context from the configured GitHub repository, Vercel deployment list, and Supabase schema inventory.
- Both the per-request research switch and the server-side service-access setting must be enabled. Missing keys or disabled access must not be represented as successful research.
- General public-web search is not yet connected to the app runtime.
- This phase does not permit GitHub writes, PR creation, Vercel deployment, Supabase data changes, migrations, merges, production release, customer messages, or payments.
- The migration includes a deny-by-default per-agent/per-thread permission table as a foundation. A server-side permission broker and per-action owner approval flow are not yet implemented; do not expose write/execute actions until they are.
- Never expose provider keys, GitHub tokens, Vercel tokens, Supabase service-role credentials, or other secrets to browser code or model context.

## Delivery sequence

1. Keep PR #119 Draft and production untouched.
2. Add the owner-scoped thread and permission schema; migration remains unapplied pending manual backup and explicit DB approval.
3. Deliver the shared hybrid conversation UI, participant switches, topic memory API, and optional debate round.
4. Verify thread isolation, participant exclusion, research opt-in, and service-key denial behavior.
5. Add general public-web research only after selecting and configuring an approved provider.
6. Build the write/execute permission broker and action-specific approvals before offering modifications.
7. Verify exact-head Vercel Preview and CI; no merge or production release without Miguel's explicit approval.

## Current implementation boundary

The hybrid shared conversation UI, fixed ChatGPT coordination, optional peer-review round, owner-scoped thread API, per-thread history, and opt-in read-only connected-service context are implemented in the PR branch. The Supabase migration is included but unapplied. General web search and write/execute actions are not implemented. Do not claim production readiness until exact-head build, provider tests, RLS tests, and mobile testing pass.
