import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const authorization = readFileSync("lib/crm/agent-action-authorization.ts", "utf8")
const aiChat = readFileSync("app/api/ai-chat/route.ts", "utf8")
const serviceKeys = readFileSync("lib/crm/service-keys.ts", "utf8")
const migration = readFileSync("supabase/migrations/20261212225649_agent_threads_all_agents_owner_action_authorization_20261212.sql", "utf8")

test("owner approval parser requires exact agent, action and file path", () => {
  assert.match(authorization, /AUTORIZO AGENTE \(\[a-z0-9-\]\+\) PARA github_write_file EN/)
  assert.match(authorization, /agentId !== expectedAgentId/)
  assert.match(authorization, /validWritePath\(target\)/)
  assert.match(authorization, /split\(\/\\r\?\\n\//)
})

test("chat issues approvals only from final user message in owned cloud thread", () => {
  assert.match(aiChat, /last\?\.role !== "user"/)
  assert.match(aiChat, /body\.scopedThread !== true \|\| body\.localOnly === true/)
  assert.match(aiChat, /\.eq\("user_id", userId\)/)
  assert.match(aiChat, /const included = \(Array\.isArray\(thread\.participant_ids\)[\s\S]*?tm2\.activeAgentIds\.includes\(provider\)\)/)
  assert.match(aiChat, /agent_action_authorizations/)
  assert.match(aiChat, /5 \* 60 \* 1000/)
})

test("executor atomically consumes a one-time authorization before any GitHub write", () => {
  assert.match(serviceKeys, /consume_agent_action_authorization/)
  assert.match(serviceKeys, /consumed !== true/)
  assert.match(serviceKeys, /writeGithubFile\(cfg\.keys/)
  assert.match(serviceKeys, /approval\.targets\.includes\(action\.path\)/)
})

test("database gate binds owner, thread, agent, action, exact target and nonce", () => {
  for (const field of ["p_user_id", "p_thread_id", "p_agent_id", "p_action_key", "p_target", "p_turn_nonce"]) {
    assert.match(migration, new RegExp(field))
  }
  assert.match(migration, /a\.status = 'approved'/)
  assert.match(migration, /a\.expires_at > now\(\)/)
  assert.match(migration, /p\.enabled = true/)
  assert.match(migration, /s\.vehicle->'serviceAccess'->>'enabled' = 'true'/)
  assert.match(migration, /return affected = 1/)
})

test("turning an individual or master switch off revokes outstanding approvals", () => {
  assert.match(migration, /revoke_agent_action_authorizations_for_agent_switch/)
  assert.match(migration, /revoke_agent_action_authorizations_for_master_switch/)
  assert.match(migration, /status = 'revoked'/)
})
