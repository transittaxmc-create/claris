import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8")
const threads = read("app/api/agent-threads/route.ts")
const permissions = read("app/api/agent-tool-permissions/route.ts")
const chat = read("app/api/ai-chat/route.ts")
const salaBridge = read("app/api/agents/sala-bridge/route.ts")
const provenance = read("lib/crm/agent-provenance.ts")
const scanRoute = read("app/api/scan-receipt/route.ts")
const scanner = read("components/copiloto/receipt-scanner.tsx")
const status = read("app/api/agents/status/route.ts")
const agentKeys = read("lib/crm/agent-keys.ts")
const settingsAgents = read("app/api/crm/settings/agents/route.ts")
const ajustes = read("components/copiloto/crm/ajustes.tsx")
const manual = read("components/copiloto/how-it-works-screen.tsx")
const migration = read("supabase/migrations/20261204200000_agent_threads.sql")
const workspace = read("components/copiloto/agent-workspace.tsx")
const salaContext = read("lib/crm/sala-context.ts")
const crmStyles = read("components/copiloto/crm/crm-styles.ts")

test("thread API authenticates and validates the owner-scoped thread payload", () => {
  assert.match(threads, /supabase\.auth\.getClaims\(\)/)
  assert.match(threads, /user_id: auth\.userId/)
  assert.match(threads, /MAX_MESSAGES = 600/)
  assert.match(threads, /MAX_CHARS = 400000/)
  assert.match(threads, /message_agent_not_in_thread/)
  assert.match(threads, /verifyAgentProvenance/)
  assert.match(threads, /unsigned_or_invalid_agent_provenance/)
  assert.match(threads, /provenanceVerified/)
})

test("provider dispatch rejects missing, foreign, and non-participant cloud threads", () => {
  assert.match(chat, /supabase\.auth\.getClaims\(\)/)
  assert.match(chat, /\.eq\("id", threadId\)\s*\.eq\("user_id", userId\)/)
  assert.match(chat, /thread\.participant_ids\.includes\(provider\)/)
  assert.match(chat, /Topic thread not found/)
  assert.match(chat, /signAgentProvenance/)
  assert.match(salaBridge, /signAgentProvenance/)
  assert.match(provenance, /timingSafeEqual/)
})

test("§260 scanner has its own capable reader, never blocked by the Sala agent", () => {
  // No hereda el agente de la Sala; defecto capaz declarado: Gemini.
  assert.doesNotMatch(scanner, /copiloto_agent_last_selected_provider/)
  assert.match(scanner, /initialScannerReader/)
  assert.match(scanner, /copiloto_scanner_reader_provider/)
  assert.match(scanner, /provider: readerProvider/)
  // El selector solo ofrece lectores con imagen real (incl. Meta Ember).
  assert.match(scanner, /\{ id: "gemini", label: "Gemini · image ready" \}/)
  assert.match(scanner, /\{ id: "meta", label: "Meta · image ready" \}/)
  assert.doesNotMatch(scanner, /image route not enabled/)
  assert.doesNotMatch(scanner, /cannot scan images/)
  // Cambiar el lector surte efecto en el escaneo (sin closure vieja).
  assert.match(scanner, /\}, \[direccion, readerProvider\]\)/)
  // Servidor: valor incapaz cae a Gemini declarado, nunca 422 bloqueo.
  assert.match(scanRoute, /SCAN_READERS\.includes\(requestedProvider\) \? requestedProvider : "gemini"/)
  assert.doesNotMatch(scanRoute, /does not currently support direct image scanning/)
  assert.match(scanRoute, /resolveMetaRoutes/)
  assert.match(scanRoute, /reasoning: \{ effort: "low" \}/)
  assert.match(scanRoute, /No fallback was used/)
  assert.match(scanRoute, /readerProvider === "openai"/)
  assert.match(scanRoute, /claude-sonnet-4-5/)
  assert.match(scanRoute, /readerProvider === "gemini"/)
  // Error/vacío del proveedor: causa visible, nunca formulario en blanco.
  assert.match(scanRoute, /could not read the photo/)
  assert.match(scanRoute, /returned an empty reading/)
  assert.match(scanRoute, /could not recognize a platform, amount or date/)
  // §260 detalle completo (Miguel, 2026-12-14): cada screenshot detallado
  // entero — Refunds colapsado como línea propia, duración convertida,
  // invoice/reference en su propio campo, formulario etiquetado editable.
  assert.match(scanRoute, /COLLAPSED \(its amount visible, no child rows shown\), emit ONE lineItem labeled exactly "Refunds"/)
  assert.match(scanRoute, /"1 hr 28 min" = 88/)
  assert.match(scanRoute, /invoiceNo: exact visible identifiers/)
  assert.match(scanRoute, /invoiceNo: cleanText\(\(parsed as any\)\.invoiceNo, 120\)/)
  assert.match(scanner, /Trip details from the screenshot/)
  assert.match(scanner, /\["Invoice #", incomeInvoiceNo, setIncomeInvoiceNo\]/)
  assert.match(scanner, /\["Reference #", incomeReferenceId, setIncomeReferenceId\]/)
  assert.match(scanner, /\["Trip ID", incomeTripId, setIncomeTripId\]/)
  assert.match(scanner, /\["Duration \(min\)", incomeDuration, setIncomeDuration\]/)
  assert.match(scanner, /invoiceNo: incomeInvoiceNo\.trim\(\) \|\| undefined/)
})

test("tool permissions are owner-scoped and separate read grants from the explicit FULL-access write switch", () => {
  assert.match(permissions, /READ_TOOLS = GRANT_READ_TOOLS/)
  assert.match(permissions, /WRITE_TOOLS = GRANT_WRITE_TOOLS/)
  assert.match(permissions, /\.eq\("user_id", auth\.userId\)/)
  assert.match(permissions, /void threadId/)
  assert.doesNotMatch(permissions, /\.eq\("thread_id", grantThreadId\)/)
  assert.match(permissions, /access_level: WRITE_TOOLS\.has\(key\) \? "write" : "read"/)
  assert.match(permissions, /toolKey === "full\.access" \? \[\.\.\.FULL_ACCESS_TOOLS\]/)
  assert.match(permissions, /approval_required: false/)
})

test("database migration enables owner RLS and limits permission policies to owned topics", () => {
  assert.match(migration, /alter table public\.agent_threads enable row level security/)
  assert.match(migration, /auth\.uid\(\) = user_id/)
  assert.match(migration, /alter table public\.agent_tool_permissions enable row level security/)
  assert.match(migration, /agent_id = any\(t\.participant_ids\)/)
  assert.match(migration, /approval_required or access_level = 'read'/)
})

test("local browser fallback clearly labels unencrypted storage and pending cloud archive", () => {
  assert.match(workspace, /Browser localStorage is not encrypted/)
  assert.match(workspace, /cloud archiving requires the approved database migration/)
  assert.match(workspace, /Local fallback/)
})

