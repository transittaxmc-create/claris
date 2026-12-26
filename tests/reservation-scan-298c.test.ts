import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { normalizeReservationScan, type ReservationScanFields } from "../lib/crm/reservation-scan-normalize.ts"

// §298c — Miguel re-probó 2026-12-25 22:44 EST tras §298b y dijo que
// no leía correctamente y parecía un parche. Diferencia encontrada:
// su teléfono pudo recoger la foto con la copia vieja (la recarga de
// actualización espera a que no esté tocando) y la fecha dependía
// del criterio del lector IA. Corrección: guarda de versión antes
// de recoger (la foto no se procesa con código viejo) + reglas
// deterministas sobre la transcripción.

const app = readFileSync(new URL("../components/copiloto/copiloto-app.tsx", import.meta.url), "utf8")
const route = readFileSync(new URL("../app/api/scan-receipt/route.ts", import.meta.url), "utf8")
const scanner = readFileSync(new URL("../components/copiloto/receipt-scanner.tsx", import.meta.url), "utf8")

const SOURCE =
  "Upcoming Reservation $84.86 Tomorrow at 1:30 PM 4.91 UberXL 85 min (44.0 mi) trip " +
  "Be online by 1:00 PM This affects your Reserve access Cottage Walk, Babylon 1:30 PM " +
  "E 72nd St, New York 2:55 PM What to know Be online 30 min before pickup"

test("§298c foto real: campos perfectos aunque la IA los deje mal/vacíos", () => {
  // Lo peor que un lector puede devolver: fecha hoy, recogida = online,
  // sin plataforma ni direcciones. La regla determinista lo corrige.
  const r = normalizeReservationScan<ReservationScanFields>(
    {
      platform: "unknown",
      platformIdentified: false,
      documentType: "unknown",
      date: "2026-12-25",
      pickupTime: "1:00 PM",
      sourceText: SOURCE,
    },
    "2026-12-25",
  )
  assert.equal(r.date, "2026-12-26")
  assert.equal(r.pickupTime, "1:30 PM")
  assert.equal(r.dropoffTime, "2:55 PM")
  assert.equal(r.pickup, "Cottage Walk, Babylon")
  assert.equal(r.dropoff, "E 72nd St, New York")
  assert.equal(r.platform, "uber")
  assert.equal(r.platformIdentified, true)
  assert.match(String(r.platformEvidence), /UberXL/)
  assert.equal(r.displayedTotal, 84.86)
  assert.equal(r.netAmount, 84.86)
  assert.equal(r.durationMinutes, 85)
  assert.equal(r.distance, 44.0)
  assert.equal(r.distanceUnit, "mi")
  assert.equal(r.documentType, "voucher")
})

test("§298c Today/Tonight es hoy; día de semana es el próximo", () => {
  const today = normalizeReservationScan<ReservationScanFields>(
    { date: "2026-12-26", sourceText: "Upcoming Reservation $40.00 Today at 6:00 PM UberX Be online by 5:30 PM A St, Queens 6:00 PM B St, Bronx 6:40 PM" },
    "2026-12-25",
  )
  assert.equal(today.date, "2026-12-25")
  assert.equal(today.pickupTime, "6:00 PM")
  const sat = normalizeReservationScan<ReservationScanFields>(
    { sourceText: "Upcoming Reservation $40.00 Saturday at 6:00 PM Lyft XL Be online by 5:30 PM A St, Queens 6:00 PM B St, Bronx 6:40 PM" },
    "2026-12-25", // viernes
  )
  assert.equal(sat.date, "2026-12-26")
  assert.equal(sat.platform, "lyft")
})

test("§298c no toca documentos que no son reserva", () => {
  const r = normalizeReservationScan<ReservationScanFields>(
    { platform: "uber", date: "2026-12-20", sourceText: "Your earnings Fare $20.00 Tip $3.00 Trip balance $23.00" },
    "2026-12-25",
  )
  assert.equal(r.date, "2026-12-20")
  assert.equal(r.displayedTotal, undefined)
})

test("§298c la foto no se recoge con código viejo: guarda de versión antes del pickup", () => {
  const handler = app.slice(app.indexOf("Photo received — Scan") - 4000, app.indexOf("Photo received — Scan"))
  const guardAt = handler.indexOf("compareVersion")
  const pickupAt = handler.indexOf("pickupScanInboxFile(inboxIds[0])")
  assert.ok(guardAt > -1 && pickupAt > -1 && guardAt < pickupAt)
  assert.match(handler, /estado === "older"/)
  assert.match(handler, /window\.location\.replace/)
})

test("§298c versión visible para Miguel y normalizador en ambas puertas", () => {
  assert.match(app, /Photo received — Scan[\s\S]{0,300}build /)
  assert.match(scanner, /Scan document[\s\S]{0,300}build /)
  const uses = route.match(/normalizeReservationScan\(/g) || []
  assert.equal(uses.length, 2) // platform-income + dispatch/trip
})
