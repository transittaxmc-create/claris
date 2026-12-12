/**
 * §141 — Mensajes a AGENDA (Miguel, 2026-12-09: «Both»):
 * detección automática de bills + extracción para el botón manual.
 */
import assert from "node:assert/strict"
import { extractBill, extractAmount, extractDueDate, blockAlreadyFromMessage, agendaBlockForBill, companyFromText } from "../lib/crm/bill-detect.ts"

const now = new Date(2026, 11, 10, 12, 0, 0) // 10-dic-2026 local
let n = 0
const eq = (a: unknown, b: unknown, label: string) => { assert.deepEqual(a, b, label); n++ }

// Bill clásico de operadora con monto y fecha.
let r = extractBill("T-Mobile: Your bill is ready. Amount due: $115.43. Due date: December 26, 2026. Pay at t-mobile.com", { fromName: "T-Mobile", now })
eq(r.isBill, true, "bill operadora")
eq(r.amount, 115.43, "monto operadora")
eq(r.dueDate, "2026-12-26", "fecha operadora")
eq(r.title, "Bill — T-Mobile", "título")

// Formato numérico y «pay by».
r = extractBill("Your payment of $924.00 is due. Please pay by 12/10/2026 to avoid a late fee.", { now })
eq([r.isBill, r.amount, r.dueDate], [true, 924, "2026-12-10"], "pay by numérico")

// Español.
r = extractBill("Su factura de luz vence el 20 de diciembre. Monto a pagar: $86.20", { now })
eq([r.isBill, r.amount, r.dueDate], [true, 86.2, "2026-12-20"], "factura en español")

// Sin año, mes que ya pasó hace mucho → año que viene.
r = extractBill("Statement ready. Balance due $50.00, due Jan 5.", { now })
eq(r.dueDate, "2027-01-05", "enero sin año rueda al año siguiente")

// Relativa.
r = extractBill("Reminder: your bill of $35 is due tomorrow.", { now })
eq([r.isBill, r.amount, r.dueDate], [true, 35, "2026-12-11"], "due tomorrow")

// El monto que manda es el del «amount due», no el primero que salga.
eq(extractAmount("You saved $10.00! Amount due: $115.43 by Dec 26."), 115.43, "monto anclado")
eq(extractAmount("Total a pagar 1,234.56"), 1234.56, "monto sin signo")
eq(extractAmount("sin dinero aquí"), null, "sin monto")

// Fecha anclada a «due», no la del período.
eq(extractDueDate("Statement period Nov 1 - Nov 30. Payment due Dec 26, 2026.", now), "2026-12-26", "fecha anclada")

// NO es bill: precio de viaje, pago recibido, saludo.
eq(extractBill("Job: pickup JFK to Manhattan $90 any car, call me", { now }).isBill, false, "trabajo no es bill")
eq(extractBill("Thank you for your payment of $115.43. Payment received.", { now }).isBill, false, "pago recibido no se propone")
eq(extractBill("Hi Miguel, see you tomorrow at 10:30", { now }).isBill, false, "saludo no es bill")
eq(extractBill("Your bill is ready", { now }).isBill, false, "sin monto ni fecha no se propone")

// Manual: extracción aunque no sea bill (el botón siempre rellena).
r = extractBill("Recuerda pagar $300 el 15/12/2026", { fromPhone: "+19345550100", now })
eq([r.isBill, r.amount, r.dueDate, r.title], [false, 300, "2026-12-15", "Bill — +19345550100"], "manual rellena igual")

// Dedupe por marca de procedencia en la nota del bloque.
eq(blockAlreadyFromMessage([{ note: "Bill — T-Mobile — $115.43\nSource message: abc-1" }], "abc-1"), true, "ya en agenda")
eq(blockAlreadyFromMessage([{ note: "otra cosa" }], "abc-1"), false, "no está")
eq(blockAlreadyFromMessage([], ""), false, "sin id")

// §173: reminder nuevo (otro id) del mismo bill ya en AGENDA casa por huella.
const vzBlocks = [{ date: "2026-12-11", note: "Bill — Verizon — $38.03\nSource message: vz-original" }]
const vzReminder = extractBill("Verizon reminder: your bill of $38.03 is due today, December 11, 2026.", { fromName: "Verizon", now: new Date(2026, 11, 11, 11, 53) })
eq(agendaBlockForBill(vzBlocks, "vz-reminder-nuevo", vzReminder, ["Verizon"])?.date, "2026-12-11", "reminder Verizon casa por monto+fecha")
eq(agendaBlockForBill(vzBlocks, "otro", extractBill("Verizon bill $99.00 due December 20, 2026", { fromName: "Verizon", now }), ["Verizon"]), undefined, "otro monto no casa")
eq(agendaBlockForBill([{ date: "2026-12-11", note: "Bill — T-Mobile — $38.03" }], "x", vzReminder, ["Verizon"])?.date, "2026-12-11", "monto+fecha casa aunque nombre difiera")

// §195 (foto Samsung 2026-12-11 19:32 EST): remitente código corto
// «15», recordatorio «due today» y bloque en AGENDA con promesa
// 25-dic — antes no casaba y volvía a la bandeja como pendiente.
const vzBody = "This is a quick reminder that your Verizon bill of $38.03 is due today. Please make a payment as soon as possible to avoid being charged a late fee. It's easy to manage your bill on My Verizon."
const vz195 = extractBill(vzBody, { fromName: "15", fromPhone: "15", now: new Date(2026, 11, 11, 17, 18) })
eq([vz195.isBill, vz195.amount, vz195.dueDate, vz195.company, vz195.title],
  [true, 38.03, "2026-12-11", "Verizon", "Bill — Verizon"], "§195 compañía del texto, no «15»")
const vzPromise = [{ date: "2026-12-25", note: "Bill — 15 — $38.03\nFrom 15\nThanks for promising to pay $38.03 by 12/25/26\nSource message: vz-1236" }]
eq(agendaBlockForBill(vzPromise, "vz-1718", vz195, ["15", "", "15"])?.date, "2026-12-25",
  "§195 recordatorio casa con promesa 25-dic (compañía+monto)")
eq(agendaBlockForBill([{ date: "2026-12-25", note: "Bill — 15 — $38.03\nFrom 15" }], "vz-1718", vz195, ["15"])?.date, "2026-12-25",
  "§195 código corto exacto también casa")
eq(agendaBlockForBill([{ date: "2026-12-25", note: "Bill — T-Mobile — $38.03\nFrom 999" }], "vz-1718", vz195, ["15"]),
  undefined, "§195 otra compañía mismo monto NO casa")
eq(companyFromText("Your T-Mobile bill is ready. Amount due $115.43"), "T-Mobile", "compañía general T-Mobile")
eq(companyFromText("Reminder: your bill of $35 is due tomorrow."), "", "sin compañía no inventa")
eq(companyFromText("Su factura de ConEd vence el 20 de diciembre. Monto $86.20"), "ConEd", "compañía en español")

console.log(`bill-detect: ${n}/${n}`)
