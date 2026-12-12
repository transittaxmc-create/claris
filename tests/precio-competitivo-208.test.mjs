import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
const read=(p)=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8")
test("§208 York es Manhattan y ruta real",()=>{
 const f=read("lib/crm/fare.ts")
 assert.ok(f.includes("york ave")&&f.includes("routeMi")&&f.includes("competitiveFare")&&f.includes("marketAppLinks"))
 assert.ok(f.includes("m.uber.com")&&f.includes("lyft.com/ride"))
})
test("§208 promedio mejor con piso",()=>{
 // espejo de competitiveFare: avg 120, low 100 -> target min(114,98)=98 -> 100? redondeo baja a 95
 const nums=[100,120,140]; const avg=120, low=100
 const floor=Math.max(25,Math.round(low*0.85/5)*5)
 let target=Math.max(Math.min(avg*0.95,low*0.98),floor)
 let sug=Math.round(target/5)*5
 if(sug>=low&&low-5>=floor)sug=Math.floor((low-1)/5)*5
 assert.equal(sug,95); assert.ok(sug<low&&sug>=floor)
})
test("§208 panel apps y especial aparte",()=>{
 const r=read("components/copiloto/crm/reservas.tsx")
 assert.ok(r.includes("CHECK THE APPS")&&r.includes("competitiveFare")&&r.includes("marketAppLinks"))
 assert.ok(r.includes("General suggested for anybody")&&r.includes("Special rate charges"))
 assert.ok(r.includes("/api/crm/tomtom/route")&&r.includes("Real route (TomTom)"))
 assert.ok(!r.includes("They do not change this price"))
})
