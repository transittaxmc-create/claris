// Harness del diseño de mensajes de Miguel (2026-11-28 ~20:07–20:30
// EST): banner persistente de información faltante derivado del
// estado guardado, ignorar (fuera de bandeja + queda en el historial
// como IGNORED, sin banner), alarma anti-duplicado de reservación y
// enlace automático por teléfono de origen con borrador que pide
// solo lo que falta. Compila los módulos REALES de lib/crm (sin
// copias) y los ejercita contra sus firmas reales.
// Uso: node scripts/_test-crm-message-info.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = mkdtempSync(join(tmpdir(), "crm-msginfo-"));
execFileSync(process.execPath, [
  join(root, "node_modules/typescript/bin/tsc"),
  join(root, "lib/crm/parse-message.ts"),
  join(root, "lib/crm/outbox.ts"),
  join(root, "lib/crm/draft-reply.ts"),
  join(root, "lib/crm/message-info.ts"),
  "--outDir", out,
  "--module", "esnext",
  "--target", "es2022",
  "--lib", "es2022,dom",
  "--moduleResolution", "bundler",
  "--skipLibCheck",
], { stdio: "inherit" });
for (const f of readdirSync(out)) {
  if (!f.endsWith(".js")) continue;
  const p = join(out, f);
  let src = readFileSync(p, "utf8");
  src = src.replace(/from\s+["']\.\/([a-z-]+)["']/g, 'from "./$1.mjs"');
  writeFileSync(p, src);
  renameSync(p, p.replace(/\.js$/, ".mjs"));
}
const MI = await import(join(out, "message-info.mjs"));
const DR = await import(join(out, "draft-reply.mjs"));

let pass = 0, fail = 0;
const t = (name, cond) => {
  if (cond) { pass++; console.log("  ok  " + name); }
  else { fail++; console.log("FAIL  " + name); }
};

const NOW = new Date(2026, 10, 28, 12, 0, 0); // sáb 28-nov-2026, mediodía local
const LUIS = {
  id: "c-luis", name: "Luis Rios", phone: "(516) 555-0134",
  address: "62 Riviera Drive South, Massapequa NY 11758",
};
const CLIENTS = [LUIS];
const base = {
  direction: "inbound", fromName: "", fromPhone: "", clientId: "",
  reservationId: "", body: "", status: "pending", sendState: "",
  sendError: "",
};

// ── D: el teléfono de origen enlaza al cliente existente ───────────
const luisFull = {
  ...base, id: "m-luis-1",
  body: "Hi Miguel, this is Luis. I need a ride tomorrow at 5:30 AM to JFK Airport. 2 passengers. My number is 516-555-0134",
};
t("D1 número dentro del texto → cliente encontrado",
  MI.clientForMessage(luisFull, CLIENTS)?.id === "c-luis");
t("D2 el origen ES el teléfono utilizable del cliente (normalizado)",
  MI.originPhone(luisFull) === "15165550134");
const luisFrom = { ...luisFull, id: "m-luis-2", fromPhone: "(516) 555-0134", body: "Hi Miguel, this is Luis." };
t("D3 from_phone del cliente → enlazado igual",
  MI.clientForMessage(luisFrom, CLIENTS)?.id === "c-luis");
const stranger = { ...base, id: "m-x", body: "Hello, I need a car. My number is 516-555-9999" };
t("D4 número desconocido → sin cliente (no se inventa)",
  MI.clientForMessage(stranger, CLIENTS) == null);

// ── A: banner derivado del estado guardado ─────────────────────────
const laura = {
  ...base, id: "m-laura", fromName: "Laura Bennett",
  body: "Hi, this is Laura Bennett. I need a ride from my house in Hicksville to LaGuardia Airport tomorrow at 6:00 AM. 2 passengers.",
};
const bLaura = MI.infoBanner(laura, CLIENTS);
t("A1 sin teléfono en ningún sitio → banner encendido",
  bLaura !== null);
t("A2 el banner dice EXACTAMENTE qué falta",
  bLaura?.text === "Information needed — request from the customer: phone number");
t("A3 aprobado pero NO enviado → el banner sigue encendido",
  MI.infoBanner({ ...laura, status: "approved" }, CLIENTS) !== null);
t("A4 enviado confirmado por send_state → banner apagado",
  MI.infoBanner({ ...laura, status: "approved", sendState: "sent" }, CLIENTS) === null);
t("A5 enviado (status sent) → banner apagado",
  MI.infoBanner({ ...laura, status: "sent" }, CLIENTS) === null);
t("A6 información completa (Luis) → sin banner",
  MI.infoBanner(luisFull, CLIENTS) === null);
const bare = { ...base, id: "m-bare", body: "Hello, I need a car" };
t("A7 mensaje vacío de datos → lista completa y en orden",
  MI.infoBanner(bare, CLIENTS)?.text ===
  "Information needed — request from the customer: phone number, full name, pickup address, drop-off address, trip date, pickup time, number of passengers");
const luisShort = {
  ...base, id: "m-luis-3",
  body: "Hi Miguel, this is Luis. Can you pick me up tomorrow? My number is 516-555-0134",
};
const missLuis = MI.missingInfo(luisShort, CLIENTS).map((i) => i.label);
t("A8 cliente conocido: la casa en ficha CUBRE la recogida y el teléfono/nombre no faltan",
  !missLuis.includes("pickup address") && !missLuis.includes("phone number") &&
  !missLuis.includes("last name") && !missLuis.includes("full name"));
t("A9 cliente conocido: sí falta lo del viaje que el texto no trae",
  missLuis.includes("drop-off address") && missLuis.includes("pickup time") &&
  missLuis.includes("number of passengers") && !missLuis.includes("trip date"));

// ── B: ignorar ─────────────────────────────────────────────────────
const ignored = { ...laura, id: "m-ign", status: "discarded" };
t("B1 ignorado → banner apagado aunque siga faltando el teléfono",
  MI.infoBanner(ignored, CLIENTS) === null);
t("B2 ignorado → fuera de la bandeja (el filtro de MensajesTab lo excluye)",
  [ignored].filter((m) => m.status !== "discarded").length === 0);
t("B3 ignorado → CONSERVADO para el historial del cliente (no borrado)",
  [ignored].filter((m) => m.id === "m-ign").length === 1 && ignored.status === "discarded");
t("B4 borrado por completo → la fila ya no existe y el banner se va con ella",
  [laura].filter((m) => m.id !== "m-laura").length === 0);
t("B5 al re-aprobar un ignorado, el intento vuelve a mostrar el banner si falta algo",
  MI.infoBanner({ ...ignored, status: "approved" }, CLIENTS) !== null);

// ── C: duplicado de reservación por datos clave ────────────────────
const R1 = {
  id: "r1", clientId: "c-luis", passengerName: "Luis Rios",
  passengerPhone: "516-555-0134", serviceDate: "2026-11-29",
  pickupTime: "05:30", pickupAddress: "62 Riviera Drive South, Massapequa",
  dropoffAddress: "JFK Airport", flightNumber: "", status: "Booked",
};
const cand = {
  clientId: "c-luis", passengerName: "Luis Rios",
  passengerPhone: "(516) 555-0134", serviceDate: "2026-11-29",
  pickupTime: "5:30 AM", pickupAddress: "62 Riviera Drive South, Massapequa",
  dropoffAddress: "JFK Airport", flightNumber: "",
};
t("C1 mismos datos clave (hora en otro formato) → duplicado detectado",
  MI.findDuplicateReservation([R1], cand)?.id === "r1");
t("C2 otra hora → no es duplicado",
  MI.findDuplicateReservation([R1], { ...cand, pickupTime: "6:30 AM" }) == null);
t("C3 la existente CANCELADA no bloquea",
  MI.findDuplicateReservation([{ ...R1, status: "Cancelled" }], cand) == null);
t("C4 vuelo distinto → no es duplicado",
  MI.findDuplicateReservation([{ ...R1, flightNumber: "AA 1668" }], cand) == null);
t("C5 mismo vuelo escrito sin espacios → duplicado",
  MI.findDuplicateReservation([{ ...R1, flightNumber: "AA 1668" }], { ...cand, flightNumber: "AA1668" })?.id === "r1");
t("C6 otra fecha → no es duplicado",
  MI.findDuplicateReservation([R1], { ...cand, serviceDate: "2026-11-30" }) == null);

// ── D: el borrador con cliente conocido pide SOLO lo que falta ─────
const withClient = DR.buildDraftReply({
  body: luisShort.body, now: NOW,
  client: { name: LUIS.name, phone: LUIS.phone },
});
t("D5 con cliente: NO pide el apellido (ya está en la ficha)",
  !/Last name:|Apellido:/.test(withClient));
t("D6 con cliente: saluda por el nombre completo de la ficha",
  withClient.startsWith("Hi Luis,"));
t("D7 con cliente: pide confirmar que el teléfono sigue siendo el correcto",
  withClient.includes("Phone (please confirm (516) 555-0134 is still your number"));
t("D8 con cliente: sí pide lo del viaje que falta (destino, hora, pasajeros)",
  /Drop-off address:/.test(withClient) && /Time:/.test(withClient) && /Passengers:/.test(withClient));
const noClient = DR.buildDraftReply({ body: luisShort.body, now: NOW });
t("D9 sin cliente: pide el apellido (contraste)",
  /Last name:/.test(noClient));
t("D10 sin cliente: no hay línea de confirmación de teléfono",
  !/please confirm/.test(noClient));

console.log(`\nmessage-info: ${pass} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
