import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const workspace = readFileSync(new URL("../components/copiloto/agent-workspace.tsx", import.meta.url), "utf8")

test("Sala MASTER refuses to report success until roster save and server readback pass", () => {
  assert.match(workspace, /rosterSaved = await saveCloud/)
  assert.match(workspace, /if \(!rosterSaved\) throw new Error\("roster_save"\)/)
  assert.match(workspace, /serviceMatches = serviceCheck\.ok && verifiedServices\?\.accessEnabled === enabled/)
  assert.match(workspace, /if \(!serviceMatches \|\| !fullMatches \|\| !rosterSaved\) throw new Error\("readback_mismatch"\)/)
  assert.match(workspace, /Master ON verified:/)
  assert.match(workspace, /Master OFF verified:/)
})

test("FULL indicator accepts only a complete current grant set or the complete canonical server bundle", () => {
  assert.match(workspace, /FULL_TOOLS\.every/)
  assert.match(workspace, /LEGACY_FULL_TOOLS\.every/)
  assert.match(workspace, /const isFull = \(id: ProviderId\) => FULL_TOOLS\.every/)
  assert.match(workspace, /canonicalFullTools = \["github\.write", "github\.read", "vercel\.deployments\.read", "supabase\.schema\.read"\]/)
})

test("agent probe reports the entire 21-agent roster and distinguishes inactive or unconfigured agents", () => {
  assert.match(workspace, /const targets = AGENTS\.map\(\(agent\) => agent\.id\)/)
  assert.match(workspace, /ACTIVATE is OFF/)
  assert.match(workspace, /provider key not configured/)
  assert.match(workspace, /Gateway — awaiting signed acknowledgement in this thread/)
})

test("ACTIVATE rolls back the visible roster when cloud persistence fails", () => {
  assert.match(workspace, /if \(!saved\) \{[\s\S]*?participantsRef\.current = roster[\s\S]*?setParticipants\(roster\)[\s\S]*?switch was reverted/)
  assert.doesNotMatch(workspace, /cloud did not confirm yet; it will save with the next message/)
})
