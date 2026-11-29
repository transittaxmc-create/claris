// Prueba de la extracción compartida (lib/crm/parse-message.ts) y del
// borrador local (lib/crm/draft-reply.ts) — fallos A y B del 2026-11-28.
// Se importan los módulos reales compilados con el tsc del proyecto.
// Ejecutar: node scripts/_test-crm-draft.mjs
import { execFileSync } from "node:child_process"
import { mkdtempSync, renameSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

const ROOT = resolve(import.meta.dirname, "..")
const tmp = mkdtempSync(join(tmpdir(), "crm-draft-test-"))
execFileSync(
  process.execPath,
  [
    join(ROOT, "node_modules", "typescript", "bin", "tsc"),
    join(ROOT, "lib", "crm", "parse-message.ts"),
    join(ROOT, "lib", "crm", "draft-reply.ts"),
    "--outDir", tmp,
    "--module", "esnext",
    "--target", "es2022",
    "--lib", "es2022,dom",
    "--moduleResolution", "bundler",
    "--skipLibCheck",
  ],
  { stdio: "inherit" },
)
renameSync(join(tmp, "parse-message.js"), join(tmp, "parse-message.mjs"))
renameSync(join(tmp, "draft-reply.js"), join(tmp, "draft-reply.mjs"))
// draft-reply.mjs importa "./parse-message" sin extensión: se reescribe
// el import del artefacto de prueba (el código de la app no se toca).
import { readFileSync, writeFileSync } from "node:fs"
writeFileSync(
  join(tmp, "draft-reply.mjs"),
  readFileSync(join(tmp, "draft-reply.mjs"), "utf8").replace('from "./parse-message"', 'from "./parse-message.mjs"'),
)
const { parseMessageForReservation } = await import(pathToFileURL(join(tmp, "parse-message.mjs")))
const { buildDraftReply, detectMessageLanguage, missingReservationFields } = await import(pathToFileURL(join(tmp, "draft-reply.mjs")))

const NOW = new Date(2026, 10, 28, 19, 30) // sábado 2026-11-28, como la llamada
let pass = 0, fail = 0
const check = (label, cond, extra = "") => {
  if (cond) { pass++; console.log("  ✓", label) }
  else { fail++; console.log("  ✗", label, extra) }
}

// ── Laura Bennett — texto REAL (foto de Miguel, 2026-11-28 19:31) ──
const LAURA = "Hi, this is Laura Bennett. I need a ride today at 2:30 PM from 214 Division Avenue, Massapequa, NY 11747 to Penn Station in Manhattan. Just me, one passenger. Please confirm, thank you."
const lp = parseMessageForReservation(LAURA, NOW)
console.log("\nLAURA — parse:", JSON.stringify(lp))
check("nombre del cuerpo", lp.senderName === "Laura Bennett", lp.senderName)
check("pickup completo", lp.pickupAddress === "214 Division Avenue, Massapequa, NY 11747", lp.pickupAddress)
check("dropoff Penn Station", lp.dropoffAddress === "Penn Station in Manhattan", lp.dropoffAddress)
check("hora 14:30", lp.pickupTime === "14:30", lp.pickupTime)
check("fecha hoy", lp.serviceDate === "2026-11-28", lp.serviceDate)
check("pasajeros 1 (en palabras)", lp.passengers === 1, String(lp.passengers))
check("sin campos faltantes", missingReservationFields(lp).length === 0, JSON.stringify(missingReservationFields(lp)))
const ld = buildDraftReply({ body: LAURA, now: NOW })
console.log("LAURA — borrador:\n" + ld)
check("borrador en inglés", detectMessageLanguage(LAURA) === "en")
check("borrador saluda a Laura", ld.includes("Hi Laura"))
check("borrador trae la ruta", ld.includes("214 Division Avenue") && ld.includes("Penn Station"))
check("borrador pide YES", ld.includes("reply YES"))
check("borrador sin precio", !/\$\s?\d/.test(ld))
check("firma solo Miguel", ld.trimEnd().endsWith("Miguel"))

// ── Daniel Okafor — elementos REALES confirmados (preview de la
// bandeja + lo que Miguel vio en el formulario: terminal y hora;
// destino Newark). El cuerpo completo vive solo en la nube. ──
const DANIEL = "Hello, Daniel Okafor here. I need a car tomorrow at 5:30 AM to Newark Airport, Terminal C. Thank you."
const dp = parseMessageForReservation(DANIEL, NOW)
console.log("\nDANIEL — parse:", JSON.stringify(dp))
check("nombre del cuerpo", dp.senderName === "Daniel Okafor", dp.senderName)
check("fecha mañana", dp.serviceDate === "2026-11-29", dp.serviceDate)
check("hora 05:30", dp.pickupTime === "05:30", dp.pickupTime)
check("destino Newark Airport", dp.dropoffAddress === "Newark Airport", dp.dropoffAddress)
check("aeropuerto EWR por nombre", dp.airport === "EWR", dp.airport)
check("terminal C", dp.terminal === "C", dp.terminal)
const dd = buildDraftReply({ body: DANIEL, now: NOW })
console.log("DANIEL — borrador:\n" + dd)
check("borrador en inglés", detectMessageLanguage(DANIEL) === "en")
check("mini-form pide pickup", dd.includes("Pickup address:"))
check("mini-form pide pasajeros", dd.includes("Passengers:"))
check("mini-form NO pide fecha ni hora (ya están)", !dd.includes("Date:") && !dd.includes("Time:"))

// ── Roberto en ESPAÑOL incompleto — fixture inventado para la prueba ──
const ROBERTO_ES = "Buenas, soy Roberto Delgado. Necesito un carro para mañana a las 8 de la mañana. Gracias."
const rp = parseMessageForReservation(ROBERTO_ES, NOW)
console.log("\nROBERTO ES — parse:", JSON.stringify(rp))
check("nombre del cuerpo (soy)", rp.senderName === "Roberto Delgado", rp.senderName)
check("fecha mañana (no 'de la mañana')", rp.serviceDate === "2026-11-29", rp.serviceDate)
check("hora 08:00 (de la mañana)", rp.pickupTime === "08:00", rp.pickupTime)
const rd = buildDraftReply({ body: ROBERTO_ES, now: NOW })
console.log("ROBERTO ES — borrador:\n" + rd)
check("borrador en español", detectMessageLanguage(ROBERTO_ES) === "es")
check("mini-form ES pide recogida", rd.includes("Dirección de recogida:"))
check("mini-form ES pide destino", rd.includes("Dirección de destino:"))
check("mini-form ES pide pasajeros", rd.includes("Pasajeros:"))
check("mini-form ES NO pide fecha ni hora", !rd.includes("Fecha:") && !rd.includes("Hora:"))
check("firma solo Miguel", rd.trimEnd().endsWith("Miguel"))

// ── Regla de Miguel: manda el IDIOMA DEL MENSAJE, no el nombre ──
const ROBERTO_EN = "Hello, this is Roberto Delgado. I need a ride tomorrow at 9:00 AM from 50 Main Street, Hempstead, NY 11550 to JFK Airport. 2 passengers."
const ren = buildDraftReply({ body: ROBERTO_EN, now: NOW })
console.log("\nROBERTO EN — borrador:\n" + ren)
check("nombre español + mensaje inglés → borrador inglés", detectMessageLanguage(ROBERTO_EN) === "en" && ren.includes("Hi Roberto") && ren.includes("reply YES"))

// ── Precio: solo si el cliente lo pidió ──
const KEVIN = "Hi, this is Kevin. How much is a ride tomorrow at 10:00 AM from 214 Division Avenue, Massapequa, NY 11747 to JFK Airport? We are 3 passengers."
const kp = parseMessageForReservation(KEVIN, NOW)
const kd = buildDraftReply({ body: KEVIN, now: NOW })
console.log("\nKEVIN — parse:", JSON.stringify(kp), "\nKEVIN — borrador:\n" + kd)
check("priceAsked detectado", kp.priceAsked === true)
check("borrador atiende el precio pedido", kd.includes("About the price"))
check("borrador completo (sin mini-form)", missingReservationFields(kp).length === 0, JSON.stringify(missingReservationFields(kp)))

rmSync(tmp, { recursive: true, force: true })
console.log(`\n${pass} pasadas / ${fail} falladas`)
process.exit(fail ? 1 : 0)
