/** §279 — Miguel 2026-12-16 08:11 EST, foto iPhone 8:10: botón
 *  AGENTS pegado en «Abriendo…» y banner genérico «Cloud sync
 *  problem». Causas: el click mutaba el DOM sin restauración y la
 *  navegación descargaba el bundle frío de la Sala (~1 MB JS); el
 *  pull de nube no tenía timeout y tragaba la causa exacta; el
 *  servidor leía en serie. Esta suite fija el arreglo. */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { cloudPullErrorText, crmSyncBanner } from "../lib/crm/sync-state.ts"

let n = 0
const eq = (a: unknown, b: unknown, label: string) => { assert.deepEqual(a, b, label); n++ }
const ok = (v: unknown, label: string) => { assert.ok(v, label); n++ }
const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8")

// 1. Causa exacta por tipo de fallo, nunca el genérico.
ok(cloudPullErrorText({ status: 401, code: "unauthorized", timedOut: false }).includes("sign-in on this phone expired"), "401 nombra sesión vencida")
ok(cloudPullErrorText({ status: 0, code: "timeout", timedOut: true }).includes("did not answer in 12 seconds"), "timeout nombra los 12 s")
ok(cloudPullErrorText({ status: 502, code: "crm_read_failed", timedOut: false }).includes("(502)"), "502 nombra el código")
ok(cloudPullErrorText({ status: 0, code: "network", timedOut: false }).includes("No connection"), "red nombra conexión")
ok(!cloudPullErrorText({ status: 500, code: "x", timedOut: false }).includes("Cloud sync problem"), "sin genérico")

// 2. Sesión vencida en el pull: banner con Sign in, no Refresh.
const expired = crmSyncBanner({
  sessionResolved: true, signedIn: true,
  cloudError: cloudPullErrorText({ status: 401, code: "unauthorized", timedOut: false }),
  messagesPending: false, cloudErrorKind: "unauthorized",
})
eq(expired?.kind, "signed-out", "401 ofrece Sign in")
const timed = crmSyncBanner({
  sessionResolved: true, signedIn: true,
  cloudError: cloudPullErrorText({ status: 0, code: "timeout", timedOut: true }),
  messagesPending: false, cloudErrorKind: "timeout",
})
eq(timed?.kind, "error", "timeout ofrece Refresh")

// 3. Botón AGENTS: prefetch real, estado React, restauración 6 s.
const amani = read("components/copiloto/crm/amani.tsx")
ok(amani.includes('router.prefetch("/agents")'), "prefetch de ruta+chunks")
ok(amani.includes('router.push("/agents")'), "navegación cliente")
ok(amani.includes("setTimeout(() => setOpeningAgents(false), 6000)"), "restaura en 6 s")
ok(!amani.includes('textContent = "Abriendo…"'), "sin mutación DOM pegada")
ok(amani.includes('tx("Opening…")'), "Opening en inglés §264")

// 4. Pull con timeout y causa exacta cableados.
const crm = read("components/copiloto/crm-screen.tsx")
ok(crm.includes("AbortSignal.timeout(12000)"), "pull timeout 12 s")
ok(crm.includes("cloudPullErrorText"), "causa exacta en pantalla")
ok(crm.includes("cloudErrorKind"), "kind llega al banner")
ok(!crm.includes('tx("Cloud sync problem'), "genérico retirado del CRM")

// 5. Servidor: un solo lote paralelo de lecturas.
const route = read("app/api/crm/state/route.ts")
ok(route.includes("const [clientsRes, reservationsRes, messagesRes, groupsRes, blocksRes, settingsRes] = await Promise.all(["), "lecturas en paralelo")
const getSection = route.slice(route.indexOf("export async function GET"), route.indexOf("type SyncBody"))
eq((getSection.match(/await supabase\.from\("crm_/g) || []).length, 0, "sin lecturas en serie en GET")

// 6. Sala: lecturas de apertura con timeout.
const sala = read("components/copiloto/agent-workspace.tsx")
for (const frag of [
  'fetch("/api/agents/status", { cache: "no-store", signal: AbortSignal.timeout(8000) })',
  'fetch("/api/agents/gateway-feed", { cache: "no-store", signal: AbortSignal.timeout(6000) })',
  "signal: AbortSignal.timeout(8000) })",
  "Agent status did not answer in 8 seconds",
]) ok(sala.includes(frag), "timeout Sala: " + frag.slice(0, 40))

// 7. Loading en inglés.
const loading = read("app/agents/loading.tsx")
ok(loading.includes("Opening…") && !loading.includes("Abriendo"), "loading inglés")

console.log(`abriendo-279: ${n} ok`)
