# Copiloto V7 — AI Team deployment handoff

**PR:** https://github.com/transittaxmc-create/claris/pull/119  
**Branch:** `feat/copiloto-agent-workspace-preview-2026-12-04`  
**Last reviewed HEAD:** see the current `head_sha` on PR #119; this handoff is updated with the same workstream.  
**PR state:** Draft — not merged.

## Confirmed interaction model

Both modes are supported. In **coordinated mode**, Miguel can assign ChatGPT or any configured specialist as coordinator; the other selected agents contribute independent findings before the coordinator synthesizes them. In **free conversation mode**, agents respond in sequence to the evolving shared topic transcript, and Miguel may direct the team without a coordinator. A single configured agent can also be selected for a focused one-agent test.

## Implemented in this workstream

- Full-height, wider /agents workspace with a larger conversation canvas, wider reading column, larger message bubbles and composer; the change is scoped to the AI Team page only.
- One thread ID per topic, participant list, topic notes, and message history.
- Live in-page activity events and serialized cloud timeline updates as agents start, return results, and complete; provider response text appears when each provider call completes (not token-by-token streaming).
- Local-only test fallback: if cloud topic storage is unavailable, authenticated users can still test configured providers using the current browser transcript. The page clearly warns that localStorage is not encrypted and that cloud archive is unavailable. Do not use real client, tax, payment or other sensitive data in this mode.
- CRM-authenticated thread API with owner-scoped RLS migration.
- Per-agent, per-topic read permission records for GitHub file reads, Vercel deployment status, and Supabase schema inspection.
- One-request external research switch. Research requires the global server-side service switch plus a read grant for the requesting agent in this topic.
- Provider requests are scoped to the active topic. Cloud mode checks owner and participant membership. Local-only mode sends only the transcript and notes supplied by the signed-in browser and does not load cloud memory or external tool context.
- Browser speech input/output is opt-in; audio is not stored.
- Amani is represented as a Gateway relay only, not a fabricated direct provider.

## Security boundaries

- The migration is included but **not applied**. Manual backup and separate explicit approval are required before applying it.
- Local-only mode uses browser localStorage, which is not encrypted by localStorage itself. It permits provider testing but does not provide cross-device sync or cloud archive. Do not use real tax/client records, payment data or secrets in this mode.
- Current external research is read-only and limited to GitHub file reads, Vercel deployment status, and Supabase schema/table listing. General public-web search is not connected.
- Permission API exposes read grants only. File writes, PR creation, merges, Preview/Production deployment actions, migrations, customer messages, and payment actions are not enabled.
- Provider APIs receive only the current topic transcript/notes supplied for that turn. Providers may have their own data retention policies; Copiloto cannot guarantee their independent retention behavior.

## Verification state

- GitHub PR remains Draft.
- The previous Vercel Preview failed on an older commit with malformed escaped newline syntax. The affected source locations were corrected afterward.
- The latest checked commit status reports Vercel `failure` with the build-rate-limit upgrade link. No exact-head Preview READY deployment has been verified.
- Vercel deployment history is accessible with the correct team/project scope. The most recent deployment available at review time was for an earlier commit (`0716333`) and failed at `agent-workspace.tsx:633` with a JSX expression syntax error. The later branch commit `e177ab0` corrected that expression, but no deployment exists for the corrected HEAD yet.
- A manual Preview deployment request for the corrected HEAD was blocked by Vercel HTTP 402: the Hobby team exceeded 100 API deployments in the daily window; Vercel specified a 24-hour retry period. The CLI fallback could not be used because the previous sandbox snapshot was unavailable.
- The existing GitHub Actions workflow now includes the AI Team page, APIs, service broker, migration, docs and regression-test paths. It runs the AI Team source-level security regression suite plus the Next.js source build. The first new run exposed and fixed a missing-pnpm invocation in the Node-only test job. Last fully verified exact HEAD: `c0aa3d9a833c5452ce546a05e15a461bc4eec861`; AI Team regression tests, existing CRM synthetic tests, bank-sync tests, and the Next.js source build all passed. Always re-check the current PR HEAD because later documentation-only commits also trigger a new run.
- The Supabase migration has not been run. Cloud history/archive remains blocked until the migration is reviewed, manually backed up and separately approved.
- No production branch, production deployment, live customer message, real payment, or real customer data was changed.

## Next actions

1. Confirm the GitHub Actions suite is green for the current PR HEAD (the last fully verified HEAD is `c0aa3d9a833c5452ce546a05e15a461bc4eec861`); repair any failure and repeat on the new exact HEAD.
2. Resolve the Vercel build-rate limit and obtain a Preview for the exact latest HEAD; verify the deployment is READY before calling the UI tested.
3. Test /agents on iPhone and desktop: coordinated mode with a swappable coordinator, free mode with and without a coordinator, one-agent tests, agent response attribution, timeline ordering, archive recovery, topic isolation, and read-grant denial/allow behavior.
4. Review the SQL migration and RLS policies. Only after manual backup and Miguel's separate explicit approval, apply the migration and verify cloud history/archive.
5. Keep PR #119 Draft until exact-head CI/Preview are green and Miguel approves the release gate. Production is not published by this workstream yet.