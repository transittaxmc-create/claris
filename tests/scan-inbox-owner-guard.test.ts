import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { normalizeReservationScan, type ReservationScanFields } from "../lib/crm/reservation-scan-normalize.ts"
import { buildPlatformScanReservation } from "../lib/crm/platform-scan-reservation.ts"
import { checkScanInbox } from "../components/copiloto/scan-inbox.ts"

const route = readFileSync(new URL("../app/api/scan-inbox/route.ts", import.meta.url), "utf8")
const app = readFileSync(new URL("../components/copiloto/copiloto-app.tsx", import.meta.url), "utf8")
const nextConfig = readFileSync(new URL("../next.config.mjs", import.meta.url), "utf8")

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

test("Vercel build injects its system commit SHA for the client-side version guard", () => {
  assert.ok(nextConfig.includes('NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA: process.env.VERCEL_GIT_COMMIT_SHA || process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA || ""'))
  assert.ok(nextConfig.includes("NEXT_PUBLIC_BUILD_TIME: new Date().toISOString()"))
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


test("a future platform screenshot creates one CRM TRIPS reservation linked to Earnings without creating a customer or payment", () => {
  const input = {
    entryId: "scan-entry-1",
    tripId: "platform-income-scan-entry-1",
    platformLabel: "Uber",
    serviceDate: "2026-12-26",
    todayKey: "2026-12-25",
    pickupTime: "1:30 PM",
    pickup: "Cottage Walk, Babylon",
    dropoff: "E 72nd St, New York",
    amount: 84.86,
    duplicateKey: "uber-confirm-123",
    nowIso: "2026-12-25T23:00:00.000Z",
    newId: "reservation-scan-1",
  }
  const first = buildPlatformScanReservation([], input)
  assert.equal(first.kind, "created")
  if (first.kind !== "created") return
  assert.equal(first.reservation.serviceDate, "2026-12-26")
  assert.equal(first.reservation.pickupAddress, "Cottage Walk, Babylon")
  assert.equal(first.reservation.pickupTime, "1:30 PM")
  assert.equal(first.reservation.dropoffAddress, "E 72nd St, New York")
  assert.equal(first.reservation.fare, 84.86)
  assert.equal(first.reservation.passengerName, "Uber")
  assert.equal(first.reservation.clientId, "")
  assert.equal(first.reservation.passengerPhone, "")
  assert.equal(first.reservation.paid, false)
  assert.match(String(first.reservation.notes), /Linked Earnings trip: platform-income-scan-entry-1/)
  const duplicate = buildPlatformScanReservation([first.reservation], input)
  assert.deepEqual(duplicate, { kind: "duplicate", existingId: "reservation-scan-1" })
})

test("past platform screenshots and scans without a pickup do not create CRM reservations", () => {
  const base = {
    entryId: "scan-entry-2",
    tripId: "platform-income-scan-entry-2",
    platformLabel: "Uber",
    serviceDate: "2026-12-24",
    todayKey: "2026-12-25",
    pickupTime: "1:30 PM",
    pickup: "Cottage Walk, Babylon",
    dropoff: "E 72nd St, New York",
    amount: 84.86,
    nowIso: "2026-12-25T23:00:00.000Z",
    newId: "reservation-scan-2",
  }
  assert.deepEqual(buildPlatformScanReservation([], base), { kind: "skip", reason: "past_trip" })
  assert.deepEqual(buildPlatformScanReservation([], { ...base, serviceDate: "2026-12-26", pickup: "" }), { kind: "skip", reason: "missing_pickup" })
})


test("the app polls for shortcut uploads while foregrounded and reports inbox authentication failures", async () => {
  assert.match(app, /window\.setInterval\([\s\S]*?10_000\)/)
  assert.match(app, /window\.clearInterval\(poll\)/)
  const originalFetch = globalThis.fetch
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "owner_only" }), {
    status: 403,
    headers: { "Content-Type": "application/json" },
  })) as typeof fetch
  try {
    await assert.rejects(checkScanInbox(), /owner_only/)
  } finally {
    globalThis.fetch = originalFetch
  }
})
