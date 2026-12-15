import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const route = readFileSync("app/api/agents/health/route.ts", "utf8")
const workspace = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")

test("health endpoint probes the non-OpenAI provider protocols used by Sala", () => {
  for (const provider of ["gemini", "anthropic", "cohere", "cloudflare", "antigravity"]) {
    assert.match(route, new RegExp('provider === "' + provider + '"'))
  }
  assert.match(route, /getCloudflareCredentials\(\)/)
  assert.match(route, /ANTIGRAVITY_INTERACTIONS_ENDPOINT/)
})

test("OpenAI-compatible health probes require a non-empty model reply, not only HTTP 200", () => {
  assert.match(route, /const reply = d\?\.choices\?\.\[0\]\?\.message\?\.content/)
  assert.match(route, /const ok = r\.ok && typeof reply === "string" && !!reply\.trim\(\)/)
})

test("health probes remain owner-authenticated and require the agent to be active", () => {
  assert.ok(route.indexOf("supabase.auth.getClaims()") < route.indexOf("if (body.active !== true)"))
  assert.match(route, /reason: "not_active"/)
})

test("Sala displays the explicit Gateway state when a provider is not directly probeable", () => {
  assert.match(workspace, /typeof d\.state === "string" \? d\.state : "Not available — not tested"/)
  assert.match(workspace, /AbortSignal\.timeout\(28000\)/)
})
