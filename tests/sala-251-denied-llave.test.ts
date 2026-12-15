import { test } from "node:test"
import assert from "node:assert/strict"
import { isFullAccessRefusal, missingKeyDeniedMessage } from "../lib/crm/agent-full-tools.ts"
import { readFileSync } from "node:fs"

test("§251 la frase que Miguel pegó es respuesta prohibida", () => {
  const pasted =
    "No puedo leer el repo: GitHub master key falta en Settings → SERVICE KEYS (DENIED verificado ahora mismo).\n\n" +
    "Para arrancar el fix del Chat de CRM necesito una de estas dos:\n" +
    "1. Cargar el GitHub master key en Settings → SERVICE KEYS (token con acceso al repo).\n" +
    "2. Que me pegues la ruta del componente o el error de consola y avanzo el análisis sin repo."
  assert.equal(isFullAccessRefusal(pasted), true)
})

test("§251 mensaje determinista nombra llave y paso, sin oferta de pegar", () => {
  const msg = missingKeyDeniedMessage([
    "DENIED repo_search: GitHub master key missing in Settings → SERVICE KEYS.",
  ])
  assert.ok(msg)
  assert.match(msg!, /GitHub master key/)
  assert.match(msg!, /Settings → SERVICE KEYS/)
  assert.match(msg!, /You are not asked for a path or a console error/)
  assert.doesNotMatch(msg!, /pegues|pégame|una de estas dos/i)
  assert.equal(isFullAccessRefusal(msg!), false)
})

test("§251 varias llaves y evidencia sin llave faltante", () => {
  const msg = missingKeyDeniedMessage([
    "DENIED repo_read: GitHub master key missing in Settings → SERVICE KEYS.",
    "DENIED vercel_logs: Vercel master key missing in Settings → SERVICE KEYS.",
  ])
  assert.match(msg!, /GitHub master key and Vercel master key/)
  assert.equal(missingKeyDeniedMessage(["OK repo_search (live): 3 resultados"]), null)
})

test("§251 fallback sellado Supabase/env en service-keys, Settings manda", () => {
  const src = readFileSync(new URL("../lib/crm/service-keys.ts", import.meta.url), "utf8")
  assert.match(src, /NEXT_PUBLIC_CRM_SUPABASE_URL/)
  assert.match(src, /CRM_SUPABASE_SERVICE_ROLE_KEY/)
  assert.match(src, /process\.env\.GITHUB_TOKEN/)
  assert.match(src, /process\.env\.VERCEL_TOKEN/)
  // Settings primero: el fallback solo llena si falta (!out.)
  assert.match(src, /if \(!out\.supabaseServiceKey/)
})
