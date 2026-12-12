import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"
const r=fs.readFileSync(new URL("../components/copiloto/crm/reservas.tsx",import.meta.url),"utf8")
const td=fs.readFileSync(new URL("../components/copiloto/crm/trip-detail.tsx",import.meta.url),"utf8")
test("§209 receipt button small fixed, card visible",()=>{
 assert.ok(r.includes('flex: "0 0 76px"')&&r.includes("width: 76")&&r.includes("maxWidth: 76"))
 assert.ok(r.includes('flex: "1 1 auto"')&&r.includes('overflow: "hidden"'))
 assert.ok(r.includes("resTitle(ctx, r)")&&r.includes("r.pickupAddress")&&r.includes("r.dropoffAddress"))
 assert.ok(!r.includes("minWidth: 86"))
})
test("§209 all lists use same row",()=>{
 assert.ok(r.includes("todayCompleted.map(row)")&&r.includes("upcoming.map(row)")&&r.includes("past.map(row)"))
})
test("Trip Detail v7 sections present",()=>{
 for(const x of ["TripMapBlock","In Progress","Pickup","Destination","Round trip","Charge"]) assert.ok(td.includes(x),x)
})