test("per-turn ceremony is gone — no coordinator archive summary is written on a normal send (§92, supersedes the old final-archive behavior)", () => {
  assert.doesNotMatch(workspace, /archiveSummary/)
  assert.doesNotMatch(workspace, /FINAL SESSION REPORT/)
  assert.doesNotMatch(workspace, /mandatory final report/)
  // The thread still saves at the end of the turn — folded into the rolling summary, never a per-message summary
  assert.match(workspace, /applyRolling\(threadId, buildRollingSummary\(/)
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
  assert.match(gatewayFeed, /CRM_OWNER_USER_ID/)
  assert.match(gatewayFeed, /userId !== ownerId/)
  assert.match(gatewayFeed, /crmSupabaseAdminReady/)
  assert.match(gatewayFeed, /\.limit\(100\)/)
  assert.match(gatewayFeed, /GATEWAY_AGENT_NAMES/)
  assert.doesNotMatch(gatewayFeed, /\.insert\(|\.update\(|\.delete\(|\.upsert\(/)
})

test("workspace shows a live activity panel and refreshes the open thread every 10 seconds", () => {
  assert.match(workspace, /PROGRESO DEL PROYECTO/)
  assert.match(workspace, /AGENT GATEWAY · ALL AGENTS/)
  assert.match(workspace, /setInterval\(\(\) => \{ void tick\(\) \}, 10000\)/)
  assert.match(workspace, /document\.hidden/)
  assert.match(workspace, /sendingRef\.current/)
})

test("openrouter is a built-in provider with a Settings key, env fallback and public status", () => {
  assert.match(agentKeys, /"gemini" \| "deepseek" \| "anthropic" \| "openai" \| "xai" \| "openrouter" \| "zai" \| "groq" \| "cloudflare" \| "siliconflow" \| "mistral" \| "cohere" \| "pollinations" \| "scaleway" \| "alibaba" \| "requesty" \| "vercelGateway" \| "netmind" \| "meta"/)
  assert.match(agentKeys, /BUILT_IN_AGENT_IDS: BuiltInAgentId\[\] = \["gemini", "deepseek", "anthropic", "openai", "xai", "openrouter", "zai", "groq", "cloudflare", "siliconflow", "mistral", "cohere", "pollinations", "scaleway", "alibaba", "requesty", "vercelGateway", "netmind", "meta"\]/)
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
  assert.ok(threads.includes('ALLOWED = new Set(["muse", "deepseek", "openai", "anthropic", "gemini", "xai", "openrouter"'), "thread API includes the OpenRouter provider")
  assert.match(threads, /trustedAgentName = signed\.modelName \|\| AGENT_LABELS\[agentId\]/)
  assert.match(threads, /trustedAgentName = AGENT_LABELS\[agentId\]/)
  assert.doesNotMatch(threads, /m\.agentName/)
})

test("manual index and sections record the openrouter free package (§82)", () => {
  assert.match(manual, /§82 OPENROUTER — THE FREE PACKAGE JOINS THE AI TEAM ROOM \(2026-12-04\)/)
  assert.match(manual, /title="82\. OPENROUTER — THE FREE PACKAGE JOINS THE AI TEAM ROOM \(2026-12-04\)"/)
  assert.match(manual, /20 requests per minute and 50 per day/)
})

test("zai, groq and cloudflare are built-in providers with Settings keys, env fallbacks and public status", () => {
  assert.match(agentKeys, /zai: \(\) => \(process\.env\.ZAI_API_KEY \|\| ""\)\.trim\(\)/)
  assert.match(agentKeys, /groq: \(\) => \(process\.env\.GROQ_API_KEY \|\| ""\)\.trim\(\)/)
  assert.match(agentKeys, /cloudflare: \(\) => \(process\.env\.CLOUDFLARE_API_TOKEN \|\| ""\)\.trim\(\)/)
  assert.match(agentKeys, /zai: st\("zai"\)/)
  assert.match(agentKeys, /groq: st\("groq"\)/)
  assert.match(agentKeys, /getCloudflareCredentials/)
  assert.match(agentKeys, /cloudflareAccountId/)
  assert.match(settingsAgents, /zai: \(key\) =>\s*fetch\("https:\/\/api\.z\.ai\/api\/paas\/v4\/chat\/completions"/)
  assert.match(settingsAgents, /groq: \(key\) =>\s*fetch\("https:\/\/api\.groq\.com\/openai\/v1\/models"/)
  assert.match(settingsAgents, /cloudflare: \(key\) =>\s*fetch\("https:\/\/api\.cloudflare\.com\/client\/v4\/user\/tokens\/verify"/)
  assert.match(settingsAgents, /body\.provider === "cloudflare"/)
  assert.match(settingsAgents, /cfg\.cloudflareAccountId = accountId/)
  assert.match(ajustes, /Z\.AI API key — GLM free models/)
  assert.match(ajustes, /saveBuiltIn\("zai"\)/)
  assert.match(ajustes, /removeBuiltIn\("zai"\)/)
  assert.match(ajustes, /Groq API key — free tier/)
  assert.match(ajustes, /saveBuiltIn\("groq"\)/)
  assert.match(ajustes, /removeBuiltIn\("groq"\)/)
  assert.match(ajustes, /Cloudflare Account ID — Workers AI free package/)
  assert.match(ajustes, /Cloudflare API Token — Workers AI free package/)
  assert.match(ajustes, /saveCloudflare/)
  assert.match(ajustes, /removeCloudflare/)
})

test("the three new free packages keep their exact verified model order", () => {
  const packages = [
    { constant: /ZAI_FREE_PACKAGE/, order: ["glm-4.7-flash", "glm-4.6v-flash", "glm-4.5-flash"] },
    { constant: /GROQ_FREE_PACKAGE/, order: ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"] },
    { constant: /CLOUDFLARE_FREE_PACKAGE/, order: ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/qwen/qwen3-30b-a3b-fp8", "@cf/deepseek-ai/deepseek-r1-distill-qwen-32b"] },
  ]
  for (const { constant, order } of packages) {
    assert.match(agentKeys, constant)
    const positions = order.map((id) => agentKeys.indexOf(id))
    assert.ok(positions.every((p) => p >= 0), "every package model id is present in agent-keys")
    assert.ok(positions.every((p, i) => i === 0 || p > positions[i - 1]), "package models appear in the declared fallback order")
  }
})

test("ai-chat dispatches the three packages through the shared fallback and signs the answering model", () => {
  assert.match(chat, /"zai", "groq", "cloudflare"/)
  assert.match(chat, /for \(const model of opts\.pkg\)/)
  assert.match(chat, /modelName: `\$\{model\.name\} \(\$\{opts\.signSuffix\}\)`/)
  assert.match(chat, /pkg: ZAI_FREE_PACKAGE/)
  assert.match(chat, /endpointFor: \(\) => "https:\/\/api\.z\.ai\/api\/paas\/v4\/chat\/completions"/)
  assert.match(chat, /Z\.AI is not configured — add the Z\.AI key in Settings → AGENTS — API KEYS/)
  assert.match(chat, /getBuiltInAgentKey\("zai"\)/)
  assert.match(chat, /pkg: GROQ_FREE_PACKAGE/)
  assert.match(chat, /endpointFor: \(\) => "https:\/\/api\.groq\.com\/openai\/v1\/chat\/completions"/)
  assert.match(chat, /Groq is not configured — add the Groq key in Settings → AGENTS — API KEYS/)
  assert.match(chat, /getBuiltInAgentKey\("groq"\)/)
  assert.match(chat, /pkg: CLOUDFLARE_FREE_PACKAGE/)
  assert.match(chat, /ai\/v1\/chat\/completions/)
  assert.match(chat, /Cloudflare is not configured — add the Cloudflare Account ID and API Token in Settings → AGENTS — API KEYS/)
  assert.match(chat, /getCloudflareCredentials\(\)/)
  assert.match(workspace, /id: "zai", name: "Z\.AI"/)
  assert.match(workspace, /id: "groq", name: "Groq"/)
  assert.match(workspace, /id: "cloudflare", name: "Cloudflare"/)
})

test("manual index and sections record the three new free packages (§83)", () => {
  assert.match(manual, /§83 THREE MORE FREE PACKAGES — Z\.AI, GROQ, CLOUDFLARE \(2026-12-04\)/)
  assert.match(manual, /title="83\. THREE MORE FREE PACKAGES — Z\.AI, GROQ, CLOUDFLARE \(2026-12-04\)"/)
  assert.match(manual, /30 requests per minute and 1,000 per day PER MODEL/)
  assert.match(manual, /10,000 Neurons per day/)
  assert.match(manual, /\$0 PERMANENTLY/)
})

test("antigravity has no key of its own — its public status mirrors the gemini key (§84)", () => {
  // The documented endpoint and agent id of Google's managed agent
  assert.match(agentKeys, /ANTIGRAVITY_INTERACTIONS_ENDPOINT = "https:\/\/generativelanguage\.googleapis\.com\/v1beta\/interactions"/)
  assert.match(agentKeys, /ANTIGRAVITY_AGENT_ID = "antigravity-preview-09-2026"/)
  // NOT a key-holding built-in: antigravity itself is absent from the
  // key-provider union (§75–§85 built-ins only)
  assert.match(agentKeys, /type BuiltInAgentId = "gemini" \| "deepseek" \| "anthropic" \| "openai" \| "xai" \| "openrouter" \| "zai" \| "groq" \| "cloudflare" \| "siliconflow" \| "mistral" \| "cohere" \| "pollinations" \| "scaleway" \| "alibaba" \| "requesty" \| "vercelGateway" \| "netmind"/)
  assert.doesNotMatch(agentKeys, /type BuiltInAgentId = [^\n]*antigravity/)
  // Its AgentsStatus entry mirrors Gemini exactly (same status object)
  assert.match(agentKeys, /antigravity: \{ configured: boolean; source: "settings" \| "env" \| null; warning\?: "no_credits" \}/)
  assert.match(agentKeys, /antigravity: \{ configured: boolean; source: "settings" \| "env" \| null; warning\?: "no_credits" \}/)
  // No Settings field, no validation probe and no env fallback for an "antigravity key"
  assert.doesNotMatch(ajustes, /[Aa]ntigravity/)
  assert.doesNotMatch(settingsAgents, /antigravity/)
  assert.doesNotMatch(agentKeys, /ANTIGRAVITY_API_KEY/)
})

test("ai-chat dispatches antigravity to the interactions api with a one-shot brief and polling (§84)", () => {
  assert.match(chat, /"antigravity"/)
  assert.match(chat, /getBuiltInAgentKey\("gemini"\)/)
  assert.match(chat, /Antigravity is not configured — add the Gemini key in Settings → AGENTS — API KEYS/)
  assert.match(chat, /agent: ANTIGRAVITY_AGENT_ID/)
  assert.match(chat, /environment: "remote"/)
  assert.match(chat, /background: true/)
  assert.match(chat, /fetch\(`\$\{ANTIGRAVITY_INTERACTIONS_ENDPOINT\}\/\$\{interactionId\}`/)
  assert.match(chat, /output_text/)
  assert.match(chat, /modelName: "Antigravity"/)
  assert.match(workspace, /id: "antigravity", name: "Antigravity"/)
  assert.match(workspace, /antigravity: "Antigravity"/)
  assert.match(workspace, /runs on the Gemini key — add it in Settings → AGENTS — API KEYS/)
})

test("manual index and section record antigravity (§84)", () => {
  assert.match(manual, /§84 ANTIGRAVITY JOINS THE ROOM — THROUGH THE GEMINI API \(2026-12-04\)/)
  assert.match(manual, /title="84\. ANTIGRAVITY JOINS THE ROOM — THROUGH THE GEMINI API \(2026-12-04\)"/)
  assert.match(manual, /there is NO Antigravity key/)
  assert.match(manual, /Gemini key Miguel already saved/)
  assert.match(manual, /not billed during the preview period/)
  assert.match(manual, /do NOT come through this door/)
})

test("siliconflow, mistral and cohere are built-in providers with Settings keys, env fallbacks and public status (§85)", () => {
  assert.match(agentKeys, /siliconflow: \(\) => \(process\.env\.SILICONFLOW_API_KEY \|\| ""\)\.trim\(\)/)
  assert.match(agentKeys, /mistral: \(\) => \(process\.env\.MISTRAL_API_KEY \|\| ""\)\.trim\(\)/)
  assert.match(agentKeys, /cohere: \(\) => \(process\.env\.COHERE_API_KEY \|\| ""\)\.trim\(\)/)
  assert.match(agentKeys, /siliconflow: st\("siliconflow"\)/)
  assert.match(agentKeys, /mistral: st\("mistral"\)/)
  assert.match(agentKeys, /cohere: st\("cohere"\)/)
  assert.match(settingsAgents, /siliconflow: \(key\) =>\s*fetch\("https:\/\/api\.siliconflow\.com\/v1\/models"/)
  assert.match(settingsAgents, /mistral: \(key\) =>\s*fetch\("https:\/\/api\.mistral\.ai\/v1\/models"/)
  assert.match(settingsAgents, /cohere: \(key\) =>\s*fetch\("https:\/\/api\.cohere\.com\/v1\/models"/)
  assert.match(ajustes, /SiliconFlow API key — free models/)
  assert.match(ajustes, /saveBuiltIn\("siliconflow"\)/)
  assert.match(ajustes, /removeBuiltIn\("siliconflow"\)/)
  assert.match(ajustes, /Mistral API key — free tier/)
  assert.match(ajustes, /saveBuiltIn\("mistral"\)/)
  assert.match(ajustes, /removeBuiltIn\("mistral"\)/)
  assert.match(ajustes, /Cohere API key — free tier/)
  assert.match(ajustes, /saveBuiltIn\("cohere"\)/)
  assert.match(ajustes, /removeBuiltIn\("cohere"\)/)
})

test("the three §85 packages keep their exact verified model order", () => {
  const packages = [
    { constant: /SILICONFLOW_FREE_PACKAGE/, order: ["deepseek-ai/DeepSeek-R1", "Qwen/Qwen3-8B", "THUDM/GLM-4-9B-0414"] },
    { constant: /MISTRAL_FREE_PACKAGE/, order: ["mistral-small-latest", "mistral-medium-latest", "codestral-latest"] },
    { constant: /COHERE_PACKAGE/, order: ["command-a-03-2025", "command-r7b-12-2024"] },
  ]
  for (const { constant, order } of packages) {
    assert.match(agentKeys, constant)
    const positions = order.map((id) => agentKeys.indexOf(id))
    assert.ok(positions.every((p) => p >= 0), "every package model id is present in agent-keys")
    assert.ok(positions.every((p, i) => i === 0 || p > positions[i - 1]), "package models appear in the declared fallback order")
  }
})

test("ai-chat dispatches siliconflow and mistral through the shared fallback and cohere through its own v2 adapter (§85)", () => {
  assert.match(chat, /"siliconflow", "mistral", "cohere"/)
  assert.match(chat, /pkg: SILICONFLOW_FREE_PACKAGE/)
  assert.match(chat, /endpointFor: \(\) => "https:\/\/api\.siliconflow\.com\/v1\/chat\/completions"/)
  assert.match(chat, /SiliconFlow is not configured — add the SiliconFlow key in Settings → AGENTS — API KEYS/)
  assert.match(chat, /getBuiltInAgentKey\("siliconflow"\)/)
  assert.match(chat, /pkg: MISTRAL_FREE_PACKAGE/)
  assert.match(chat, /endpointFor: \(\) => "https:\/\/api\.mistral\.ai\/v1\/chat\/completions"/)
  assert.match(chat, /Mistral is not configured — add the Mistral key in Settings → AGENTS — API KEYS/)
  assert.match(chat, /getBuiltInAgentKey\("mistral"\)/)
  // Cohere is NOT OpenAI-shaped: dedicated adapter against the real v2 schema
  assert.match(chat, /for \(const model of COHERE_PACKAGE\)/)
  assert.match(chat, /fetch\("https:\/\/api\.cohere\.com\/v2\/chat"/)
  assert.match(chat, /data\?\.message\?\.content/)
  assert.match(chat, /modelName: `\$\{model\.name\} \(Cohere\)`/)
  assert.match(chat, /Cohere is not configured — add the Cohere key in Settings → AGENTS — API KEYS/)
  assert.match(chat, /getBuiltInAgentKey\("cohere"\)/)
  assert.match(workspace, /id: "siliconflow", name: "SiliconFlow"/)
  assert.match(workspace, /id: "mistral", name: "Mistral"/)
  assert.match(workspace, /id: "cohere", name: "Cohere"/)
})

test("manual index and section record the three new free agents (§85)", () => {
  assert.match(manual, /§85 THREE MORE FREE AGENTS — SILICONFLOW, MISTRAL, COHERE \(2026-12-04\)/)
  assert.match(manual, /title="85\. THREE MORE FREE AGENTS — SILICONFLOW, MISTRAL, COHERE \(2026-12-04\)"/)
  assert.match(manual, /30 requests per hour/)
  assert.match(manual, /Experiment plan is free, no card/)
  assert.match(manual, /1,000 API calls per month in total/)
  assert.match(manual, /evaluation \/ non-commercial use only/)
})

test("pollinations and scaleway are built-in providers with Settings keys, env fallbacks and public status (§86)", () => {
  assert.match(agentKeys, /pollinations: \(\) => \(process\.env\.POLLINATIONS_API_KEY \|\| ""\)\.trim\(\)/)
  assert.match(agentKeys, /scaleway: \(\) => \(process\.env\.SCALEWAY_API_KEY \|\| ""\)\.trim\(\)/)
  assert.match(agentKeys, /pollinations: st\("pollinations"\)/)
  assert.match(agentKeys, /scaleway: st\("scaleway"\)/)
  assert.match(settingsAgents, /pollinations: \(key\) =>\s*fetch\("https:\/\/gen\.pollinations\.ai\/v1\/models"/)
  assert.match(settingsAgents, /scaleway: \(key\) =>\s*fetch\("https:\/\/api\.scaleway\.ai\/v1\/models"/)
  assert.match(ajustes, /Pollinations API key — free credits/)
  assert.match(ajustes, /saveBuiltIn\("pollinations"\)/)
  assert.match(ajustes, /removeBuiltIn\("pollinations"\)/)
  assert.match(ajustes, /Scaleway API key — free while in beta/)
  assert.match(ajustes, /saveBuiltIn\("scaleway"\)/)
  assert.match(ajustes, /removeBuiltIn\("scaleway"\)/)
})

test("the two §86 packages keep their exact verified model order", () => {
  // The search is scoped to each package's own block: the two
  // packages share model-id substrings (both carry a DeepSeek V4.1
  // Flash and a GLM-5.3), so a whole-file indexOf would find the
  // other package's copy first.
  const blockOf = (name) => {
    const start = agentKeys.indexOf(name)
    assert.ok(start >= 0, "package constant is present in agent-keys")
    return agentKeys.slice(start, agentKeys.indexOf("]", start))
  }
  const packages = [
    { block: blockOf("POLLINATIONS_FREE_PACKAGE"), order: ["deepseek/deepseek-v4.1-flash", "qwen/qwen3-vl-235b-a22b-thinking", "z-ai/glm-5.3", "moonshotai/kimi-k3.1-pro"] },
    { block: blockOf("SCALEWAY_FREE_PACKAGE"), order: ["glm-5.3", "deepseek-v4.1-flash", "qwen3.8-27b", "llama-3.3-70b-instruct"] },
  ]
  for (const { block, order } of packages) {
    const positions = order.map((id) => block.indexOf(id))
    assert.ok(positions.every((p) => p >= 0), "every package model id is present in its package block")
    assert.ok(positions.every((p, i) => i === 0 || p > positions[i - 1]), "package models appear in the declared fallback order")
  }
})

test("ai-chat dispatches pollinations and scaleway through the shared fallback and signs the answering model (§86)", () => {
  assert.match(chat, /"pollinations", "scaleway"/)
  assert.match(chat, /pkg: POLLINATIONS_FREE_PACKAGE/)
  assert.match(chat, /endpointFor: \(\) => "https:\/\/gen\.pollinations\.ai\/v1\/chat\/completions"/)
  assert.match(chat, /Pollinations is not configured — add the Pollinations key in Settings → AGENTS — API KEYS/)
  assert.match(chat, /getBuiltInAgentKey\("pollinations"\)/)
  assert.match(chat, /pkg: SCALEWAY_FREE_PACKAGE/)
  assert.match(chat, /endpointFor: \(\) => "https:\/\/api\.scaleway\.ai\/v1\/chat\/completions"/)
  assert.match(chat, /Scaleway is not configured — add the Scaleway key in Settings → AGENTS — API KEYS/)
  assert.match(chat, /getBuiltInAgentKey\("scaleway"\)/)
  assert.match(workspace, /id: "pollinations", name: "Pollinations"/)
  assert.match(workspace, /id: "scaleway", name: "Scaleway"/)
})

test("manual index and section record the two new free agents (§86)", () => {
  assert.match(manual, /§86 TWO MORE FREE AGENTS — POLLINATIONS AND SCALEWAY \(2026-12-04\)/)
  assert.match(manual, /title="86\. TWO MORE FREE AGENTS — POLLINATIONS AND SCALEWAY \(2026-12-04\)"/)
  assert.match(manual, /earned by completing Quests/)
  assert.match(manual, /Quest reward amounts are not published/)
  assert.match(manual, /free ONLY while the service is in beta/)
  assert.match(manual, /French\/European provider/)
  assert.match(manual, /1,000,000 free tokens/)
})

test("alibaba is a built-in provider with a Settings key, env fallback and public status (§87)", () => {
  assert.match(agentKeys, /alibaba: \(\) => \(process\.env\.ALIBABA_API_KEY \|\| ""\)\.trim\(\)/)
  assert.match(agentKeys, /alibaba: st\("alibaba"\)/)
  assert.match(settingsAgents, /alibaba: \(key\) =>\s*fetch\("https:\/\/dashscope-intl\.aliyuncs\.com\/compatible-mode\/v1\/models"/)
  assert.match(ajustes, /Alibaba API key — Qwen free quota/)
  assert.match(ajustes, /saveBuiltIn\("alibaba"\)/)
  assert.match(ajustes, /removeBuiltIn\("alibaba"\)/)
})

test("the §87 alibaba package keeps its exact verified model order", () => {
  // The search is scoped to the package's own block (same style as
  // §86): the model ids are verified against Alibaba's official
  // pricing page (Singapore) — each carries a live free quota.
  const start = agentKeys.indexOf("export const ALIBABA_FREE_PACKAGE")
  assert.ok(start >= 0, "package constant is present in agent-keys")
  const block = agentKeys.slice(start, agentKeys.indexOf("]", start))
  const order = ["qwen3.7-plus", "qwen3.8-flash", "qwen4-max"]
  const positions = order.map((id) => block.indexOf(id))
  assert.ok(positions.every((p) => p >= 0), "every package model id is present in its package block")
  assert.ok(positions.every((p, i) => i === 0 || p > positions[i - 1]), "package models appear in the declared fallback order")
})

test("ai-chat dispatches alibaba through the shared fallback and signs the answering model (§87)", () => {
  assert.match(chat, /"pollinations", "scaleway", "alibaba"/)
  assert.match(chat, /pkg: ALIBABA_FREE_PACKAGE/)
  assert.match(chat, /endpointFor: \(\) => "https:\/\/dashscope-intl\.aliyuncs\.com\/compatible-mode\/v1\/chat\/completions"/)
  assert.match(chat, /Alibaba is not configured — add the Alibaba key in Settings → AGENTS — API KEYS/)
  assert.match(chat, /getBuiltInAgentKey\("alibaba"\)/)
  assert.match(workspace, /id: "alibaba", name: "Alibaba"/)
  assert.match(workspace, /alibaba: "Alibaba"/)
})

test("manual index and section record alibaba (§87)", () => {
  assert.match(manual, /§87 ALIBABA \(QWEN\) JOINS THE ROOM \(2026-12-04\)/)
  assert.match(manual, /title="87\. ALIBABA \(QWEN\) JOINS THE ROOM \(2026-12-04\)"/)
  assert.match(manual, /its OWN package/)
  assert.match(manual, /each model in this package carries its own 1,000,000-token free quota, valid for 90 days/)
  assert.match(manual, /NOT permanent/)
  assert.match(manual, /Free Quota Only/)
  assert.match(manual, /REMOVED the free quotas of qwen-plus, qwen-turbo, qwen-max and qwen3-max/)
  assert.match(manual, /\$0\.15 \/ \$0\.47/)
})

test("requesty and vercel-gateway are built-in providers with Settings keys, env fallbacks and public status (§88)", () => {
  assert.match(agentKeys, /requesty: \(\) => \(process\.env\.REQUESTY_API_KEY \|\| ""\)\.trim\(\)/)
  assert.match(agentKeys, /vercelGateway: \(\) => \(process\.env\.VERCEL_AI_GATEWAY_API_KEY \|\| ""\)\.trim\(\)/)
  assert.match(agentKeys, /requesty: st\("requesty"\)/)
  assert.match(agentKeys, /vercelGateway: st\("vercelGateway"\)/)
  assert.match(settingsAgents, /requesty: \(key\) =>\s*fetch\("https:\/\/router\.requesty\.ai\/v1\/models"/)
  assert.match(settingsAgents, /vercelGateway: \(key\) =>\s*fetch\("https:\/\/ai-gateway\.vercel\.sh\/v1\/models"/)
  assert.match(ajustes, /Requesty API key — 200 free requests\/day/)
  assert.match(ajustes, /saveBuiltIn\("requesty"\)/)
  assert.match(ajustes, /removeBuiltIn\("requesty"\)/)
  assert.match(ajustes, /Vercel AI Gateway API key — \$5\/mo free credit/)
  assert.match(ajustes, /saveBuiltIn\("vercelGateway"\)/)
  assert.match(ajustes, /removeBuiltIn\("vercelGateway"\)/)
})

test("the two §88 packages keep their exact verified model order", () => {
  // The search is scoped to each package's own block (same style as
  // §86/§87): the ids were verified at $0 in each provider's live
  // official model catalog on 2026-12-04.
  const blockOf = (name) => {
    const start = agentKeys.indexOf(name)
    assert.ok(start >= 0, "package constant is present in agent-keys")
    return agentKeys.slice(start, agentKeys.indexOf("]", start))
  }
  const packages = [
    { block: blockOf("REQUESTY_FREE_PACKAGE"), order: ["nvidia/nemotron-3-ultra-550b-a55b", "google/gemma-4-31b-it", "nvidia/nemotron-3.5-lightning-30b-a3b"] },
    { block: blockOf("VERCEL_GATEWAY_FREE_PACKAGE"), order: ["nvidia/nemotron-3.5-lightning-free", "recursive/flint-v1.1", "reflection/beam-contributor"] },
  ]
  for (const { block, order } of packages) {
    const positions = order.map((id) => block.indexOf(id))
    assert.ok(positions.every((p) => p >= 0), "every package model id is present in its package block")
    assert.ok(positions.every((p, i) => i === 0 || p > positions[i - 1]), "package models appear in the declared fallback order")
  }
})

test("ai-chat dispatches requesty and vercel-gateway through the shared fallback and signs the answering model (§88)", () => {
  assert.match(chat, /"requesty", "vercel-gateway"/)
  assert.match(chat, /pkg: REQUESTY_FREE_PACKAGE/)
  assert.match(chat, /endpointFor: \(\) => "https:\/\/router\.requesty\.ai\/v1\/chat\/completions"/)
  assert.match(chat, /Requesty is not configured — add the Requesty key in Settings → AGENTS — API KEYS/)
  assert.match(chat, /getBuiltInAgentKey\("requesty"\)/)
  assert.match(chat, /pkg: VERCEL_GATEWAY_FREE_PACKAGE/)
  assert.match(chat, /endpointFor: \(\) => "https:\/\/ai-gateway\.vercel\.sh\/v1\/chat\/completions"/)
  assert.match(chat, /Vercel AI Gateway is not configured — add the Vercel AI Gateway key in Settings → AGENTS — API KEYS/)
  assert.match(chat, /getBuiltInAgentKey\("vercelGateway"\)/)
  assert.match(workspace, /id: "requesty", name: "Requesty"/)
  assert.match(workspace, /id: "vercel-gateway", name: "Vercel AI Gateway"/)
  assert.match(workspace, /"vercel-gateway": "Vercel AI Gateway"/)
  // The room reads the gateway's public status under the participant
  // id: the status payload's "vercelGateway" entry is mirrored once.
  assert.match(workspace, /nextStatuses\["vercel-gateway"\] = gatewayStatus/)
})

test("manual index and section record requesty + vercel ai gateway (§88)", () => {
  assert.match(manual, /§88 REQUESTY \+ VERCEL AI GATEWAY JOIN THE ROOM \(2026-12-04\)/)
  assert.match(manual, /title="88\. REQUESTY \+ VERCEL AI GATEWAY JOIN THE ROOM \(2026-12-04\)"/)
  assert.match(manual, /200 requests per day/)
  assert.match(manual, /ONLY runs the models Requesty marks free/)
  assert.match(manual, /\$5\/month free credit/)
  assert.match(manual, /20 requests per minute, 100 requests per day and 1M tokens per day/)
  assert.match(manual, /do not consume the free credit/)
})

test("netmind is a built-in provider with a Settings key, env fallback and public status (§89)", () => {
  assert.match(agentKeys, /netmind: \(\) => \(process\.env\.NETMIND_API_KEY \|\| ""\)\.trim\(\)/)
  assert.match(agentKeys, /netmind: st\("netmind"\)/)
  assert.match(settingsAgents, /netmind: \(key\) =>\s*fetch\("https:\/\/api\.netmind\.ai\/inference-api\/openai\/v1\/models"/)
  assert.match(ajustes, /NetMind API key — 1,000 free signup credits/)
  assert.match(ajustes, /saveBuiltIn\("netmind"\)/)
  assert.match(ajustes, /removeBuiltIn\("netmind"\)/)
})

test("the §89 netmind package keeps its exact verified model order", () => {
  // The search is scoped to the package's own block (same style as
  // §86–§88): the ids are verified against NetMind's current
  // official model catalog — the most capable DeepSeek first.
  const start = agentKeys.indexOf("export const NETMIND_PACKAGE")
  assert.ok(start >= 0, "package constant is present in agent-keys")
  const block = agentKeys.slice(start, agentKeys.indexOf("]", start))
  const order = ["deepseek-ai/DeepSeek-V4-Pro", "deepseek-ai/DeepSeek-V4.1-Flash", "Qwen/Qwen3.8-Max"]
  const positions = order.map((id) => block.indexOf(id))
  assert.ok(positions.every((p) => p >= 0), "every package model id is present in its package block")
  assert.ok(positions.every((p, i) => i === 0 || p > positions[i - 1]), "package models appear in the declared fallback order")
})

test("ai-chat dispatches netmind through the shared fallback and signs the answering model (§89)", () => {
  assert.match(chat, /"vercel-gateway", "netmind"/)
  assert.match(chat, /pkg: NETMIND_PACKAGE/)
  assert.match(chat, /endpointFor: \(\) => "https:\/\/api\.netmind\.ai\/inference-api\/openai\/v1\/chat\/completions"/)
  assert.match(chat, /NetMind is not configured — add the NetMind key in Settings → AGENTS — API KEYS/)
  assert.match(chat, /getBuiltInAgentKey\("netmind"\)/)
  assert.match(workspace, /id: "netmind", name: "NetMind"/)
  assert.match(workspace, /netmind: "NetMind"/)
})

test("manual index and section record netmind (§89)", () => {
  assert.match(manual, /§89 NETMIND JOINS THE ROOM \(2026-12-04\)/)
  assert.match(manual, /title="89\. NETMIND JOINS THE ROOM \(2026-12-04\)"/)
  assert.match(manual, /its OWN package/)
  assert.match(manual, /1,000 free credits on signup/)
  assert.match(manual, /one-time signup credit, NOT a permanent free tier/)
  assert.match(manual, /no credit card needed/)
  assert.match(manual, /does not publish an expiry date/)
})

test("every agent carries its own specialty color (§90)", () => {
  assert.match(workspace, /const AGENT_COLORS: Record<ProviderId, string>/)
  for (const entry of ['deepseek: "#4D6BFE"', 'openai: "#10A37F"', 'anthropic: "#E0815F"', 'gemini: "#669DF6"', 'xai: "#9CA3AF"', 'openrouter: "#8A8FF8"', 'zai: "#22D3EE"', 'groq: "#F55036"', 'cloudflare: "#EAB308"', 'antigravity: "#B388FF"', 'siliconflow: "#7C4DFF"', 'mistral: "#FF8A00"', 'cohere: "#F472B6"', 'pollinations: "#84CC16"', 'scaleway: "#C026D3"', 'alibaba: "#FF5C1A"', 'requesty: "#FB7185"', '"vercel-gateway": "#FAFAFA"', 'netmind: "#0EA5E9"']) {
    assert.ok(workspace.includes(entry), "agent color present: " + entry)
  }
  // The color paints the name, the avatar and the bubble frame
  assert.match(workspace, /backgroundColor: AGENT_COLORS\[agent\.id\] \+ "1f"/)
  assert.match(workspace, /boxShadow: "inset 0 0 0 1px " \+ AGENT_COLORS\[agent\.id\] \+ "59"/)
  assert.match(workspace, /fontSize: Math\.round\(18 \* fontScale\) \+ "px", lineHeight: 1\.5/)
})

test("the team dropdown lists every agent with name, switch and quota light (§90)", () => {
  assert.match(workspace, /teamMenuOpen/)
  assert.match(workspace, /ALL AGENTS/)
  assert.match(workspace, /aria-haspopup="true"/)
  assert.match(workspace, /renderQuotaLight\(agent\.id\)/)
  assert.match(workspace, /Enciende 1, 2 o 3 agentes/)
  // Unconfigured agents stay visible as "Needs key" and cannot be switched on
  assert.match(workspace, /state: "needs-key", label: "Needs key"/)
})

test("quota lights count only against limits documented in §82–§89 (§90)", () => {
  assert.match(workspace, /openrouter: \{ limit: 50, period: "day" \}/)
  assert.match(workspace, /groq: \{ limit: 1000, period: "day" \}/)
  assert.match(workspace, /siliconflow: \{ limit: 100, period: "day" \}/)
  assert.match(workspace, /cohere: \{ limit: 1000, period: "month" \}/)
  assert.match(workspace, /requesty: \{ limit: 200, period: "day" \}/)
  assert.match(workspace, /"vercel-gateway": \{ limit: 100, period: "day" \}/)
  // Local per-agent counter, bumped only on a successful reply
  assert.match(workspace, /USAGE_KEY = "copiloto_agent_usage_v1"/)
  assert.match(workspace, /bumpUsage\(id\); setUsageTick/)
  // Red state says when the agent can be used again
  assert.match(workspace, /Quota used up — usable again " \+ quotaResetLabel\(rule\)/)
  // Non-request quotas are provider-counted notes, never local counters
  assert.match(workspace, /cloudflare: "10,000 Neurons\/day — counted by Cloudflare \(§83\)"/)
  assert.match(workspace, /alibaba: "1M tokens per model · 90 days \(§87\)"/)
})

test("the local record is automatic, temporary and keeps events for instant catch-up (§90)", () => {
  assert.match(workspace, /m\.role === "user" \|\| m\.role === "assistant" \|\| m\.role === "event"/)
  assert.match(workspace, /archivedLocalRef/)
  // Once the summary is the record, the temporary copy is cleared and never rewritten
  assert.match(workspace, /if \(archivedLocalRef\.current\.has\(id\)\) return/)
  assert.match(workspace, /localStorage\.removeItem\(localKey\(threadId\)\)/)
})

test("make summary sends the thread to the agent Miguel designated and saves only the summary (§90)", () => {
  assert.match(workspace, /Make summary/)
  assert.match(workspace, /CLOSING SUMMARY — PERMANENT RECORD/)
  assert.match(workspace, /SESSION SUMMARY — PERMANENT RECORD/)
  assert.match(workspace, /summaryAgent/)
  assert.match(workspace, /the ONLY permanent record of this session/)
  // A failed cloud save keeps the local copy and says so
  assert.match(workspace, /The summary was written but could not be saved to Copilot storage\. The temporary local copy was kept/)
})

test("messages render formatted — code as code — with a dependency-free renderer (§90)", () => {
  assert.match(workspace, /function renderFormatted\(content: string\)/)
  assert.match(workspace, /line\.startsWith\("```"\)/)
  assert.match(workspace, /renderInline/)
  assert.match(workspace, /text-\[18px\] leading-7/)
  assert.match(workspace, /Legacy · unverified/)
  assert.match(workspace, /w-full max-w-full px-2 py-1\.5/)
  assert.match(workspace, /style=\{\{ background: "transparent" \}\}/)
  assert.match(workspace, /\{renderFormatted\(message\.content\)\}/)
})

test("the room opens wide on large screens (§90)", () => {
  assert.match(workspace, /2xl:max-w-\[1680px\]/)
  assert.match(workspace, /overflow-y-auto border-r border-slate-800 bg-\[#0B2440\] p-3 md:flex/)
})

test("on desktop the app leaves the phone column; on phone it is the same, a little bigger (§90)", () => {
  // The cap that made the column, still the base rule for phones
  assert.match(crmStyles, /\.crmx \.crmx-app\{max-width:480px;margin:0 auto/)
  // Desktop override at the end of the sheet
  assert.match(crmStyles, /@media \(min-width:1024px\)/)
  assert.match(crmStyles, /\.crmx \.crmx-app\{max-width:1560px\}/)
  assert.match(crmStyles, /\.crmx nav\.bottom\{max-width:1560px\}/)
  assert.match(crmStyles, /\.crmx \.amanipanel\{width:min\(920px,calc\(100vw - 64px\)\);height:min\(80dvh,780px\)\}/)
  assert.match(crmStyles, /\.crmx \.tdwrap\{max-width:1120px\}/)
  // Phone: same elements, slightly less margin
  assert.match(crmStyles, /\.crmx main\{flex:1;padding:12px 8px 88px;overflow:auto\}/)
  assert.match(crmStyles, /width:min\(460px,calc\(100vw - 10px\)\)/)
})

test("manual index and section record the screen package and the desktop layout (§90)", () => {
  assert.match(manual, /§90 THE ROOM'S SCREEN & THE APP ON A COMPUTER/)
  assert.match(manual, /title="90\. THE ROOM'S SCREEN & THE APP ON A COMPUTER/)
  assert.match(manual, /token-by-token streaming is NOT part of this package/)
  assert.match(manual, /480px before → 1560px after/)
  assert.match(manual, /370px → 380px/)
  assert.match(manual, /Make summary/)
})

test("every agent carries the verified link to its key page — room dropdown and Settings (§90)", () => {
  const links = {
    deepseek: "https://platform.deepseek.com/api_keys",
    openai: "https://platform.openai.com/api-keys",
    anthropic: "https://console.anthropic.com/settings/keys",
    gemini: "https://aistudio.google.com/apikey",
    xai: "https://console.x.ai",
    openrouter: "https://openrouter.ai/settings/keys",
    zai: "https://z.ai/manage-apikey/apikey-list",
    groq: "https://console.groq.com/keys",
    cloudflare: "https://dash.cloudflare.com/profile/api-tokens",
    siliconflow: "https://cloud.siliconflow.com/account/ak",
    mistral: "https://console.mistral.ai/api-keys",
    cohere: "https://dashboard.cohere.com/api-keys",
    pollinations: "https://enter.pollinations.ai",
    scaleway: "https://console.scaleway.com/iam/api-keys",
    alibaba: "https://modelstudio.console.alibabacloud.com/ap-southeast-1/settings/api-key",
    requesty: "https://app.requesty.ai",
    netmind: "https://power.netmind.ai",
  }
  for (const [id, url] of Object.entries(links)) {
    assert.ok(workspace.includes(url), "workspace AGENT_KEY_LINKS missing " + id + " " + url)
    assert.ok(ajustes.includes(url), "ajustes key link missing " + id + " " + url)
  }
  // Vercel AI Gateway's key lives in Miguel's Vercel dashboard; Antigravity links to the Gemini key page it runs on
  assert.ok(workspace.includes("https://vercel.com/dashboard"))
  assert.ok(ajustes.includes("https://vercel.com/dashboard"))
  assert.match(workspace, /antigravity: "https:\/\/aistudio\.google\.com\/apikey"/)
  assert.match(workspace, /AGENT_KEY_LINKS\[agent\.id\]/)
  assert.match(workspace, /Get key ↗/)
  assert.match(ajustes, /keyUrl=/)
  assert.match(ajustes, /Get key ↗/)
  // NVIDIA is NOT a mounted provider (Miguel's decision, §90): no built-in id, no Settings field
  assert.doesNotMatch(agentKeys, /\| "nvidia"/)
  assert.doesNotMatch(ajustes, /saveBuiltIn\("nvidia"\)/)
})

test("Settings classifies the agent keys behind one dropdown — only the picked agent's form opens (§90)", () => {
  assert.match(ajustes, /const \[agentPick, setAgentPick\] = useState<string>\("gemini"\)/)
  assert.match(ajustes, /<select value=\{agentPick\}/)
  for (const id of ["amani", "meta", "gemini", "deepseek", "anthropic", "openai", "xai", "openrouter", "zai", "groq", "cloudflare", "siliconflow", "mistral", "cohere", "pollinations", "scaleway", "alibaba", "requesty", "vercelGateway", "netmind"]) {
    assert.ok(ajustes.includes('<option value="' + id + '">'), "missing option " + id)
    assert.ok(ajustes.includes('{agentPick === "' + id + '" && ('), "form not gated for " + id)
  }
  const gates = ajustes.match(/agentPick ===/g) || []
  assert.equal(gates.length, 20)
})

test("manual §90 records the key websites, the Settings dropdown and the NVIDIA decision", () => {
  assert.match(manual, /EVERY AGENT CARRIES ITS KEY WEBSITE/)
  assert.match(manual, /SETTINGS KEYS ARE CLASSIFIED/)
  assert.match(manual, /NVIDIA — EVALUATED AND NOT MOUNTED/)
  assert.match(manual, /testing and evaluation only, not production/)
})

test("settings sheet always shows its way back — fixed header with Back and close (§91)", () => {
  // The sheet opts into the fixed-header architecture (same pattern as the message sheet)
  assert.match(ajustes, /className="sheet setsheet"/)
  assert.match(ajustes, /className="setsheet-head"/)
  assert.match(ajustes, /className="setsheet-scroll"/)
  // In the fixed header: title, a Back button and the ✕ — BOTH close without saving
  const head = ajustes.slice(ajustes.indexOf('className="setsheet-head"'), ajustes.indexOf('className="setsheet-scroll"'))
  assert.match(head, /tx\("Settings"\)/)
  assert.match(head, /tx\("Back"\)/)
  assert.match(head, /aria-label=\{tx\("Close"\)\}/)
  assert.equal((head.match(/onClick=\{close\}/g) || []).length, 2)
  // The header is rendered OUTSIDE (before) the scrolling content, so it can never scroll away
  assert.ok(ajustes.indexOf('className="setsheet-head"') < ajustes.indexOf('className="setsheet-scroll"'))
  // Document Information and Payment Info live INSIDE the scroll — covered by the same fixed exit
  const scroll = ajustes.slice(ajustes.indexOf('className="setsheet-scroll"'))
  assert.match(scroll, /DOCUMENT INFORMATION/)
  assert.match(scroll, /PAYMENT INFO/)
  // CSS: flex column, header fixed outside the scroll, only the middle scrolls (mirrors .msgsheet)
  assert.match(crmStyles, /\.crmx \.sheet\.setsheet\{display:flex;flex-direction:column;overflow:hidden\}/)
  assert.match(crmStyles, /\.crmx \.sheet\.setsheet::before\{flex:none\}/)
  assert.match(crmStyles, /\.crmx \.setsheet-head\{flex:none;position:relative;z-index:100;background:var\(--bg\)\}/)
  assert.match(crmStyles, /\.crmx \.setsheet-scroll\{flex:1;min-height:0;overflow-y:auto/)
})

test("manual index and section record the settings way-back fix (§91)", () => {
  assert.match(manual, /§91 SETTINGS ALWAYS HAS A WAY BACK/)
  assert.match(manual, /title="91\. SETTINGS ALWAYS HAS A WAY BACK/)
  assert.match(manual, /NO way to go back/)
  assert.match(manual, /FIXED outside the scroll/)
  assert.match(manual, /the key checks land somewhere/)
})

test("settings key checks never park on Checking… — a failed load lands on a definite state (§91)", () => {
  // All three checking sections (TomTom, agent keys, service keys) carry the failure state
  assert.equal((ajustes.match(/const \[loadFailed, setLoadFailed\] = useState\(false\)/g) || []).length, 3)
  // A failed/exception load sets it; a successful one clears it
  assert.ok((ajustes.match(/setLoadFailed\(true\)/g) || []).length >= 5)
  assert.ok((ajustes.match(/setLoadFailed\(false\)/g) || []).length >= 3)
  // Every key field receives the definite "failed" state instead of eternal null (17 agent fields + 3 service fields)
  assert.equal((ajustes.match(/loadFailed \? "failed" : null/g) || []).length, 21)
  // The field renders the failure honestly, and Remove appears only for a CONFIRMED active key
  assert.match(ajustes, /props\.configured === "failed" \? tx\("Could not check this key — close and reopen Settings to try again\."\)/)
  assert.match(ajustes, /props\.configured === true/)
  // The TomTom line and the section-level status lines have their own definite failure text
  assert.match(ajustes, /Could not check the TomTom key — close and reopen Settings to try again\./)
  assert.match(ajustes, /Could not check the access switch — close and reopen Settings to try again\./)
})

test("the per-turn payload is pinned brief + rolling summary + the new message — never the full history (§92)", () => {
  assert.match(workspace, /const STANDING_BRIEF = \[/)
  assert.match(salaContext, /\[BRIEF FIJADO\]/)
  assert.match(salaContext, /\[RESUMEN RODANTE DE ESTA CONVERSACIÓN\]/)
  assert.match(salaContext, /\[HISTORIAL RECIENTE DE ESTA CONVERSACIÓN\]/)
  assert.match(workspace, /const buildTurnPayload = \(userText: string\)/)
  // The payload is built ONCE per turn and shared by every agent called in it
  assert.match(workspace, /const replyContext = opts\?\.replyTo \?/)
  assert.match(workspace, /const turnPayload = buildTurnPayload\(replyContext\)/)
  assert.match(workspace, /Quoted message:/)
  assert.match(workspace, /requestAgent\(id, turnPayload,/)
  // The full-transcript builder survives ONLY for the §90 closing summary
  assert.match(workspace, /const transcriptForClosing = /)
  assert.match(workspace, /transcriptForClosing\(\[\.\.\.messages, brief\]\)/)
  assert.doesNotMatch(workspace, /transcriptFor\(/)
  assert.doesNotMatch(workspace, /transcriptFor\(items\)/)
})

test("all agents are called in parallel in one round — the call starts before any bookkeeping (§92)", () => {
  assert.match(workspace, /await Promise\.all\(activeIds\.filter\(\(id\) => !unconfiguredIds\.includes\(id\)\)\.map\(\(id\) => runOne\(id\)\)\)/)
  // The provider call starts FIRST, in the same tick; the "started" event never delays it
  assert.match(workspace, /const rawPromise = callAgent\(id,/)
  assert.ok(workspace.indexOf("const rawPromise = callAgent(id,") < workspace.indexOf('AGENT_NAMES[id] + " empezó a trabajar"'), "the provider call starts before the started event is recorded")
  // No sequential per-agent loop survives in the send flow
  assert.doesNotMatch(workspace, /for \(const id of order\) await runOne/)
})

test("no prompt or brief instructs a per-message coordination report (§92)", () => {
  assert.doesNotMatch(workspace, /\[COORDINATOR BRIEF\]/)
  assert.doesNotMatch(workspace, /FINAL ARCHIVE SUMMARY/)
  assert.doesNotMatch(chat, /provide the final report/)
  assert.doesNotMatch(chat, /Reconcile agreement and disagreement/)
  assert.doesNotMatch(chat, /Respond in sequence to the conversation so far/)
  assert.doesNotMatch(chat, /synthesize prior contributions/)
  // Synthesis exists ONLY on the owner's explicit request or at the closing summary
  assert.match(chat, /Synthesize the team ONLY when the owner explicitly asks/)
  assert.match(chat, /synthesize the team only when the owner explicitly asks/)
  assert.match(workspace, /The coordinator synthesizes the team ONLY when Miguel explicitly asks/)
})

test("the direct answer form is pinned and reaches every server room prompt (§92)", () => {
  assert.match(workspace, /every agent answers directly, in one parallel round — answer first/)
  assert.match(chat, /const FAST_RESPONSE_FORM =/)
  assert.match(chat, /FAST RESPONSE FORM \(§92 \+ §151\): This room is a WhatsApp-style conversation/)
  assert.match(chat, /the answer or result FIRST/)
  assert.match(chat, /No process narration/)
  assert.ok((chat.match(/FAST_RESPONSE_FORM \+ svcCtx/g) || []).length >= 16, "FAST_RESPONSE_FORM reaches every provider dispatch")
})

test("the rolling summary is system-built, capped, persisted with the topic and read back (§92)", () => {
  assert.match(workspace, /function buildRollingSummary\(/)
  assert.match(workspace, /ROLLING_SUMMARY_CAP = 2500/)
  assert.match(workspace, /topicMemory\.rollingSummary = rolling/)
  assert.match(workspace, /topic_memory\?\.rollingSummary/)
  assert.match(workspace, /readLocalRollingSummary/)
  // A plain save preserves the §90 closing record instead of wiping it
  assert.match(workspace, /closingRecordRef/)
  assert.match(workspace, /topicMemory\.summary = closing\.summary/)
})

test("antigravity's one-shot brief carries the pinned brief and rolling summary, not the transcript (§92)", () => {
  assert.match(chat, /content\.startsWith\("\[STANDING BRIEF"\)/)
  assert.match(chat, /!content\.startsWith\("\[ROLLING SUMMARY"\)/)
  assert.match(chat, /SHARED ROOM CONTEXT/)
  assert.doesNotMatch(chat, /SHARED ROOM TRANSCRIPT/)
})

test("manual index and section record the fast room (§92)", () => {
  assert.match(manual, /§92 THE ROOM ANSWERS FAST/)
  assert.match(manual, /title="92\. THE ROOM ANSWERS FAST/)
  assert.match(manual, /rolling summary/)
  assert.match(manual, /in parallel/)
  assert.match(manual, /never re-sent/)
})
test("every key field shows its light — green when the status check confirms the key (§93)", () => {
  // The dot rides in the shared key-field component and is driven by the
  // SAME configured state as the status text (§91) — no parallel system.
  assert.match(ajustes, /className="notebox keystat"/)
  assert.match(ajustes, /props\.configured === true \? "keydot ok" : props\.configured === "failed" \? "keydot bad" : "keydot"/)
  // Custom-agent rows show the same dot beside each name.
  assert.match(ajustes, /a\.configured \? "keydot ok" : "keydot"/)
  // The colors: green is the app's positive green, red is the due/danger tone.
  assert.match(crmStyles, /\.crmx \.keydot\{display:inline-block;width:10px;height:10px;border-radius:50%/)
  assert.match(crmStyles, /\.crmx \.keydot\.ok\{background:var\(--n1-pos-7\)\}/)
  assert.match(crmStyles, /\.crmx \.keydot\.bad\{background:var\(--due\)\}/)
  assert.match(crmStyles, /\.crmx \.notebox\.keystat\{display:flex;align-items:center;gap:8px\}/)
})

test("manual index and section record the key light (§93)", () => {
  assert.match(manual, /§93 EVERY KEY SHOWS ITS LIGHT/)
  assert.match(manual, /title="93\. EVERY KEY SHOWS ITS LIGHT/)
  assert.match(manual, /does not place a test call to the provider/)
})


test("Sala agents distinguish supplied-information analysis from research and work proactively (§94)", () => {
  assert.match(workspace, /CLARIFY ONLY WHEN NEEDED/)
  assert.match(workspace, /analyze that material first; do not launch unrelated research/)
  assert.match(workspace, /investigate proactively within the active project/)
  assert.match(workspace, /plan, draft, design, code, and test/)
  assert.match(chat, /Choose the right work mode/)
  assert.match(chat, /If Miguel supplies information and asks for analysis/)
  assert.match(chat, /If he asks you to investigate/)
  assert.match(chat, /If he asks you to build, design, write, architect, code, or test/)
})

test("Sala specialist roles are clear, flexible and evidence-bound (§94)", () => {
  assert.match(chat, /muse: "SPECIALTY: team coordination, continuity/)
  assert.match(chat, /deepseek: "SPECIALTY: software engineering, system architecture/)
  assert.match(chat, /anthropic: "SPECIALTY: product and visual design, UX\/UI/)
  assert.match(chat, /gemini: "SPECIALTY: research, accounting, tax and finance analysis/)
  assert.match(chat, /xai: "SPECIALTY: independent second opinion, adversarial review/)
  assert.match(chat, /flexible generalist support/)
  assert.match(chat, /Do not claim capabilities the selected model or route does not provide/)
})

test("Sala prompt states privacy and approval boundaries without granting external disclosure (§94)", () => {
  assert.match(workspace, /permission to investigate is not permission to disclose/)
  assert.match(workspace, /unless Miguel explicitly authorizes that specific destination and purpose/)
  assert.match(chat, /PRIVACY IS A HARD BOUNDARY/)
  assert.match(chat, /stop before transmission and ask/)
  assert.match(chat, /no live messages, customer-data changes, payments, credential changes, migrations, merge, or production deployment/)
})


test("live status never labels a silent provider as actively reading or editing (§95)", () => {
  assert.match(workspace, /const freshSignal = Boolean\(lastMovementAt\[id\] && nowTick - \(lastMovementAt\[id\] as number\) <= 5000\)/)
  assert.match(workspace, /label: "Generando respuesta"/)
  assert.match(workspace, /label: "Esperando señal"/)
  assert.match(workspace, /tag: freshSignal \? "Generando respuesta" : "Esperando respuesta"/)
  assert.doesNotMatch(workspace, /tag: touch \? "Editando" : "Leyendo"/)
})

test("reported agent filenames and replies are not presented as verified live repository edits (§95)", () => {
  assert.match(workspace, /REPORTED · NOT LIVE FILE/)
  assert.match(workspace, /This is the agent's reply\. The filename was reported by the agent/)
  assert.match(workspace, /REPORTED FILE REFERENCES/)
  assert.match(workspace, /mentioned by \{AGENT_NAMES\[touch\.agentId\]\}/)
  assert.match(workspace, /Agent response · .*not a repository editor/)
  assert.doesNotMatch(workspace, /sala-live-cursor/)
  assert.doesNotMatch(workspace, /Live Share/)
})

test("live activity indicator only pulses on a fresh provider signal (§95)", () => {
  assert.match(workspace, /Recent provider signal/)
  assert.match(workspace, /Waiting for provider response/)
  assert.match(workspace, /No active work · recent activity history/)
  assert.doesNotMatch(workspace, /animate-pulse rounded-full bg-rose-500/)
})


test("Amani Gateway polling waits for an authenticated cloud topic and stops on auth failures (§95)", () => {
  assert.match(workspace, /if \(!threadId \|\| cloudState !== "saved"\) return/)
  assert.match(workspace, /res\.status === 401 \|\| res\.status === 403/)
  assert.match(workspace, /stopped = true/)
  assert.match(workspace, /Reopen this topic after access is restored/)
  assert.match(workspace, /setInterval\(\(\) => \{ if \(!stopped\) void pullBridgeReplies\(\) \}, 20000\)/)
  assert.doesNotMatch(workspace, /reintentando cada 4s/)
})


test("live activity summary counts response generation and waiting separately from agent-reported work (§95)", () => {
  assert.match(workspace, /"Generando respuesta": 0, "Esperando respuesta": 0/)
  assert.match(workspace, /generating responses · .*waiting for provider/)
  assert.match(workspace, /reported edits · .*reported reads · .*reported tests/)
  assert.match(workspace, /replies posted/)
})
