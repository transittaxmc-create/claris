import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { normalizeReservationScan, type ReservationScanFields } from "../lib/crm/reservation-scan-normalize.ts"

const route = readFileSync(new URL("../app/api/scan-inbox/route.ts", import.meta.url), "utf8")
const app = readFileSync(new URL("../components/copiloto/copiloto-app.tsx", import.meta.url), "utf8")

test("scan inbox listing and one-time pickup require the authenticated configured CRM owner", () => {
  const get = route.slice(route.indexOf("export async function GET"))
  assert.match(get, /requireInboxOwner\(\)/)
  assert.ok(get.indexOf("requireInboxOwner()") < get.indexOf("crmSupabaseAdminReady()"))
  assert.match(route, /supabase\.auth\.getClaims\(\)/)
  assert.match(route, /CRM_WEBHOOK_OWNER_ID \|\| process\.env\.CRM_PHONE_DISPATCH_OWNER_ID \|\| process\.env\.CRM_OWNER_USER_ID/)
  assert.match(route, /userId !== ownerId/)
  // iPhone shortcut uploads remain protected by the dedicated shared secret.
  assert.match(route, /x-scan-key/)
  assert.match(route, /process\.env\.SCAN_INBOX_KEY/)
})

test("inbox screenshot cannot be consumed unless this app exactly matches production", () => {
  const handlerStart = app.indexOf("Photo received — Scan") - 5000
  const handler = app.slice(handlerStart, app.indexOf("Photo received — Scan"))
  const check = handler.indexOf('if (estado !== "same")')
  const pickup = handler.indexOf("pickupScanInboxFile(inboxIds[0])")
  assert.ok(check >= 0 && pickup > check)
  assert.match(handler, /if \(!propio\) throw/)
  assert.match(handler, /if \(!vr\.ok\) throw/)
  assert.match(handler, /vd\.env !== "production"/)
  assert.match(handler, /window\.location\.replace/)
  assert.match(handler, /Screenshot was NOT picked up/)
})

test("a wrong non-empty route/time from the model is corrected from the screenshot transcription and flagged", () => {
  const source =
    "Upcoming Reservation $84.86 Tomorrow at 1:30 PM 4.91 UberXL 85 min (44.0 mi) trip " +
    "Be online by 1:00 PM This affects your Reserve access Cottage Walk, Babylon 1:30 PM " +
    "E 72nd St, New York 2:55 PM What to know Be online 30 min before pickup"
  const result = normalizeReservationScan<ReservationScanFields>(
    {
      platform: "unknown",
      platformIdentified: false,
      date: "2026-12-25",
      pickupTime: "1:00 PM",
      dropoffTime: "3:00 PM",
      pickup: "WRONG PICKUP",
      dropoff: "WRONG DESTINATION",
      sourceText: source,
    },
    "2026-12-25",
  )
  assert.equal(result.date, "2026-12-26")
  assert.equal(result.platform, "uber")
  assert.equal(result.pickup, "Cottage Walk, Babylon")
  assert.equal(result.pickupTime, "1:30 PM")
  assert.equal(result.dropoff, "E 72nd St, New York")
  assert.equal(result.dropoffTime, "2:55 PM")
  assert.ok(result.uncertainFields?.includes("pickup_corrected_from_source_transcription"))
  assert.ok(result.uncertainFields?.includes("dropoff_corrected_from_source_transcription"))
  assert.ok(result.uncertainFields?.includes("pickup_time_corrected_from_source_transcription"))
  assert.ok(result.uncertainFields?.includes("dropoff_time_corrected_from_source_transcription"))
})

test("a scanned reservation requires local verification and server acknowledgement; no outbound messaging is introduced", () => {
  assert.match(app, /reservation_local_write_not_verified/)
  assert.match(app, /fetch\("\/api\/crm\/state"/)
  assert.match(app, /upsertReservations: \[reservation\]/)
  assert.match(app, /result\.written\?\.reservations\?\.includes/)
  assert.match(app, /cloud confirmation failed/)
  assert.doesNotMatch(app.slice(app.indexOf("function createTripFromScannedIncome"), app.indexOf("function settleIncomeFill")), /upsertMessages|send\/dispatch|send\(/)
})
