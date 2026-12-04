# Copiloto V7 — coordinated multi-agent conversation

## Product decision

**Interaction mode: coordinated.** One topic thread is the shared room. ChatGPT is always included as the fixed coordinator. Miguel can include or remove specialist agents with switches. Selected specialists analyze the same user request in parallel; ChatGPT reviews their labelled findings, reconciles agreement and disagreement, and publishes one organized conclusion in the same timeline.

Amani remains a separate Agent Gateway relay, not a directly connected provider.

## Thread and topic isolation

- Each thread has its own UUID, topic key, participant list, topic-memory field, and chronological message history.
- The signed-in CRM owner is verified server-side; Supabase RLS limits thread rows and permission records to that owner.
- Scoped provider requests must include a valid thread ID, and the requested provider must be a participant in that thread.
- Provider requests marked as scoped threads do not receive the global project brief or account-wide service context by default.
- Each provider receives only the current thread transcript and its own fixed provider instructions. The coordinator receives the current transcript plus the selected agents' clearly labelled findings.
- Browser local storage is a device-local fallback, not an encrypted vault. Cloud-saved threads use authenticated Supabase access and owner-scoped RLS.
- Do not combine Transport and Tax context unless Miguel explicitly creates a shared thread and chooses the context.

## External research and connected tools

- General public-web search is not yet connected to the app runtime.
- Read-only GitHub, Vercel, and Supabase service context is available server-side only when the service-access setting is enabled, a matching per-agent/per-thread read grant is enabled, and the request explicitly opts into research.
- The coordinated chat UI currently keeps external research disabled until its per-agent permission controls are surfaced and verified. Do not imply a provider has researched a connected service when no live context was returned.
- The permission API currently accepts read-only grants for GitHub file reads, Vercel deployment reads, and Supabase schema reads. The service-context broker verifies the current owner, thread, agent grant, enabled state, and explicit read approval.
- No GitHub writes, PR creation, Vercel deployment, Supabase data changes, migrations, merges, production release, customer messages, or payments are available through this workspace.
- The schema reserves write/execute levels as a future foundation, but the permission API does not grant them. Do not expose write/execute actions until a separate broker and action-specific owner approval flow are implemented.
- Never expose provider keys, GitHub tokens, Vercel tokens, Supabase service-role credentials, or other secrets to browser code or model context.

## Delivery sequence

1. Keep PR #119 Draft and production untouched.
2. Add the owner-scoped thread and permission schema; migrations remain unapplied pending manual backup and explicit DB approval.
3. Deliver the coordinated conversation UI, participant switches, topic memory API, and server-side membership enforcement.
4. Verify thread isolation, participant exclusion, provider routing, read-grant enforcement, and service-key denial behavior.
5. Surface per-agent/per-thread read permission controls and connect them to the read-only service broker.
6. Add general public-web research only after selecting and configuring an approved provider.
7. Build the write/execute permission broker and action-specific approvals before offering modifications.
8. Verify exact-head Vercel Preview, CI, provider tests, RLS tests, and mobile behavior; no merge or production release without Miguel's explicit approval.

## Current implementation boundary

The coordinated shared-thread UI, fixed ChatGPT coordinator, parallel specialist responses, owner-scoped thread API, per-thread history, server-side thread membership checks, and read-only permission foundation are in the PR branch. The Supabase migrations are included but unapplied. The current UI does not yet expose connected-service research or write/execute controls. Do not claim production readiness until exact-head build, provider tests, RLS tests, and mobile testing pass.