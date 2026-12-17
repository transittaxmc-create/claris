// §283: TODAY header GPS accuracy guard + route label cases.
// Ejecutar: node scripts/_test-header-gps.mjs
import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync, cpSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

const ROOT = resolve(import.meta.dirname, "..")
const tmp = mkdtempSync(join(tmpdir(), "header-gps-test-"))
cpSync(join(ROOT, "components", "copiloto", "geo.ts"), join(tmp, "geo.ts"))
cpSync(join(ROOT, "lib", "dates.ts"), join(tmp, "dates.ts"))
writeFileSync(join(tmp, "geo.ts"),
  readFileSync(join(tmp, "geo.ts"), "utf8").replace(/"@\/lib\/dates"/g, '"./dates"'))
execFileSync(process.execPath, [
  join(ROOT, "node_modules", "typescript", "bin", "tsc"),
  join(tmp, "geo.ts"), join(tmp, "dates.ts"),
  "--outDir", tmp, "--module", "esnext", "--target", "es2022",
  "--lib", "es2022,dom", "--moduleResolution", "bundler", "--skipLibCheck",
], { stdio: "inherit" })
renameSync(join(tmp, "geo.js"), join(tmp, "geo.mjs"))
renameSync(join(tmp, "dates.js"), join(tmp, "dates.mjs"))
writeFileSync(join(tmp, "geo.mjs"),
  readFileSync(join(tmp, "geo.mjs"), "utf8").replace('from "./dates"', 'from "./dates.mjs"'))

const { formatHeaderPlace, headerFixIsTrustworthy } = await import(pathToFileURL(join(tmp, "geo.mjs")).href)
let passed = 0, failed = 0
const check = (n, a, e) => {
  if (JSON.stringify(a) === JSON.stringify(e)) { passed++; console.log(`  ok   ${n}`) }
  else { failed++; console.log(`  FAIL ${n}\n       esperado ${JSON.stringify(e)}\n       obtenido ${JSON.stringify(a)}`) }
}
const nom = (ref, town, state, iso, road = "") => ({
  class: "highway", type: "motorway", name: road,
  namedetails: { ref },
  address: { road, town, state, "ISO3166-2-lvl4": iso },
})

// Road cases VA -> NC -> SC -> GA, I-185 only in Georgia
check("I-85 South Hill VA", formatHeaderPlace(nom("I 85", "South Hill", "Virginia", "US-VA"), 180, 30).label, "I-85 South · South Hill, VA")
check("I-85 Henderson NC", formatHeaderPlace(nom("I 85", "Henderson", "North Carolina", "US-NC"), 200, 30).label, "I-85 South · Henderson, NC")
check("I-85/I-40 Greensboro concurrency, no invented direction",
  formatHeaderPlace(nom("I 85;I 40", "Greensboro", "North Carolina", "US-NC"), 90, 30).label, "I-85/I-40 · Greensboro, NC")
check("I-85 Charlotte NC", formatHeaderPlace(nom("I 85", "Charlotte", "North Carolina", "US-NC"), 220, 30).label, "I-85 South · Charlotte, NC")
check("I-85 Greenville SC", formatHeaderPlace(nom("I 85", "Greenville", "South Carolina", "US-SC"), 240, 30).label, "I-85 South · Greenville, SC")
check("I-85/I-75 Atlanta concurrency",
  formatHeaderPlace(nom("I 75;I 85", "Atlanta", "Georgia", "US-GA"), 180, 30).label, "I-75/I-85 · Atlanta, GA")
check("I-185 Columbus GA only",
  formatHeaderPlace(nom("I 185", "Columbus", "Georgia", "US-GA"), 180, 30).label, "I-185 South · Columbus, GA")
check("heading wins over opposite carriageway name",
  formatHeaderPlace(nom("I 85", "South Hill", "Virginia", "US-VA", "Interstate 85 Southbound"), 0, 30).label,
  "I-85 North · South Hill, VA")
check("stopped: no direction guessed from heading",
  formatHeaderPlace(nom("I 85", "South Hill", "Virginia", "US-VA"), 180, 0).label, "I-85 · South Hill, VA")
check("no town returned: none invented",
  formatHeaderPlace({ namedetails: { ref: "I 85" }, address: { state: "Virginia", "ISO3166-2-lvl4": "US-VA" } }, 180, 30).label,
  "I-85 South · VA")

// Accuracy guard
const now = 1_800_000_000_000
check("fresh precise fix trusted", headerFixIsTrustworthy(now - 2_000, 12, now), true)
check("fix 11s old rejected", headerFixIsTrustworthy(now - 11_000, 12, now), false)
check("accuracy 150m rejected", headerFixIsTrustworthy(now - 1_000, 150, now), false)
check("accuracy exactly 100m trusted", headerFixIsTrustworthy(now - 1_000, 100, now), true)
check("missing accuracy rejected", headerFixIsTrustworthy(now - 1_000, null, now), false)
check("invalid timestamp rejected", headerFixIsTrustworthy(0, 12, now), false)
check("future timestamp rejected", headerFixIsTrustworthy(now + 60_000, 12, now), false)

rmSync(tmp, { recursive: true, force: true })
console.log(`\nPASADAS: ${passed}   FALLADAS: ${failed}`)
process.exit(failed === 0 ? 0 : 1)
