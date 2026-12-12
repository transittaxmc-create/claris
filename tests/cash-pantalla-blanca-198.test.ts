import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync, existsSync } from "node:fs"
const read=(p:string)=>readFileSync(new URL("../"+p,import.meta.url),"utf8")
test("§198 existe frontera de error con Retry/Back, nada de pantalla blanca",()=>{
  assert.ok(existsSync(new URL("../app/error.tsx",import.meta.url)))
  const s=read("app/error.tsx"); assert.match(s,/RETRY/); assert.match(s,/BACK/); assert.match(s,/nothing was charged twice/i)
})
test("§198 la recarga por deploy nunca cae con hoja de cobro/recibo abierta",()=>{
  const s=read("components/copiloto/copiloto-app.tsx")
  assert.match(s,/sheetwrap, \.rcscreen/); assert.match(s,/ocupado \|\|/)
})
test("§198 borrador cash sobrevive recarga y se borra al pagar",()=>{
  const s=read("components/copiloto/crm/sheets.tsx")
  assert.match(s,/claris_cash_draft_/); assert.match(s,/sessionStorage\.removeItem\(cashDraftKey\)/)
})
test("§198 CONFIRM CASH idempotente: ya PAID Cash abre recibo, no duplica",()=>{
  const s=read("components/copiloto/crm/sheets.tsx")
  assert.match(s,/r\.paid && \(r\.paymentMethod === "Efectivo"/)
})
test("§198 PAID sube a la nube de inmediato",()=>{
  assert.match(read("components/copiloto/crm-screen.tsx"),/patch\.paid !== undefined/)
  assert.match(read("components/copiloto/crm/sheets.tsx"),/flush-reservations/)
})
test("§198 hooks del recibo antes del return temprano",()=>{
  const s=read("components/copiloto/crm/trip-receipt.tsx")
  assert.ok(s.indexOf("useState(false)") < s.indexOf("if (!r)"))
})
test("§198 cash sigue sin tocar Square en recordCash",()=>{
  const s=read("components/copiloto/crm/sheets.tsx")
  const seg=s.slice(s.indexOf("function recordCash"),s.indexOf("function charge"))
  assert.doesNotMatch(seg,/square/i)
})
