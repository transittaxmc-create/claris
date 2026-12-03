import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const route = readFileSync(new URL("../app/api/bank/sync-request/route.ts", import.meta.url), "utf8")
const ui = readFileSync(new URL("../components/copiloto/cash-flow-register.tsx", import.meta.url), "utf8")

test("(a) SYNC POST requires the CRM owner session before anything is written", () => {
  assert.match(route, /crmSupabaseServer\(\)/)
  assert.match(route, /supabase\.auth\.getClaims\(\)/)
  assert.match(route, /\(data\?\.claims as \{ sub\?: string \} \| undefined\)\?\.sub/)
  assert.match(route, /error: "unauthorized"/)
  assert.match(route, /status: 401/)
  // La sesión se verifica ANTES de crear el cliente privilegiado y de escribir.
  const claimsAt = route.indexOf("auth.getClaims()")
  const adminAt = route.indexOf("crmSupabaseAdmin()")
  const writeAt = route.indexOf(".upsert(")
  assert.ok(claimsAt >= 0 && adminAt > claimsAt && writeAt > adminAt)
})

test("(b) SYNC POST upserts the mark into bank_state row sync_request, server-side only", () => {
  assert.match(route, /crmSupabaseAdmin/)
  assert.match(route, /from "@\/lib\/crm\/supabase-admin"/)
  assert.match(route, /\.from\(TABLE\)/)
  assert.match(route, /const TABLE = "bank_state"/)
  assert.match(route, /const ROW_ID = "sync_request"/)
  assert.match(route, /\.upsert\(\{ id: ROW_ID, data: \{ requested_at: now \}, updated_at: now \}, \{ onConflict: "id" \}\)/)
  // La marca nace en el servidor (un solo escritor, formato ISO de JS):
  // nunca viene del body ni de parámetros del llamante.
  assert.match(route, /const now = new Date\(\)\.toISOString\(\)/)
  assert.doesNotMatch(route, /req\.json|request\.json|searchParams/)
  // Respuesta compatible con el botón actual.
  assert.match(route, /NextResponse\.json\(\{ ok: true, requested_at: now \}\)/)
})

test("The Blob is gone as the request mechanism and no credential lives in the route", () => {
  assert.doesNotMatch(route, /@vercel\/blob/)
  assert.doesNotMatch(route, /BLOB_READ_WRITE_TOKEN/)
  assert.doesNotMatch(route, /sb_secret_|eyJ[A-Za-z0-9_-]{20,}/)
  // La llave de servidor la lee el helper del CRM desde su variable de
  // entorno (CRM_SUPABASE_SERVICE_ROLE_KEY); la ruta no la nombra en claro.
  assert.doesNotMatch(route, /process\.env\.CRM_SUPABASE_SERVICE_ROLE_KEY/)
})

test("GET is eliminated: no legitimate consumer remains", () => {
  assert.doesNotMatch(route, /export async function GET/)
  assert.match(route, /export async function POST/)
  // Verificado en el repo: la UI solo hace POST a esta ruta; el trabajador
  // de la VM lee la marca directo de bank_state vía crm_store.
  assert.match(ui, /fetch\("\/api\/bank\/sync-request", \{\s*method: "POST"/)
})
