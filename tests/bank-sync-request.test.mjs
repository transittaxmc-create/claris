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

test("(a2) SYNC POST pins the session to the OWNER, not just any signed-in account", () => {
  // El ID del dueño vive solo en el servidor, en su variable de entorno.
  assert.match(route, /process\.env\.CRM_OWNER_USER_ID/)
  assert.match(route, /error: "crm_owner_not_configured"/)
  assert.match(route, /error: "forbidden"/)
  assert.match(route, /status: 403/)
  // La comparación sub === dueño ocurre DESPUÉS de validar la sesión y
  // ANTES de crear el cliente privilegiado y de cualquier escritura:
  // una cuenta autenticada que no sea el dueño nunca llega a la marca.
  const claimsAt = route.indexOf("auth.getClaims()")
  const ownerAt = route.indexOf("CRM_OWNER_USER_ID")
  const compareAt = route.indexOf("userId !== ownerId")
  const adminAt = route.indexOf("crmSupabaseAdmin()")
  const writeAt = route.indexOf(".upsert(")
  assert.ok(claimsAt >= 0 && ownerAt > claimsAt)
  assert.ok(compareAt > ownerAt && adminAt > compareAt && writeAt > adminAt)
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

test("(b2) A failed SYNC POST is VISIBLE in the UI, never painted as a fresh sync", () => {
  // syncNow ya no ignora el resultado del POST: lo captura y lo refleja.
  assert.match(ui, /const requested = await requestPlaidSync\(true\)/)
  assert.match(ui, /setSyncRequestFailed\(!requested\)/)
  // El aviso existe en el render, con su texto claro para el conductor.
  assert.match(ui, /syncRequestFailed && \(/)
  assert.match(ui, /The sync request was not accepted, so the bank data below was not refreshed/)
  // Sin marca aceptada no se programa el polleo que presentaría los
  // datos viejos como si la bajada viniera en camino.
  const guardAt = ui.indexOf("if (requested) {")
  const pollAt = ui.indexOf("window.setTimeout(() => void fetchBank(), 25000)")
  assert.ok(guardAt >= 0 && pollAt > guardAt)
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
