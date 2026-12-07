// Harness de la ronda Dixie (2026-11-30) sobre los módulos REALES
// de lib/crm: (a) la guarda de ruta plausibleRoute — una frase
// coloquial "from … to …" ya no fija recogida/destino con basura —
// sin regresiones en los casos que ya pasaban (Laura from/to,
// Daniel ride-to, recogida de aeropuerto, desde/hasta, y el caso
// Tomás Herrera recogida-en/hasta con su missingInfo real); y
// (b) el emparejamiento de nombres con apóstrofo en ambos sentidos
// (O'Connor ≡ Oconnor) sin abrir la guarda de identidad.
// Uso: node scripts/_test-crm-parse-guard.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = mkdtempSync(join(tmpdir(), "crm-parse-guard-"));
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
const PM = await import(join(out, "parse-message.mjs"));
const MI = await import(join(out, "message-info.mjs"));

let pass = 0, fail = 0;
const t = (name, cond, extra) => {
  if (cond) { pass++; console.log("  ok  " + name); }
  else { fail++; console.log("FAIL  " + name + (extra !== undefined ? "  → " + JSON.stringify(extra) : "")); }
};

console.log("\n== (a) GUARDA DE RUTA: LA FRASE DE DIXIE ==");
{
  const PHRASE = "a gift from my wife to celebrate, pick me up at JFK";
  const p = PM.parseMessageForReservation(PHRASE);
  t("la frase coloquial NO fija pickup con basura (≠ 'my wife')", p.pickupAddress !== "my wife", p.pickupAddress);
  t("la frase coloquial NO fija dropoff con basura (≠ 'celebrate')", p.dropoffAddress !== "celebrate", p.dropoffAddress);
  t("el patrón bueno SÍ tiene turno: pickup = JFK (pick me up)", p.pickupAddress === "JFK", p.pickupAddress);
  t("sin destino real en la frase: dropoff queda vacío (no se inventa)", p.dropoffAddress === undefined, p.dropoffAddress);
  t("plausibleRoute('my wife','celebrate') = false", PM.plausibleRoute("my wife", "celebrate") === false);
  t("plausibleRoute('home','meet John') = false (verbo social)", PM.plausibleRoute("home", "meet John") === false);
  t("plausibleRoute con 'pick me up' dentro = false", PM.plausibleRoute("my house", "pick me up at 5") === false);
}

console.log("\n== (a) SIN REGRESIONES: LAS RUTAS DE VERDAD SIGUEN ==");
{
  const laura = PM.parseMessageForReservation("Hi, this is Laura Bennett. I need a ride today at 2:30 PM from 214 Division Avenue, Massapequa, NY 11747 to Penn Station in Manhattan. Just me, one passenger. Please confirm, thank you.");
  t("Laura from/to: pickup intacta", laura.pickupAddress === "214 Division Avenue, Massapequa, NY 11747", laura.pickupAddress);
  t("Laura from/to: dropoff intacto", laura.dropoffAddress === "Penn Station in Manhattan", laura.dropoffAddress);
  t("plausibleRoute('my house','JFK Airport') = true (posesivo + lugar)", PM.plausibleRoute("my house", "JFK Airport") === true);
  const daniel = PM.parseMessageForReservation("Hi, Daniel Okafor here. I need a car tomorrow at 5:30 AM to Newark Airport, Terminal C.");
  t("Daniel ride-to: dropoff = Newark Airport, Terminal C", (daniel.dropoffAddress || "").startsWith("Newark Airport"), daniel.dropoffAddress);
  const shah = PM.parseMessageForReservation("Please pick me up at JFK Terminal 8 and take me to 62 Riviera Drive South, Massapequa.");
  t("recogida de aeropuerto: pickup = JFK Terminal 8", shah.pickupAddress === "JFK Terminal 8", shah.pickupAddress);
  t("recogida de aeropuerto: dropoff por take-me-to", shah.dropoffAddress === "62 Riviera Drive South, Massapequa", shah.dropoffAddress);
  // Nota: con el orden "…hasta JFK mañana a las 6…" la captura
  // desde/hasta deja "JFK mañana" — comportamiento PREEXISTENTE del
  // parser (verificado contra el archivo original de main, sin la
  // guarda), fuera del alcance de esta ronda; la frase de prueba usa
  // el orden natural "…hasta JFK a las 6 de la mañana".
  const es = PM.parseMessageForReservation("Necesito un viaje desde mi casa en Copiague hasta JFK a las 6 de la mañana.");
  t("desde/hasta: 'mi casa' NO es persona → pickup pasa la guarda", es.pickupAddress === "mi casa en Copiague", es.pickupAddress);
  t("desde/hasta: dropoff = JFK", es.dropoffAddress === "JFK", es.dropoffAddress);
}

