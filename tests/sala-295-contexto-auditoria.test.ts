import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { conversationCodeAuditContext, isFullAccessRefusal } from "../lib/crm/agent-full-tools.ts"
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8")

test("§295 foto Miguel: contexto auditoría + «Tú tienes access» = lote precargado", () => {
  const msgs = [
    { role: "assistant", content: "1. El archivo del Chat de CRM. 2. Cualquier error de consola." },
    { role: "user", content: "Tú tienes access" },
  ]
  assert.equal(conversationCodeAuditContext(msgs), true)
  assert.equal(conversationCodeAuditContext([{ role: "user", content: "hola, ¿qué hora es?" }]), false)
})

test("§295 negativa ChatGPT detectada y guard sin condición de último mensaje", () => {
  assert.equal(isFullAccessRefusal("No tengo acceso directo a los archivos o al sistema. Necesito que me envíes el archivo del Chat de CRM y cualquier error de consola."), true)
  const route = read("app/api/ai-chat/route.ts")
  assert.match(route, /const refusal = !calls\.length && isFullAccessRefusal\(cleanText\)/)
  assert.match(route, /conversationCodeAuditContext/)
  assert.match(route, /attemptTimeoutMs: 45000/)
})
