import { test } from "node:test"
import assert from "node:assert/strict"
import { portalExpiresAt, portalLinkLive, portalFileVerdict, PORTAL_TTL_MS } from "../lib/crm/client-portal.ts"
test("§179 link vence 24h exactas", () => {
  const t0 = Date.parse("2026-12-11T12:00:00Z")
  assert.equal(PORTAL_TTL_MS, 86400000)
  assert.equal(portalExpiresAt(t0), "2026-12-12T12:00:00.000Z")
  assert.equal(portalLinkLive(portalExpiresAt(t0), t0 + 86399999), true)
  assert.equal(portalLinkLive(portalExpiresAt(t0), t0 + 86400000), false)
})
test("§179 filtro: disparate rechazado, válido a cuarentena", () => {
  assert.equal(portalFileVerdict("application/x-msdownload", 100).verdict, "reject")
  assert.equal(portalFileVerdict("application/pdf", 1000).verdict, "quarantine")
  assert.equal(portalFileVerdict("application/pdf", 99_000_000).verdict, "reject")
})
