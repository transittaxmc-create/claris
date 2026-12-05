import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8")
const threads = read("app/api/agent-threads/route.ts")
const permissions = read("app/api/agent-tool-permissions/route.ts")
const chat = read("app/api/ai-chat/route.ts")
const status = read("app/api/agents/status/route.ts")
const agentKeys = read("lib/crm/agent-keys.ts")
const settingsAgents = read("app/api/crm/settings/agents/route.ts")
const ajustes = read("components/copiloto/crm/ajustes.tsx")
const manual = read("components/copiloto/how-it-works-screen.tsx")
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

test("openrouter is a built-in provider with a Settings key, env fallback and public status", () => {
  assert.match(agentKeys, /"gemini" \| "deepseek" \| "anthropic" \| "openai" \| "xai" \| "openrouter"/)
  assert.match(agentKeys, /BUILT_IN_AGENT_IDS: BuiltInAgentId\[\] = \["gemini", "deepseek", "anthropic", "openai", "xai", "openrouter"\]/)
  assert.match(agentKeys, /openrouter: \(\) => \(process\.env\.OPENROUTER_API_KEY \|\| ""\)\.trim\(\)/)
  assert.match(agentKeys, /openrouter: st\("openrouter"\)/)
  assert.match(settingsAgents, /openrouter: \(key\) =>\s*fetch\("https:\/\/openrouter\.ai\/api\/v1\/auth\/key"/)
  assert.match(ajustes, /OpenRouter API key — free package/)
  assert.match(ajustes, /saveBuiltIn\("openrouter"\)/)
  assert.match(ajustes, /removeBuiltIn\("openrouter"\)/)
})

test("the openrouter free package keeps Miguel's exact model order", () => {
  const order = [
    "nvidia/nemotron-3-ultra-550b-a55b:free",
    "nvidia/nemotron-3.5-super-vl:free",
    "baidu/ernie-5.5-flash-preview:free",
    "google/gemma-4-31b-it:free",
    "particle-ai/particle-1:free",
    "nvidia/nemotron-3.5-lightning:free",
  ]
  const positions = order.map((id) => agentKeys.indexOf(id))
  assert.ok(positions.every((p) => p >= 0), "every package model id is present in agent-keys")
  assert.ok(positions.every((p, i) => i === 0 || p > positions[i - 1]), "package models appear in the declared fallback order")
  assert.match(agentKeys, /OPENROUTER_FREE_PACKAGE/)
})

test("ai-chat dispatches openrouter through the package fallback and signs the answering model", () => {
  assert.match(chat, /"openrouter"/)
  assert.match(chat, /for \(const model of OPENROUTER_FREE_PACKAGE\)/)
  assert.match(chat, /fetch\("https:\/\/openrouter\.ai\/api\/v1\/chat\/completions"/)
  assert.match(chat, /modelName: `\$\{model\.name\} \(OpenRouter\)`/)
  assert.match(chat, /OpenRouter is not configured — add the OpenRouter key in Settings → AGENTS — API KEYS/)
  assert.match(chat, /getBuiltInAgentKey\("openrouter"\)/)
  assert.match(workspace, /id: "openrouter", name: "OpenRouter"/)
  assert.match(workspace, /agentName: result\.modelName/)
  assert.match(workspace, /message\.agentName \|\| AGENT_NAMES\[message\.agentId \|\| "openai"\]/)
})

test("threads accept openrouter participants and preserve the answering model's signature", () => {
  assert.match(threads, /ALLOWED = new Set\(\["deepseek", "openai", "anthropic", "gemini", "xai", "openrouter"\]\)/)
  assert.match(threads, /agentName: m\.agentName\.trim\(\)\.slice\(0, 80\)/)
})

test("manual index and sections record the openrouter free package (§82)", () => {
  assert.match(manual, /§82 OPENROUTER — THE FREE PACKAGE JOINS THE AI TEAM ROOM \(2026-12-04\)/)
  assert.match(manual, /title="82\. OPENROUTER — THE FREE PACKAGE JOINS THE AI TEAM ROOM \(2026-12-04\)"/)
  assert.match(manual, /20 requests per minute and 50 per day/)
})