console.log("\n== (a) TOMÁS HERRERA: TEXTO Y missingInfo REAL ==");
const TOMAS_BODY = "Hola Miguel, soy Tomás Herrera. Necesito un viaje mañana a las 8 de la mañana. Recogida en Penn Station, Manhattan hasta 1120 Old Country Road, Westbury, NY 11590. Somos 2 pasajeros.";
{
  const p = PM.parseMessageForReservation(TOMAS_BODY);
  t("Tomás: pickup = Penn Station, Manhattan", p.pickupAddress === "Penn Station, Manhattan", p.pickupAddress);
  t("Tomás: dropoff = 1120 Old Country Road, Westbury, NY 11590", p.dropoffAddress === "1120 Old Country Road, Westbury, NY 11590", p.dropoffAddress);
  const msg = { id: "m-tomas", direction: "inbound", status: "pending", fromName: "Tomás Herrera", fromPhone: "", body: TOMAS_BODY, clientId: "", reservationId: "", sendState: "", sendError: "" };
  const missing = MI.missingInfo(msg, []).map((i) => i.label);
  t("Tomás: missingInfo = SOLO el teléfono", JSON.stringify(missing) === JSON.stringify(["phone number"]), missing);
  const banner = MI.infoBanner(msg, []);
  t("Tomás: el banner dice exactamente eso", banner?.text === "Information needed — request from the customer: phone number", banner?.text);
}

console.log("\n== (b) APÓSTROFO: O'Connor ≡ Oconnor, SIN COLISIONES ==");
{
  t("tokens: O'Connor ≡ Oconnor", JSON.stringify(MI.nameTokensOf("Daniel O'Connor")) === JSON.stringify(MI.nameTokensOf("Daniel Oconnor")), MI.nameTokensOf("Daniel O'Connor"));
  t("tokens: apóstrofo tipográfico (’) igual", JSON.stringify(MI.nameTokensOf("Daniel O’Connor")) === JSON.stringify(["daniel", "oconnor"]), MI.nameTokensOf("Daniel O’Connor"));
  const stored = [{ id: "c-daniel", name: "Daniel Oconnor", phone: "516-555-0100" }];
  t("ficha sin apóstrofo ⇐ nombre con apóstrofo (clientByExactName)", MI.clientByExactName("Daniel O'Connor", stored)?.id === "c-daniel");
  const stored2 = [{ id: "c-daniel2", name: "Daniel O'Connor", phone: "516-555-0100" }];
  t("ficha con apóstrofo ⇐ nombre sin apóstrofo (clientByExactName)", MI.clientByExactName("Daniel Oconnor", stored2)?.id === "c-daniel2");
  t("O'Connor NO es 'claramente distinto' de Oconnor", MI.namesClearlyDifferent("Daniel O'Connor", "Daniel Oconnor") === false);
  t("la guarda sigue firme: Margaret Sullivan ≠ Daniel O'Connor", MI.namesClearlyDifferent("Margaret Sullivan", "Daniel O'Connor") === true);
  const msgMatch = { id: "m-d1", direction: "inbound", status: "pending", fromName: "Daniel O'Connor", fromPhone: "516-555-0100", body: "Hi, this is Daniel O'Connor.", clientId: "", reservationId: "", sendState: "", sendError: "" };
  t("mensaje de O'Connor enlaza SU ficha (guardada sin apóstrofo) por teléfono", MI.clientForMessage(msgMatch, stored)?.id === "c-daniel");
  const shahFile = [{ id: "c-shah", name: "Mr. Shah", phone: "934-200-8109" }];
  const msgStranger = { ...msgMatch, id: "m-d2", fromPhone: "934-200-8109" };
  t("con el número de Shah, O'Connor NO hereda la ficha de Shah", MI.clientForMessage(msgStranger, shahFile) === undefined);
}

console.log(`\nparse-guard: ${pass} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
