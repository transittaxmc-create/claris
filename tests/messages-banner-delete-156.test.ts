/** §156 — foto de Miguel 2026-12-10 14:12 + «Delete not working» 14:13. */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { infoBanner, isNewBookingRequest, clientForMessage } from "../lib/crm/message-info.ts"
import { extractBill } from "../lib/crm/bill-detect.ts"

let n = 0
const eq = (a: unknown, b: unknown, label: string) => { assert.deepEqual(a, b, label); n++ }

// 1. Verizon bill, remitente corto «15»: sin banner, sí bill §141.
const verizon = { id: "v", fromPhone: "15", fromName: "15", status: "pending",
  body: "This is a quick reminder that your Verizon bill of $38.03 is due December 11. Please pay by 12/11/2026." }
eq(infoBanner(verizon, []), null, "Verizon sin banner")
eq(extractBill(verizon.body, { fromPhone: "15" }).isBill, true, "Verizon es bill")

// 2. Shah confirmación viaje existente: sin banner; nombre por teléfono si hay ficha.
const shah = { id: "s", fromPhone: "15168526314", status: "pending",
  body: "Reminder Tomorrow, Friday, December 11th, to confirm my pickup at 10:30 AM. Thanks" }
eq(infoBanner(shah, []), null, "Shah sin banner")
eq(isNewBookingRequest(shah), false, "Shah no es reserva nueva")
const clients = [{ id: "c1", name: "Mr. Shah", phone: "516-852-6314" }]
eq(clientForMessage(shah, clients)?.name, "Mr. Shah", "Shah nombre por teléfono")

// 3. Propio número «Okay»: sin banner.
eq(infoBanner({ id: "o", fromPhone: "19342008109", status: "pending", body: "Okay" }, []), null, "Okay propio sin banner")

// 4. Prueba interna APPROVED: sin banner.
eq(infoBanner({ id: "p", fromPhone: "19342008109", status: "approved",
  body: "PRUEBA INTERNA AMANI - muestra de verificacion" }, []), null, "prueba sin banner")

// 5. Reserva nueva real incompleta: banner SÍ.
const booking = { id: "b", fromPhone: "15165550123", status: "pending",
  body: "Hi, I need a ride tomorrow to JFK airport" }
eq(isNewBookingRequest(booking), true, "reserva nueva sí")
eq(!!infoBanner(booking, []), true, "reserva nueva con banner")

// 6. Cancelación / cambio / gracias: sin banner.
for (const body of ["Please cancel my ride tomorrow", "Can we change my pickup to 11 AM instead?", "Thank you so much"]) {
  eq(infoBanner({ id: "x", fromPhone: "15165550123", status: "pending", body }, []), null, "sin banner: " + body)
}

// 7. Borrado: ni cliente ni servidor bloquean APPROVED/despachado.
const screen = readFileSync(new URL("../components/copiloto/crm-screen.tsx", import.meta.url), "utf8")
const route = readFileSync(new URL("../app/api/crm/state/route.ts", import.meta.url), "utf8")
const mensajes = readFileSync(new URL("../components/copiloto/crm/mensajes.tsx", import.meta.url), "utf8")
eq(screen.includes("cannot be deleted"), false, "cliente no bloquea borrado")
eq(route.includes("outbox_messages_cannot_be_deleted"), false, "servidor no bloquea borrado")
eq(screen.includes('pendingDeletes.current.messages.add(id)'), true, "tumba siempre")
eq(mensajes.includes("Bill detected"), true, "§141 Bill detected restaurado")
eq(mensajes.includes("never entered the outbox"), true, "APPROVED dice la razón")

console.log(`messages-banner-delete-156: ${n}/${n}`)
