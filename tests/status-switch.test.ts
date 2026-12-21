import assert from "node:assert/strict"
import test from "node:test"
import {
  alreadySent,
  emptyStatusSwitch,
  holdMessage,
  markSent,
  parseStatusSwitch,
  pickupInstant,
  releaseHeld,
  setDaySwitch,
  setTripSwitch,
  statusGate,
  statusMessageText,
  statusSwitchOn,
  trackDriverLink,
  type HeldStatusMessage,
} from "../lib/crm/status-switch.ts"

const TODAY = "2026-12-10"

test("§143 switch: trip override beats day; day switch only counts that day; OFF sends nothing", () => {
  let s = emptyStatusSwitch()
  assert.equal(statusSwitchOn(s, "t1", TODAY), false)
  s = setDaySwitch(s, TODAY, true)
  assert.equal(statusSwitchOn(s, "t1", TODAY), true)
  assert.equal(statusSwitchOn(s, "t1", "2026-12-11"), false) // yesterday's day switch does not light today
  s = setTripSwitch(s, "t1", false) // explicit trip OFF beats day ON
  assert.equal(statusSwitchOn(s, "t1", TODAY), false)
  assert.equal(statusSwitchOn(s, "t2", TODAY), true)
  s = setDaySwitch(s, TODAY, false)
  s = setTripSwitch(s, "t2", true) // trip ON works with day OFF
  assert.equal(statusSwitchOn(s, "t2", TODAY), true)
})

test("§143 30-minute gate: ON THE WAY an hour early is held until pickup − 30; at the half hour it sends", () => {
  const s = setTripSwitch(emptyStatusSwitch(), "t1", true)
  const hourEarly = new Date(2026, 11, 10, 9, 30) // pickup 10:30
  const gate = statusGate(s, "t1", "onmyway", TODAY, "10:30 AM", hourEarly)
  assert.equal(gate.action, "hold")
  if (gate.action === "hold") assert.equal(new Date(gate.releaseAt).getTime(), new Date(2026, 11, 10, 10, 0).getTime())
  assert.equal(statusGate(s, "t1", "onmyway", TODAY, "10:30 AM", new Date(2026, 11, 10, 10, 0)).action, "send")
  assert.equal(statusGate(s, "t1", "onmyway", TODAY, "10:30 AM", new Date(2026, 11, 10, 10, 15)).action, "send")
  // ARRIVED / WAITING / OUTSIDE are facts of the moment: never held
  for (const kind of ["arrived", "waiting", "outside"] as const) {
    assert.equal(statusGate(s, "t1", kind, TODAY, "10:30 AM", hourEarly).action, "send")
  }
  // unreadable pickup time: no invented wait
  assert.equal(statusGate(s, "t1", "onmyway", "", "", hourEarly).action, "send")
})

test("§143 held message: released at the half hour only while the switch is still ON", () => {
  const held: HeldStatusMessage = {
    tripId: "t1", kind: "onmyway", releaseAt: new Date(2026, 11, 10, 10, 0).toISOString(),
    clientId: "c1", phone: "5165550100", name: "Sample Client", lang: "en",
    pickupAddress: "1 Main St", pickupTime: "10:30 AM", serviceDate: TODAY,
  }
  let s = holdMessage(setTripSwitch(emptyStatusSwitch(), "t1", true), held)
  // before release: stays held
  let r = releaseHeld(s, TODAY, new Date(2026, 11, 10, 9, 45))
  assert.equal(r.due.length, 0)
  assert.equal(r.state.held.length, 1)
  // at release, switch ON: due exactly once
  r = releaseHeld(s, TODAY, new Date(2026, 11, 10, 10, 0))
  assert.equal(r.due.length, 1)
  assert.equal(r.state.held.length, 0)
  // Miguel turned it OFF because the plan changed: dropped, never sent
  s = setTripSwitch(s, "t1", false)
  r = releaseHeld(s, TODAY, new Date(2026, 11, 10, 10, 5))
  assert.equal(r.due.length, 0)
  assert.equal(r.dropped.length, 1)
})

test("§143 no status message ever repeats for the same trip", () => {
  let s = markSent(emptyStatusSwitch(), "t1", "onmyway")
  assert.equal(alreadySent(s, "t1", "onmyway"), true)
  assert.equal(statusGate(s, "t1", "onmyway", TODAY, "10:30 AM", new Date(2026, 11, 10, 10, 15)).action, "duplicate")
  assert.equal(statusGate(s, "t1", "arrived", TODAY, "10:30 AM", new Date(2026, 11, 10, 10, 15)).action, "send")
})

test("§143 message text: client language, signed only Miguel, ETA + TRACK YOUR DRIVER, never a price", () => {
  const link = trackDriverLink({ lat: 40.66, lng: -73.38 }, "1283 York Ave, New York, NY")
  assert.match(link, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&origin=40\.66%2C-73\.38&destination=1283%20York/)
  const en = statusMessageText({ kind: "onmyway", lang: "en", name: "Sample Client", etaMinutes: 18, pickupTime: "10:30 AM", trackLink: link, now: new Date(2026, 11, 21, 9, 5) })
  assert.match(en, /Good morning, Sample Client\. I am on my way/)
  assert.match(en, /ETA: about 18 minutes/)
  assert.match(en, /TRACK YOUR DRIVER: https:\/\/www\.google\.com\/maps/)
  assert.match(en, /— Miguel$/)
  assert.doesNotMatch(en, /\$|Island City/)
  const es = statusMessageText({ kind: "arrived", lang: "es", name: "Cliente Ejemplo", now: new Date(2026, 11, 21, 9, 5) })
  assert.match(es, /Buenos días, Cliente Ejemplo\. Ya llegué/)
  assert.match(es, /— Miguel$/)
  const waiting = statusMessageText({ kind: "waiting", lang: "en", name: "Sample" })
  assert.match(waiting, /waiting for you/)
  const outside = statusMessageText({ kind: "outside", lang: "es", name: "Cliente" })
  assert.match(outside, /Estoy afuera/)
  // no GPS / no address: no invented track link
  assert.equal(trackDriverLink(null, "1 Main St"), "")
  assert.equal(trackDriverLink({ lat: 1, lng: 2 }, ""), "")
})

test("§143 pickup instant + state round-trip", () => {
  assert.equal(pickupInstant(TODAY, "10:30 AM")?.getHours(), 10)
  assert.equal(pickupInstant(TODAY, "10:30 PM")?.getHours(), 22)
  assert.equal(pickupInstant(TODAY, "12:05 AM")?.getHours(), 0)
  assert.equal(pickupInstant("", "10:30"), null)
  const s = setDaySwitch(emptyStatusSwitch(), TODAY, true)
  assert.deepEqual(parseStatusSwitch(JSON.stringify(s)), s)
  assert.deepEqual(parseStatusSwitch("garbage"), emptyStatusSwitch())
})
