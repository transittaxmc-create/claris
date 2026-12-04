# Copiloto V7 — multi-agent conversation design

## Product decision

**Interaction mode: free conversation.** This supersedes the earlier coordinated-mode selection.

A single topic thread is the shared room. The owner can include or remove provider agents from that thread. Included agents may answer the owner and reply to other agents directly in the same chronological timeline. There is no mandatory coordinator that rewrites, filters, or serializes the discussion. The UI must label every entry with its speaker and provider.

## Thread and topic isolation

- Each thread has its own `topic_key`, participant list, messages, and `topic_memory`.
- A provider request receives only the current thread's messages and that thread's memory, plus the provider's own system instructions.
- The server must verify the signed-in CRM owner and thread ownership before reading or writing thread data.
- An agent must not be able to enumerate or retrieve another thread, even when the same user owns both threads.
- Do not merge Transport and Tax memories or histories unless the owner explicitly creates a shared thread and chooses those participants/context.
- Local-only memory and cloud-synced thread memory must be distinct, clearly labeled choices. Browser local storage is not a secure vault; do not describe it as encryption or as protection against a compromised device/browser.

## External research and connected tools

- External research is opt-in per request; no silent browsing or repository/app inspection.
- Tool permissions are scoped to a thread and agent, with a deny-by-default setting.
- Initial permission keys are limited to web search, GitHub read/create-PR/write-file, Vercel Preview deployment, and Supabase schema read/apply-migration.
- Read permission may be enabled independently. Write and execute permissions must always require a separate owner approval for each action; the schema prevents disabling that approval requirement.
- Provider prompts are not authorization. All tool calls must pass through a server-side broker that checks user, thread, agent, tool, enabled permission, and action-specific approval. Never expose provider keys, GitHub tokens, Vercel tokens, Supabase service-role credentials, or other secrets to browser code or model context.
- Production deployment, merge, live customer messaging, real payments, and production database changes remain blocked without explicit owner approval and the existing release gates.

## Delivery sequence

1. Keep PR #119 Draft and preserve the existing provider workspace.
2. Add thread/message/permission schema with owner RLS; migration remains unapplied pending manual backup and explicit DB approval.
3. Implement thread APIs with owner checks and bounded payloads.
4. Implement the free-conversation timeline, participant switches, per-thread memory controls, and explicit external-research toggle.
5. Implement the server-side tool broker and approval/audit path before exposing any write or execute action.
6. Test thread isolation, participant exclusion, permission denial, approval enforcement, secret redaction, and mobile layout.
7. Verify exact-head CI and Vercel Preview. No merge or production release without explicit approval.

## Current implementation boundary

The existing PR #119 workspace is still single-agent and stores history by provider. This migration is foundational only: it does not by itself implement the shared UI, broker, or agent-to-agent dispatch. Do not claim multi-agent free conversation is complete until those pieces and the security tests pass.
