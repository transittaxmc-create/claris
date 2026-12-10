import assert from "node:assert/strict"
import test from "node:test"
import { evaluateJobPost, jobFingerprint, parsePickupAt } from "../lib/crm/whatsapp-jobs.ts"

// Thu 2026-12-10 07:00 EST = 12:00 UTC.
const NOW = Date.UTC(2026, 11, 10, 12, 0)
const base = { group: "NYC Jobs", sender: "Dispatcher", nowMs: NOW }

test("§145 any vehicle qualifies; sedan / Black SUV / suit do not", () => {
  assert.equal(evaluateJobPost({ ...base, text: "Pickup 9:30am Massapequa to JFK, any vehicle, $90" }).qualifies, true)
  assert.equal(evaluateJobPost({ ...base, text: "Pickup 9:30am JFK, any car" }).qualifies, true)
  assert.equal(evaluateJobPost({ ...base, text: "Pickup 9:30am, sedan only" }).qualifies, false)
  assert.equal(evaluateJobPost({ ...base, text: "Black SUV Escalade needed 10am Manhattan" }).qualifies, false)
  assert.equal(evaluateJobPost({ ...base, text: "Driver in suit, 6pm, luxury" }).qualifies, false)
  // Price never filters: cheap still qualifies.
  assert.equal(evaluateJobPost({ ...base, text: "Pickup 11am Queens to Bronx $25 any vehicle" }).qualifies, true)
})

test("§145 same job across groups = one fingerprint (price/phone differ)", () => {
  const a = jobFingerprint("Pickup 9:30am Massapequa to JFK any vehicle $90 call 516-555-0100")
  const b = jobFingerprint("pickup 9:30am massapequa to jfk, any vehicle!! $110")
  assert.equal(a, b)
  assert.notEqual(a, jobFingerprint("Pickup 10:30am Massapequa to JFK any vehicle"))
})

test("§145 pickup time parsing in New York time", () => {
  const at = parsePickupAt("Pickup 9:30am", NOW)!
  assert.equal(new Date(at).toISOString(), "2026-12-10T14:30:00.000Z") // 9:30 EST
  assert.equal(parsePickupAt("in 20 min", NOW), NOW + 20 * 60_000)
  assert.equal(parsePickupAt("no time here", NOW), null)
})

test("§145 Long Island early enters with time; GPS late does not pass", () => {
  const li = evaluateJobPost({ ...base, text: "Pickup 7:45am Farmingdale to JFK any vehicle" })
  assert.equal(li.longIslandEarly, true)
  assert.equal(li.qualifies, true)
  // Miguel in Massapequa, pickup in Manhattan in 20 min: cannot arrive.
  const late = evaluateJobPost({
    ...base, text: "Pickup in 20 min Manhattan any vehicle",
    lat: 40.68, lng: -73.47, pickupLat: 40.758, pickupLng: -73.985,
  })
  assert.equal(late.qualifies, false)
  assert.match(late.reasons.join(" "), /does not arrive on time/)
  // Same distance, pickup in 3 hours: arrives.
  const ok = evaluateJobPost({
    ...base, text: "Pickup 10:00am Manhattan any vehicle",
    lat: 40.68, lng: -73.47, pickupLat: 40.758, pickupLng: -73.985,
  })
  assert.equal(ok.qualifies, true)
})
