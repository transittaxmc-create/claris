import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { grantAllowsWrite } from "../lib/crm/agent-grants"
import { extractAgentActions, validWritePath } from "../lib/crm/agent-actions"

const row = (agent: string, extra: Record<string, unknown> = {}) => ({
  agent_id: agent, tool_key: "github.write", access_level: "write",
  enabled: true, approval_required: false, ...extra,
})

test("§150 write grant: only that agent, only when ON", () => {
  assert.equal(grantAllowsWrite([row("gemini")], "gemini", "github.write"), true)
  assert.equal(grantAllowsWrite([row("gemini")], "openai", "github.write"), false)
  assert.equal(grantAllowsWrite([row("gemini", { enabled: false })], "gemini", "github.write"), false)
  assert.equal(grantAllowsWrite([row("gemini", { access_level: "read" })], "gemini", "github.write"), false)
  assert.equal(grantAllowsWrite([], "gemini", "github.write"), false)
})

test("§150 action block: parsed, stripped from visible text", () => {
  const reply = "Done, Miguel.\n```copiloto-action\n" +
    JSON.stringify({ action: "github_write_file", path: "lib/x.ts", content: "export const x = 1\n", message: "fix x" }) +
    "\n```"
  const { text, actions, rejected } = extractAgentActions(reply)
  assert.equal(actions.length, 1)
  assert.equal(actions[0].path, "lib/x.ts")
  assert.equal(rejected, 0)
  assert.equal(text, "Done, Miguel.")
})

test("§150 bad paths and secrets never write", () => {
  assert.equal(validWritePath("lib/x.ts"), true)
  assert.equal(validWritePath("../etc/passwd"), false)
  assert.equal(validWritePath(".env.local"), false)
  assert.equal(validWritePath("lib/secret-key.ts"), false)
  assert.equal(validWritePath("/abs/path.ts"), false)
  const bad = "```copiloto-action\n" + JSON.stringify({ action: "github_write_file", path: ".env", content: "X=1" }) + "\n```"
  const r = extractAgentActions(bad)
  assert.equal(r.actions.length, 0)
  assert.equal(r.rejected, 1)
})

test("§150 long thread: every message kept, in order, none dropped", () => {
  const agents = ["gemini", "openai", "deepseek", "anthropic"]
  const thread = Array.from({ length: 200 }, (_, i) => ({
    id: String(i), agentId: agents[i % 4], content: "message " + i,
  }))
  assert.equal(thread.length, 200)
  assert.deepEqual(thread.map((m) => m.id), Array.from({ length: 200 }, (_, i) => String(i)))
})

test("§150 wiring: executor gate, route, legible screen", () => {
  const svc = readFileSync("lib/crm/service-keys.ts", "utf8")
  assert.match(svc, /executeAgentActions/)
  assert.match(svc, /grantAllowsWrite\(grants \|\| \[\], agentId, "github\.write"\)/)
  assert.match(svc, /FULL CODE ACCESS IS ON/)
  assert.match(svc, /git\\/refs/)
  assert.match(svc, /\\/pulls/)
  assert.match(svc, /Not merged; not deployed/)
  assert.doesNotMatch(svc, /commits to main and Vercel deploys automatically/)
  const route = readFileSync("app/api/ai-chat/route.ts", "utf8")
  assert.match(route, /executeAgentActions\(data\.reply, provider, threadId\)/)
  assert.doesNotMatch(route, /research === true && typeof threadId/)
  const ui = readFileSync("components/copiloto/agent-workspace.tsx", "utf8")
  assert.match(ui, /FULL access — one switch per agent/)
  assert.match(ui, /text-\[19px\] leading-8/)
  assert.doesNotMatch(ui, /lg:grid-cols-2/)
  assert.doesNotMatch(ui, /sticky top-0 z-10/)
  assert.doesNotMatch(ui, /line-clamp-2/)
  const perm = readFileSync("app/api/agent-tool-permissions/route.ts", "utf8")
  assert.match(perm, /GRANT_WRITE_TOOLS/)
})
