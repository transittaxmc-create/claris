# Copiloto V7 — coordinated multi-agent conversation

## Product decision

**Interaction model: owner-selectable coordinated or free conversation.** One topic thread is the shared room and one chronological timeline. Miguel can switch modes at any time and assign a coordinator for that topic. In coordinated mode, selected specialists analyze the same request in parallel and the assigned coordinator synthesizes their findings. In free mode, selected agents respond sequentially to the evolving conversation; Miguel directs the discussion, or may assign any configured agent (including ChatGPT) to coordinate. No provider is permanently hard-coded as coordinator.

Amani remains a separate Agent Gateway relay, not a directly connected provider.

## Thread and topic isolation

- Each thread has its own UUID, topic key, participant list, owner-selected mode/coordinator, topic-memory metadata, chronological messages, workspace activity entries, and an automatic final session report.
- The timeline shows user messages, attributed agent replies, activity states (started/completed/failed), and the final report in one continuous chat-like flow. Activity entries are scoped to the thread and persisted with its messages.
- The signed-in CRM owner is verified server-side; Supabase RLS limits thread rows and permission records to that owner.
- Scoped provider requests require a valid thread ID, verify thread ownership, and require the requested provider to be in that thread's participant list.
- The global project brief and account-wide service context are suppressed by default for scoped provider requests.
- Each specialist receives only the current topic transcript. ChatGPT receives that transcript plus the specialists' clearly labelled findings for synthesis.
- Before provider dispatch, the UI attempts to create or update the authenticated owner's cloud topic. If cloud persistence is unavailable, it explicitly enters local-only test mode and permits provider testing with the signed-in owner's browser transcript only. The UI warns that localStorage is not encrypted and that the transcript will not be archived or synced across devices. Use synthetic prompts only in this mode.
- Each assigned provider receives only the current thread transcript, including relevant prior participant messages and activity records. Newly assigned participants load the same saved thread before contributing.
- Browser local storage is a device-local fallback, not an encrypted vault. Cloud-saved threads use authenticated Supabase access and owner-scoped RLS. Local-only fallback does not read cloud history, load external service context, or provide archive/cross-device recovery.
- Do not combine Transport and Tax context unless Miguel explicitly creates a shared thread and chooses the context.

## External research and connected tools

- The workspace exposes per-agent, per-topic read switches for GitHub file reads, Vercel deployment reads, and Supabase schema reads.
- External research is off by default. It requires the separate server-side service-access setting, a configured service key, an enabled read grant for the specific agent and topic, and the user's research switch for that request.
- The server-side broker verifies the authenticated owner, thread ownership, current participant membership, enabled read grant, and explicit approval before adding live read-only context.
- General public-web search is not connected to the app runtime.
- No GitHub writes, PR creation, Vercel deployments, Supabase data changes, migrations, merges, production release, customer messages, or payments are enabled from agent chat. The activity timeline must distinguish read-only research from proposed changes and from completed, server-verified actions. No event may claim a change occurred without a connected tool result.
- The schema reserves write/execute levels as a future foundation, but the permission API only accepts read grants. Do not expose write/execute actions until a separate broker and action-specific owner approval flow are implemented.
- Never expose provider keys, GitHub tokens, Vercel tokens, Supabase service-role credentials, or other secrets to browser code or model context.

## Delivery and release gates

- PR #119 remains Draft. No merge or production deployment.
- Supabase migration `20261204200000_agent_threads.sql` is included but unapplied. It requires the manual backup and explicit database approval before execution.
- The last Vercel Preview observed was an older commit that failed on literal escaped-newline syntax in the thread API and workspace component. Those source defects were corrected in later commits.
- Vercel currently reports a Free-plan build-rate limit for the current branch. No Preview for the current exact HEAD has been produced; the old Preview URL is not evidence of the latest code.
- No GitHub Actions workflow runs were returned for the current HEAD. Exact-head build and Preview are not verified.
- Production remains unchanged.

## Remaining work

1. Wait for the Vercel build quota to reset or resolve the plan limit, then create a Preview for the exact PR HEAD.
2. Fix any further build/test errors from that exact-head build.
3. Test the coordinated UI and every configured provider on iPhone.
4. Test that unselected agents are rejected server-side and cannot read another topic's history.
5. Test read-grant denial and allow behavior for each connected service. The source-level regression suite (`pnpm test:ai-team`) checks that authentication, owner scoping, participant checks, read-only allowlists and RLS guardrails remain present; it is not a substitute for live negative/positive API and RLS tests.
6. Back up the CRM database manually and obtain Miguel's explicit approval before applying the migration.
7. Add public-web research only after selecting and configuring an approved provider.
8. Keep PR Draft until exact-head CI, Preview, provider tests, timeline persistence, and RLS/isolation tests are green and Miguel approves. No production action without separate explicit approval.