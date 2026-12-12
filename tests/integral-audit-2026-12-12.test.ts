import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
  PORTAL_UPLOAD_ENABLED,
  PORTAL_OTP_MAX_FAILED_PER_HOUR,
  portalOtpBlocked,
  portalClientBelongsToOwner,
} from "../lib/crm/client-portal.ts"
import { computeDaySummary } from "../lib/day-summary.ts"
import { suggestDocIdsFromFilename } from "../lib/tax-checklist.ts"

const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8")

test("portal cerrado a clientes hasta upload real", () => {
  assert.equal(PORTAL_UPLOAD_ENABLED, false)
  const btn = read("components/copiloto/crm/request-docs.tsx")
  assert.match(btn, /Not available yet/)
  assert.match(btn, /disabled/)
  const route = read("app/api/crm/portal/route.ts")
  assert.match(route, /portal_not_available/)
})

test("OTP: 5 fallos por hora bloquean, el 5to intento malo ya cuenta", () => {
  assert.equal(PORTAL_OTP_MAX_FAILED_PER_HOUR, 5)
  assert.equal(portalOtpBlocked(4), false)
  assert.equal(portalOtpBlocked(5), true)
  assert.equal(portalOtpBlocked(50), true)
  const route = read("app/api/crm/portal/route.ts")
  // cuenta INTENTOS FALLIDOS en auditoría, no subidas exitosas
  assert.match(route, /crm_vault_audit/)
  assert.match(route, /portal_bad_code/)
  assert.doesNotMatch(route, /attempts.*crm_portal_uploads|from\("crm_portal_uploads"\)\.select\("id", \{ count/)
})

test("dueño: cliente de otro usuario sintético es rechazado", () => {
  const mine = { id: "c1", user_id: "user-a" }
  assert.equal(portalClientBelongsToOwner(mine, "user-a"), true)
  assert.equal(portalClientBelongsToOwner(mine, "user-b"), false)
  assert.equal(portalClientBelongsToOwner(null, "user-a"), false)
  const route = read("app/api/crm/portal/route.ts")
  assert.match(route, /client_not_owned/)
  // cada operación sobre clientes/links filtra por user_id
  assert.ok((route.match(/\.eq\("user_id",/g) || []).length >= 5)
})

test("Day summary: hoy solo hoy; pendiente suma toda la deuda", () => {
  const trips = [
    { id: "hoy", date: "2026-12-12", platform: "Uber", status: "completed", gross: 100, platformFee: 20, tips: 10, toll: 5, net: 80 },
    { id: "ayer", date: "2026-12-11", platform: "Lyft", status: "completed", gross: 900, platformFee: 90, tips: 90, toll: 50, net: 810 },
    { id: "viejo-pendiente", date: "2026-11-01", platform: "Uber", status: "pending", gross: 70, platformFee: 0, tips: 0, toll: 0, net: 70 },
  ]
  const d = computeDaySummary(trips, [{ date: "2026-12-12", amount: 12 }, { date: "2026-12-01", amount: 99 }], "2026-12-12", {
    dateOf: (t) => t.date,
    grossOf: (t) => t.gross,
    netOf: (t) => t.net,
  })
  assert.equal(d.gross, 100)
  assert.equal(d.net, 80)
  assert.equal(d.count, 1)
  assert.equal(d.tips, 10)
  assert.equal(d.tolls, 5)
  assert.deepEqual(d.platforms, [{ platform: "Uber", gross: 100, count: 1 }])
  assert.equal(d.pending.length, 1)
  assert.equal(d.pendingAmount, 70)
  assert.equal(d.expensesTotal, 12)
})

test("Tax: nombre de archivo sugiere, nunca marca recibido", () => {
  assert.deepEqual(suggestDocIdsFromFilename("Uber-1099-K-2026.pdf"), ["1099-k"])
  assert.deepEqual(suggestDocIdsFromFilename("bank-statement.pdf"), ["bank-statements"])
  const screen = read("components/copiloto/tax-2026-screen.tsx")
  assert.match(screen, /Suggested — confirm/)
  assert.match(screen, /Local checklist only — not secure storage/)
  assert.doesNotMatch(screen, /Auto-mark checklist from filenames/)
})

test("build no esconde errores: sin ignoreBuildErrors, scripts y CI", () => {
  assert.doesNotMatch(read("next.config.mjs"), /ignoreBuildErrors\s*:/)
  const pkg = JSON.parse(read("package.json"))
  assert.ok(pkg.scripts.test, "script test único")
  assert.ok(pkg.scripts.typecheck, "script typecheck")
  const ci = read(".github/workflows/crm-push-tests.yml")
  assert.match(ci, /typecheck/)
  const pushBlock = ci.split("push:")[1] || ""
  assert.match(pushBlock, /crm-screen\.tsx/)
  assert.match(pushBlock, /comentario-filtrado-221/)
})
