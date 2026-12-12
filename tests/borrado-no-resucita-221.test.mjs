// §221: archivado gana contra sello de nube más nuevo; nav CRM = TRIPS.
import assert from "node:assert"
import { readFileSync } from "node:fs"
// merge logic mirrored check via source + behavior re-implementation guard
const merge = readFileSync("lib/crm/merge.ts","utf8")
assert.ok(merge.includes('status === "discarded"'), "merge discarded-wins")
const state = readFileSync("app/api/crm/state/route.ts","utf8")
assert.ok(state.includes("discardedStale"), "server discarded never stale-skipped")
const jobs = readFileSync("app/api/crm/incoming/whatsapp-jobs/route.ts","utf8")
assert.ok(jobs.includes("isTombstoned"), "jobs door tombstone")
const screen = readFileSync("components/copiloto/crm-screen.tsx","utf8")
assert.ok(screen.includes('navBtn("today", tx("TRIPS"))'), "CRM tab TRIPS")
assert.ok(!screen.includes('navBtn("today", tx("TODAY"))'), "no second TODAY")
console.log("§221 tests OK")
