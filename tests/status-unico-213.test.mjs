import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"
const read=(p)=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8")
const ui=read("components/copiloto/crm/status-switch-ui.tsx")
const td=read("components/copiloto/crm/trip-detail.tsx")
const map=read("components/copiloto/crm/trip-map.tsx")
test("§213 fuera cuadro SEND STATUS y tile Ive arrived, un solo status",()=>{
  assert.ok(!ui.includes("SEND STATUS MESSAGE TO CLIENT"))
  assert.ok(!td.includes('tx("Notify client")'))
  assert.ok(td.includes("I'm On My Way")&&td.includes("Arrived at Pickup"))
  assert.ok(ui.includes("Waiting instead")&&ui.includes("I'm outside instead"))
})
test("§213 ventana 30 min y mapa 5-10",()=>{
  assert.ok(ui.includes("minsToPickup > 30"))
  assert.ok(ui.includes("minsToPickup <= 10"))
  assert.ok(ui.includes("Nothing was sent"))
})
test("§213 receipt abre, cliente reloj, mapa sin etiquetas",()=>{
  assert.ok(td.includes("receiptSel: r.id")&&td.includes("Opening receipt"))
  assert.ok(td.includes("td-clientclock"))
  assert.ok(!map.includes('tx("Live map")'))
})
