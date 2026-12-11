import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { parseMessageForReservation } from "../lib/crm/parse-message.ts"
import { evalCalc } from "../lib/crm/calculator.ts"
import { alreadySent, emptyStatusSwitch, markSent, resetTripStatus } from "../lib/crm/status-switch.ts"
import { preserveExtras } from "../lib/crm/merge.ts"

let n = 0
const ok = (cond: unknown, msg: string) => { assert.ok(cond, msg); n++ }

// Autopopulate: texto real de Shah (2026-12-10 15:08 EST)
const shah = parseMessageForReservation(
  "Just a reminder\nSee you tomorrow morning at 10.30 am\nAt 62 Riviera Drive South\nMassapequa,NY\nGoing to 1283 York Avenue NY,NY\nPlease confirm",
  new Date("2026-12-10T15:08:00-05:00"),
)
ok(shah.pickupTime === "10:30", `hora 10:30, no ${shah.pickupTime}`)
ok(shah.serviceDate === "2026-12-11", `fecha mañana=2026-12-11, no ${shah.serviceDate}`)
ok((shah.pickupAddress || "").includes("62 Riviera Drive South"), `recogida: ${shah.pickupAddress}`)
ok((shah.pickupAddress || "").includes("Massapequa"), `recogida con ciudad: ${shah.pickupAddress}`)
ok((shah.dropoffAddress || "").includes("1283 York Avenue"), `destino: ${shah.dropoffAddress}`)

// Calculadora
ok(evalCalc("90+90") === 180, "90+90=180")
ok(evalCalc("90×2") === 180, "90×2=180")
ok(evalCalc("180÷2") === 90, "180÷2=90")
ok(evalCalc("100-15") === 85, "100-15=85")
ok(evalCalc("50+10×2") === 70, "precedencia")
ok(evalCalc("abc") === null, "basura rechazada")
ok(evalCalc("5÷0") === null, "división por cero rechazada")

// Nada automático + no repetir + RESET
let st = emptyStatusSwitch()
st = markSent(st, "trip1", "arrived", new Date("2026-12-11T14:38:16Z"))
ok(alreadySent(st, "trip1", "arrived"), "arrived marcado enviado")
ok(st.sentAt?.["trip1:arrived"] === "2026-12-11T14:38:16.000Z", "hora de envío guardada")
st = resetTripStatus(st, "trip1")
ok(!alreadySent(st, "trip1", "arrived"), "RESET habilita de nuevo")
ok(!st.sentAt?.["trip1:arrived"], "RESET limpia la hora")

// Reset en nube gana: stage=null NO se rellena con arrived local
const merged = preserveExtras(
  [{ id: "r1", stage: null, updatedAt: "2026-12-11T14:41:00Z" }],
  [{ id: "r1", stage: "arrived", updatedAt: "2026-12-11T14:38:16Z" }],
  ["stage"],
)
ok(merged[0].stage === null, "stage=null de la nube manda, arrived no resucita")

const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8")
const ui = read("components/copiloto/crm/status-switch-ui.tsx")
ok(!ui.includes("text the client automatically"), "sin texto automático")
ok(ui.includes("StatusMessagePanel") && ui.includes("Confirm & send"), "panel con confirmación")
ok(ui.includes("Nothing is sent automatically"), "aviso nada automático")
const hoy = read("components/copiloto/crm/hoy.tsx")
ok(!hoy.includes("sendStatus"), "TODAY/CAR no textean solos")
const td = read("components/copiloto/crm/trip-detail.tsx")
ok(td.includes('tx("DELETE")') && td.includes('tx("RESET")'), "DELETE+RESET lado a lado")
ok(td.includes("StatusMessagePanel"), "botón de status en la reserva")
ok(td.includes("Save note"), "Notes guarda aquí mismo")
ok(td.includes("refreshCloud()"), "abrir reserva trae la nube")
const reservas = read("components/copiloto/crm/reservas.tsx")
ok(reservas.includes("refreshCloud()"), "entrar a BOOKINGS trae la nube")
ok(reservas.includes("🧮"), "calculadora en el campo precio")
const mensajes = read("components/copiloto/crm/mensajes.tsx")
ok(mensajes.includes("messageAttended"), "atendido sale de PENDING")
ok(mensajes.includes("✓ in agenda"), "chip ✓ IN AGENDA")
const screen = read("components/copiloto/crm-screen.tsx")
ok(screen.includes("dirty.current[kind].has(x.id) || !synced.current[kind].has(x.id)"), "push solo dirty/nunca sincronizado")
const receipt = read("components/copiloto/crm/trip-receipt.tsx")
ok(receipt.includes("Island City Transit") && receipt.includes("Miguel Cabrera"), "recibo con marca y nombre")
ok(receipt.includes("doPrint"), "PRINT en ventana propia")
const sheets = read("components/copiloto/crm/sheets.tsx")
ok(sheets.includes("evalCalc"), "calculadora en popup de precio")

console.log(`package-168b: ${n}/${n} OK`)
