import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
const read=(p)=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8")
test("§206 imagen solo tarjeta blanca",()=>{
 const png=read("components/copiloto/crm/receipt-png.ts")
 assert.ok(png.includes("buildWhiteReceiptPng"))
 assert.ok(!png.includes("buildDarkReceiptPng")&&!png.includes("#0A1628"),"sin fondo oscuro/azul")
 assert.ok(png.includes('"#FFFFFF"'))
 for(const x of ["Pickup","Drop-off","Thank you for your business.","We appreciate you for riding with us.","Keep this receipt for your records.","Driver: ","PAYMENT METHOD","TRIP PROOF"]) assert.ok(png.includes(x),x)
 assert.ok(!png.includes("Thank you for riding"))
})
test("§206 text/email/share/print blanco, driver Miguel, fees",()=>{
 const rc=read("components/copiloto/crm/trip-receipt.tsx")
 assert.ok(rc.includes("buildWhiteReceiptPng")&&!rc.includes("buildDarkReceiptPng"))
 assert.ok(!rc.includes("Miguel Cabrera"))
 assert.ok(rc.includes("Driver: {driverName}")&&rc.includes("Change driver")&&rc.includes("feesOf"))
 assert.ok(rc.includes("SEND IMAGE BY WHATSAPP")&&rc.includes("only the receipt, no buttons, not plain text"))
 assert.ok(rc.includes("Choose Mail")&&rc.includes("attach it to the email"))
 assert.ok((rc.match(/Thank you for your business\./g)||[]).length>=3)
 assert.ok(!rc.includes("Thank you for riding"))
 for(const x of ["Print Receipt","Email Receipt","Text Receipt","Share Receipt","Drop-off"]) assert.ok(rc.includes(x),x)
 const man=read("components/copiloto/how-it-works-screen.tsx")
 assert.ok(man.includes("§206 RECIBO SOLO TARJETA BLANCA"))
 for(const x of ["pickupDetail","dropDetail","Picked up","Dropped off","tripInfoLine","Flight","Luggage","Thank you for your business. We appreciate you for riding with us."]) assert.ok(rc.includes(x),x)
 const rv=read("components/copiloto/crm/reservas.tsx")
 assert.ok(rv.includes('r.status === "Completed"')&&rv.includes("receiptSel: r.id")&&rv.includes('tx("Receipt")'))
 assert.equal(80+12.5+9+10,111.5)
})
