# Copiloto V7 — AI Team deployment handoff

**PR:** https://github.com/transittaxmc-create/claris/pull/119  
**Branch:** `feat/copiloto-agent-workspace-preview-2026-12-04`  
**Last reviewed HEAD:** `e92337215e54b2ecc8fb94ef32e8eb6461978c0a`  
**PR state:** Draft — do not merge.

## Confirmed interaction model

Miguel selected **coordinated mode**. ChatGPT is the fixed coordinator and cannot be switched off or replaced. Dixie/DeepSeek, Claude, Gemini, and Grok are optional specialist participants. Specialists receive the same topic transcript independently; ChatGPT receives their findings and returns the coordinated synthesis in the same chat. Free-form agent debate is not part of the selected design.

## Implemented in this workstream

- Phone-responsive /agents workspace and link from the existing Copiloto AI screen.
- One thread ID per topic, participant list, topic notes, and message history.
- CRM-authenticated thread API with owner-scoped RLS migration.
- Per-agent, per-topic read permission records for GitHub file reads, Vercel deployment status, and Supabase schema inspection.
- One-request external research switch. Research requires the global server-side service switch plus a read grant for the requesting agent in this topic.
- Provider requests are scoped to the active topic. Cloud mode checks owner and participant membership. Local-only mode sends only the transcript and notes supplied by the signed-in browser and does not load cloud memory or external tool context.
- Browser speech input/output is opt-in; audio is not stored.
- Amani is represented as a Gateway relay only, not a fabricated direct provider.

## Security boundaries

- The migration is included but **not applied**. Manual backup and explicit approval are required before applying it.
- Local fallback uses browser localStorage and is not encrypted by localStorage itself. Do not use real tax/client records or secrets in local-only mode.
- Current external research is read-only and limited to GitHub file reads, Vercel deployment status, and Supabase schema/table listing. General public-web search is not connected.
- Permission API exposes read grants only. File writes, PR creation, merges, Preview/Production deployment actions, migrations, customer messages, and payment actions are not enabled.
- Provider APIs receive only the current topic transcript/notes supplied for that turn. Providers may have their own data retention policies; Copiloto cannot guarantee their independent retention behavior.

## Verification state

- GitHub PR remains Draft.
- The previous Vercel Preview failed on an older commit with malformed escaped newline syntax. The affected source locations were corrected afterward.
- Vercel now reports the team's build-rate limit for Preview builds. No Preview READY deployment has been verified for the reviewed HEAD.
- GitHub workflow runs were not returned for the reviewed HEAD; exact-head CI/build remains unverified.
- The Supabase migration has not been run.
- No production branch, production deployment, live customer message, real payment, or real customer data was changed.

## Next actions

1. Wait for Vercel build quota to reset or resolve the plan-level build limit; then obtain a Preview for the exact latest HEAD.
2. Confirm exact-head build and CI are green.
3. Test /agents on iPhone: coordinator always present, participant switches, independent specialist results, ChatGPT synthesis, topic history isolation, local-only fallback, per-agent read grant denial/allow behavior, and research reset after one turn.
4. Review the SQL migration and RLS policies. Only after manual backup and Miguel's explicit approval, apply the migration.
5. Keep PR #119 Draft until Miguel reviews the Preview and approves any next release gate.