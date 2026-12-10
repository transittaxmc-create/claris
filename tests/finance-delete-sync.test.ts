/**
 * §142 — Deleted stays deleted (Miguel, crisis 2026-12-06; order 2026-12-10
 * «Copiloto V7 termina todo pendiente»).
 * Delete → close → reopen → sync from an old copy → it never comes back.
 */
import assert from "node:assert/strict"
import { mergeTrips, mergeFinance, pruneTombstones, mergeTombstones } from "../lib/sync.ts"
import {
  collectLocalFinance,
  applyMergedFinance,
  FINANCE_SCHEDULES_KEY,
  FINANCE_SYNC_STATE_KEY,
  FINANCE_TOMBSTONES_KEY,
} from "../components/copiloto/finance-sync.ts"

let n = 0
const eq = (a: unknown, b: unknown, label: string) => { assert.deepEqual(a, b, label); n++ }
const ok = (a: unknown, label: string) => { assert.ok(a, label); n++ }

const T1 = "2026-12-09T10:00:00.000Z"
const T2 = "2026-12-10T10:00:00.000Z"
const T3 = "2026-12-10T11:00:00.000Z"

// 1. Tie tombstone == savedAt → deletion wins (before: item lived).
let r = mergeTrips([], [{ id: "a", savedAt: T2 }], { a: T2 })
eq(r.trips.length, 0, "tie deletes")
eq(r.deleted, { a: T2 }, "tie keeps tombstone")

// 2. Old cloud copy vs newer tombstone → stays deleted.
r = mergeTrips([], [{ id: "a", savedAt: T1 }], { a: T2 })
eq(r.trips.length, 0, "old copy does not resurrect")

// 3. Edited strictly AFTER deletion → survives, tombstone dropped.
r = mergeTrips([{ id: "a", savedAt: T3 }], [{ id: "a", savedAt: T1 }], { a: T2 })
eq(r.trips.map((t) => t.id), ["a"], "edit after delete survives")
eq(r.deleted, {}, "edit after delete drops tombstone")

// 4. Unreadable tombstone date is kept (re-stamped), never thrown away.
const pruned = pruneTombstones({ a: "not-a-date", b: T1 }, T2)
ok(pruned.a, "unreadable tombstone kept")
eq(pruned.b, T1, "valid tombstone kept")

// 5. Tombstone union keeps the newest per id.
eq(mergeTombstones({ a: T2 }, { a: T1 }), { a: T2 }, "newest tombstone wins (local)")
eq(mergeTombstones({ a: T1 }, { a: T2 }), { a: T2 }, "newest tombstone wins (remote)")

// 6. mergeFinance: old remote schedule + local tombstone → gone.
const mf = mergeFinance(
  { schedules: [], deletedSchedules: { s1: T2 } },
  { schedules: [{ id: "s1", savedAt: T1, raw: { id: "s1" } }], deletedSchedules: {} },
)
eq((mf.schedules || []).length, 0, "mergeFinance old copy does not resurrect")

// --- Full phone cycle with a fake localStorage ---------------------------
function fakeStorage() {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => (m.has(k) ? (m.get(k) as string) : null),
    setItem: (k: string, v: string) => { m.set(k, v) },
    remove: (k: string) => { m.delete(k) },
    has: (k: string) => m.has(k),
  }
}

const sched = { id: "rent-1", label: "Rent", amount: 1500 }

// Phone has the projected row; sync once (photo + durable store written).
const phone = fakeStorage()
phone.setItem(FINANCE_SCHEDULES_KEY, JSON.stringify([sched]))
let local = collectLocalFinance(phone, T1)
let merged = mergeFinance(local, { schedules: [], deletedSchedules: {}, blobs: {} })
applyMergedFinance(merged, phone)
ok(phone.has(FINANCE_TOMBSTONES_KEY), "durable tombstone store written")

// Miguel deletes the row, closes the app, reopens, syncs against the OLD
// cloud copy that still carries the row.
phone.setItem(FINANCE_SCHEDULES_KEY, JSON.stringify([]))
local = collectLocalFinance(phone, T2)
ok(local?.deletedSchedules?.["rent-1"], "deletion always leaves a tombstone")
merged = mergeFinance(local, {
  schedules: [{ id: "rent-1", savedAt: T1, raw: sched }],
  deletedSchedules: {},
  blobs: {},
})
eq((merged.schedules || []).length, 0, "deleted row does not return from old copy")
applyMergedFinance(merged, phone)
eq(JSON.parse(phone.getItem(FINANCE_SCHEDULES_KEY) || "[]").length, 0, "phone stays deleted after apply")

// Photo lost (state key gone) but durable store survives: still deleted.
phone.remove(FINANCE_SYNC_STATE_KEY)
local = collectLocalFinance(phone, T3)
ok(local?.deletedSchedules?.["rent-1"], "tombstone survives losing the photo")
merged = mergeFinance(local, {
  schedules: [{ id: "rent-1", savedAt: T1, raw: sched }],
  deletedSchedules: {},
  blobs: {},
})
eq((merged.schedules || []).length, 0, "lost photo: old copy still does not resurrect")

// Every remaining row still paints: a second, untouched schedule survives
// the whole cycle (coverage — the fix deletes only what was deleted).
const phone2 = fakeStorage()
const keep = { id: "keep-1", label: "Leasing", amount: 924 }
phone2.setItem(FINANCE_SCHEDULES_KEY, JSON.stringify([sched, keep]))
local = collectLocalFinance(phone2, T1)
applyMergedFinance(mergeFinance(local, { schedules: [], deletedSchedules: {}, blobs: {} }), phone2)
phone2.setItem(FINANCE_SCHEDULES_KEY, JSON.stringify([keep]))
local = collectLocalFinance(phone2, T2)
merged = mergeFinance(local, {
  schedules: [
    { id: "rent-1", savedAt: T1, raw: sched },
    { id: "keep-1", savedAt: T1, raw: keep },
  ],
  deletedSchedules: {},
  blobs: {},
})
eq((merged.schedules || []).map((t) => t.id), ["keep-1"], "only the deleted row is gone, the rest stands")

console.log(`finance-delete-sync: ${n}/${n}`)
