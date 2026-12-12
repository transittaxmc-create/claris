import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
const helpers = readFileSync(new URL("../components/copiloto/crm/helpers.ts", import.meta.url), "utf8")
const nav = readFileSync(new URL("../components/copiloto/crm/nav-app.tsx", import.meta.url), "utf8")
const trip = readFileSync(new URL("../components/copiloto/crm/trip-detail.tsx", import.meta.url), "utf8")
test("§216 HERE WeGo en selector y Navigate carro", () => {
  assert.match(helpers, /"google" \| "tomtom" \| "waze" \| "here"/)
  assert.match(helpers, /share\.here\.com\/g\/mylocation\//)
  assert.match(helpers, /\?m=d/)
  assert.match(nav, /"here", "google", "waze"/)
  assert.doesNotMatch(nav, /\["tomtom", "google"/)
  assert.match(trip, /navApp === "here"/)
  assert.match(trip, /HERE WeGo did not open/)
  // Miguel 23:33: botón solo «Navigation», sin nombre de app
  assert.match(trip, /tx\("Navigation"\)/)
  assert.doesNotMatch(trip, /tx\("Navigate"\)\} ·/)
  assert.match(trip, /Return Trip/)
})
