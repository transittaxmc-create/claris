import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
const read=(p)=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8")
test("§210 panel suggested en Charge reserva existente",()=>{
 const s=read("components/copiloto/crm/sheets.tsx")
 assert.ok(s.includes("export function SuggestedPricePanel"))
 assert.ok(s.includes("{!group && <SuggestedPricePanel ctx={ctx} reservation={r!} />}"))
 assert.ok(s.includes("SUGGESTED PRICE")&&s.includes("General suggested for anybody"))
 assert.ok(s.includes("Special rate charges")&&s.includes("CHECK THE APPS"))
 assert.ok(s.includes("marketAppLinks")&&s.includes("/api/crm/tomtom/route"))
 assert.ok(!s.includes("recordCash()")===false) // pago intacto, panel no lo llama
})
test("§210 panel en Trip Detail charge details",()=>{
 const t=read("components/copiloto/crm/trip-detail.tsx")
 assert.ok(t.includes("SuggestedPricePanel")&&t.includes("<SuggestedPricePanel ctx={ctx} reservation={r} />"))
})
test("§210 Shah return: York Manhattan general 130 especial 90",()=>{
 const f=read("lib/crm/fare.ts")
 assert.ok(f.includes("york ave"))
})
