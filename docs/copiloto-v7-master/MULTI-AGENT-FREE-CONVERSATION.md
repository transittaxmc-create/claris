# Copiloto V7 — coordinated multi-agent conversation

## Confirmed product decision

**Interaction mode: coordinated. ChatGPT is the fixed coordinator.**

A single topic thread is the shared room. The owner can include or remove specialist providers (Dixie/DeepSeek, Claude, Gemini, and Grok) with switches. Each selected specialist receives the same current topic transcript for an independent analysis. ChatGPT then receives the labelled specialist findings and returns one coordinated synthesis in the same conversation. Specialists do not receive one another's responses as instructions and do not conduct free-form peer debate.

## Thread and topic isolation

- Each thread has its own UUID, participant list, messages, and topic-memory record.
- A provider request receives only the current thread's transcript and its provider-specific system instructions.
- The global Copiloto project brief is suppressed for scoped topic requests.
- Cloud thread reads and writes use the signed-in CRM session and owner RLS. The server checks thread ownership before tool-context lookups.
- An agent must not enumerate or retrieve another topic, even when the same user owns both.
- Transport and Tax histories are not merged unless the owner deliberately creates a shared topic and selects the participants.
- Local fallback uses browser localStorage. It is not encrypted by localStorage itself and must not be described as a secure vault. Cloud sync requires the reviewed Supabase migration.

## External research and tool permissions

- External research is opt-in for one request and resets after the turn.
- A separate per-thread, per-agent read grant is required for each connected service.
- Currently supported server-side read-only context: GitHub file reads, Vercel deployment status, and Supabase schema/table listing. General public-web search is not yet connected.
- Server-side service-key access must also be enabled. Secrets remain on the server and are never sent to browser code or model context.
- The permission API currently exposes read grants only. Write/execute grants, commits, file writes, PR creation, Preview deployment actions, migration execution, production deployment, merge, customer messaging, and payment actions remain unavailable from this chat.
- The database schema reserves future tool permission categories. A server-side broker and per-action owner approval are required before any write or execute capability is enabled.

## Delivery and release gates

1. Keep PR #119 Draft.
2. Fix all build and type errors against the exact PR HEAD.
3. Verify topic isolation, participant exclusion, owner RLS, per-agent permission denial, and mobile controls.
4. Apply the Supabase migration only after manual backup and explicit owner approval.
5. Verify Vercel Preview is READY for the exact HEAD and test it on iPhone.
6. No merge, Production deploy, real client data, live messages, or real payments without explicit approval.

## Current implementation boundary

The coordinated chat flow, per-topic thread API, owner-scoped RLS migration, and read-permission plumbing are under review in PR #119. The Preview has not yet been verified for the current HEAD. External research is limited to the listed read-only service context; public web search and write/execute tool actions are not implemented.
