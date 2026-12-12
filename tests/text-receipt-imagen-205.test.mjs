import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs"
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8")
test("§205 text receipt imagen no texto plano",()=>{
 const rc=read("components/copiloto/crm/trip-receipt.tsx")
 assert.ok(rc.includes("SEND IMAGE BY WHATSAPP")&&rc.includes("not plain text")&&rc.includes("SHARE IMAGE"))
 assert.ok(!rc.includes("QUEUE THIS TEXT"))
 const ep=read("app/api/crm/receipts/text-image/route.ts")
 assert.ok(ep.includes("wa_business_transport")&&ep.includes("storage_status"))
 const png=read("components/copiloto/crm/receipt-png.ts")
 assert.ok(png.includes("Driver: ")&&!png.includes("Miguel Cabrera"))
})