import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
  CRM_CHAT_AUDIT_BATCH,
  isAuditReadablePath,
  isCodeAuditInstruction,
  redactAuditSecrets,
  sliceRepoReadRange,
} from "../lib/crm/agent-full-tools.ts"

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8")

test("§292 allowlist: código sí, secretos/env/traversal no", () => {
  assert.equal(isAuditReadablePath("components/copiloto/crm/mensajes.tsx"), true)
  assert.equal(isAuditReadablePath("app/api/crm/send/route.ts"), true)
  assert.equal(isAuditReadablePath("supabase/migrations/20261129020000_x.sql"), true)
  assert.equal(isAuditReadablePath("package.json"), true)
  assert.equal(isAuditReadablePath(".env"), false)
  assert.equal(isAuditReadablePath(".env.local"), false)
  assert.equal(isAuditReadablePath("lib/secret-keys.ts"), false)
  assert.equal(isAuditReadablePath("../etc/passwd"), false)
  assert.equal(isAuditReadablePath("app/../../.env"), false)
  assert.equal(isAuditReadablePath("public/logo.png"), false)
  assert.equal(isAuditReadablePath("components/copiloto/crm/mensajes.tsx"), true)
})

test("§292 redacción: llaves fuera, lógica intacta", () => {
  const src = 'const apiKey = "sk-1234567890abcdefghij"\nfetch(url, { headers: { Authorization: "Bearer abcdefghijklmnop" } })\nconst total = fare + toll'
  const out = redactAuditSecrets(src)
  assert.doesNotMatch(out, /sk-1234|abcdefghijklmnop/)
  assert.match(out, /REDACTED/)
  assert.match(out, /const total = fare \+ toll/)
})

test("§292 orden de auditoría de código y lote Chat CRM", () => {
  assert.equal(isCodeAuditInstruction("auditoría completa de la app, lectura de código por lotes empezando por el Chat de CRM"), true)
  assert.equal(isCodeAuditInstruction("Full access"), true)
  assert.ok(CRM_CHAT_AUDIT_BATCH.includes("components/copiloto/crm/mensajes.tsx"))
  assert.ok(CRM_CHAT_AUDIT_BATCH.some((p) => p.includes("send")))
  assert.ok(CRM_CHAT_AUDIT_BATCH.every((p) => isAuditReadablePath(p)))
})

test("§292 rangos completos sin huecos en archivo grande", () => {
  const content = Array.from({ length: 3000 }, (_, i) => `line ${i + 1} ${"x".repeat(40)}`).join("\n")
  let start: number | undefined = 1
  let seen = 0
  while (start !== undefined) {
    const r = sliceRepoReadRange(content, { startLine: start })
    seen = r.endLine
    if (r.nextStartLine === null) break
    start = r.nextStartLine
  }
  assert.equal(seen, 3000)
})

test("§292 servidor: sin corte 12k, árbol recursivo, lote DeepSeek, datos denegados", () => {
  const serviceKeys = read("lib/crm/service-keys.ts")
  assert.doesNotMatch(serviceKeys, /content\.slice\(0, 12000\)/)
  const executor = read("lib/crm/full-tool-executor.ts")
  assert.match(executor, /git\/trees\/\$\{treeSha\}\?recursive=1/)
  assert.match(executor, /nextOffset/)
  assert.match(executor, /preloadCodeAuditBatch/)
  assert.doesNotMatch(executor, /does not inherit/)
  assert.match(executor, /DENIED supabase_query: client\/money data/)
  assert.match(executor, /isAuditReadablePath\(p\)/)
  const route = read("app/api/ai-chat/route.ts")
  assert.match(route, /preloadCodeAuditBatch\(provider, threadId\)/)
  assert.match(route, /provider !== "muse" && \(isCodeAuditInstruction/)
})
