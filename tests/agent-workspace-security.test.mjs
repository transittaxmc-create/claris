import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8")
const threads = read("app/api/agent-threads/route.ts")
const permissions = read("app/api/agent-tool-permissions/route.ts")
const chat = read("app/api/ai-chat/route.ts")
const status = read("app/api/agents/status/route.ts")
const agentKeys = read("lib/crm/agent-keys.ts")
const migration = read("supabase/migrations/20261204200000_agent_threads.sql")
const workspace = read("components/copiloto/agent-workspace.tsx")

test("thread API authenticates and validates the owner-scoped thread payload", () => {
  assert.match(threads, /supabase\.auth\.getClaims\(\)/)
  assert.match(threads, /user_id: auth\.userId/)
  assert.match(threads, /MAX_MESSAGES = 80/)
  assert.match(threads, /MAX_CHARS = 120000/)
  assert.match(threads, /message_agent_not_in_thread/)
})

test("provider dispatch rejects missing, foreign, and non-participant cloud threads", () => {
  assert.match(chat, /supabase\.auth\.getClaims\(\)/)
  assert.match(chat, /\.eq\("id", threadId\)\s*\.eq\("user_id", userId\)/)
  assert.match(chat, /thread\.participant_ids\.includes\(provider\)/)
  assert.match(chat, /Topic thread not found/)
})

test("tool permissions are restricted to allowlisted read-only grants and owned topics", () => {
  assert.match(permissions, /READ_TOOLS = new Set\(\["github\.read", "vercel\.deployments\.read", "supabase\.schema\.read"\]\)/)
  assert.match(permissions, /\.eq\("thread_id", threadId\)\.eq\("user_id", auth\.userId\)/)
  assert.match(permissions, /access_level: "read"/)
  assert.match(permissions, /approval_required: false/)
  assert.doesNotMatch(permissions, /access_level: "write"|access_level: "execute"/)
})

test("database migration enables owner RLS and limits permission policies to owned topics", () => {
  assert.match(migration, /alter table public\.agent_threads enable row level security/)
  assert.match(migration, /auth\.uid\(\) = user_id/)
  assert.match(migration, /alter table public\.agent_tool_permissions enable row level security/)
  assert.match(migration, /agent_id = any\(t\.participant_ids\)/)
  assert.match(migration, /approval_required or access_level = 'read'/)
})

test("local-only browser fallback is explicitly labeled unencrypted and non-archival", () => {
  assert.match(workspace, /LOCAL-ONLY TEST MODE/)
  assert.match(workspace, /localStorage is not encrypted/)
  assert.match(workspace, /will not be archived to the CRM/)
})

test("final archive uses the coordinator's actual summary and has an honest fallback", () => {
  assert.match(workspace, /if \(coordinatorCall\) archiveSummary = result\.reply/)
  assert.match(workspace, /archiveSummary = archiveSummary \|\| "The assigned report owner did not return a summary/)
})

test("agent status is owner-authenticated and returns only configured booleans, never key values", () => {
  assert.match(status, /supabase\.auth\.getClaims\(\)/)
  assert.match(status, /authentication_required/)
  assert.match(status, /getAgentsStatus\(\)/)
  assert.match(agentKeys, /configured: true/)
  assert.match(agentKeys, /source: "settings"/)
  assert.match(agentKeys, /source: "env"/)
  assert.doesNotMatch(status, /apiKey|agentConfig|DEEPSEEK_API_KEY|GEMINI_API_KEY/)
  assert.match(workspace, /id: "openai", name: "ChatGPT"/)
  assert.match(workspace, /statuses\[id\]\?\.configured/)
})

test("gateway feed is owner-authenticated, read-only and returns previews only", () => {
  const gatewayFeed = read("app/api/agents/gateway-feed/route.ts")
  assert.match(gatewayFeed, /supabase\.auth\.getClaims\(\)/)
  assert.match(gatewayFeed, /authentication_required/)
  assert.match(gatewayFeed, /from\("agent_messages"\)/)
  assert.match(gatewayFeed, /\.slice\(0, 240\)/)
  assert.doesNotMatch(gatewayFeed, /\.insert\(|\.update\(|\.delete\(|\.upsert\(|service_role|SERVICE_ROLE/)
})

test("workspace shows a live activity panel and refreshes the open thread every 10 seconds", () => {
  assert.match(workspace, /AGENT ACTIVITY · LIVE/)
  assert.match(workspace, /GATEWAY · AMANI ↔ CHATGPT/)
  assert.match(workspace, /setInterval\(\(\) => \{ void tick\(\) \}, 10000\)/)
  assert.match(workspace, /document\.hidden/)
  assert.match(workspace, /sendingRef\.current/)
})
