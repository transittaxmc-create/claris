// Harness del MERGE AL ABRIR LA CUENTA (decisión de Miguel,
// 2026-12-01 ~20:28 EST) sobre el módulo REAL
// lib/crm/account-merge.ts: al nacer la cuenta de una persona, el
// plan junta por nombre + teléfono TODOS sus viajes y mensajes
// anteriores SIN dueño y los mete en su récord — y jamás toca lo
// que ya pertenece a otra ficha, ni impone un match por teléfono
// cuando el nombre es claramente otra persona (guarda Shah /
// Margaret Sullivan). Compila los módulos reales de lib/crm con el
// mismo patrón de _test-crm-message-info.mjs.
// Uso: node scripts/_test-crm-account-merge.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = mkdtempSync(join(tmpdir(), "crm-acct-merge-"));
execFileSync(process.execPath, [
  join(root, "node_modules/typescript/bin/tsc"),
  join(root, "lib/crm/parse-message.ts"),
  join(root, "lib/crm/outbox.ts"),
  join(root, "lib/crm/draft-reply.ts"),
  join(root, "lib/crm/message-info.ts"),
  join(root, "lib/crm/account-merge.ts"),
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
const AM = await import(join(out, "account-merge.mjs"));

let pass = 0, fail = 0;
const t = (name, cond, extra) => {
  if (cond) { pass++; console.log("  ok  " + name); }
  else { fail++; console.log("FAIL  " + name + (extra !== undefined ? "  → " + JSON.stringify(extra) : "")); }
};

const MARGARET = { id: "c-margaret", name: "Margaret Sullivan", phone: "(516) 852-9900" };
const reservations = [
  // Viaje suelto de Margaret, sin ficha: su teléfono en la reserva.
  { id: "r-1", clientId: "", passengerName: "Margaret Sullivan", passengerPhone: "516-852-9900" },
  // Viaje suelto con el MISMO teléfono pero nombre de OTRA persona
  // (el número compartido/de prueba): la guarda lo deja fuera.
  { id: "r-2", clientId: "", passengerName: "Mr. Shah", passengerPhone: "(516) 852-9900" },
  // Viaje de otra ficha: jamás se toca.
  { id: "r-3", clientId: "c-shah", passengerName: "Margaret Sullivan", passengerPhone: "(516) 852-9900" },
  // Ya es de Margaret: no se reporta (ya está en casa).
  { id: "r-4", clientId: "c-margaret", passengerName: "Margaret Sullivan", passengerPhone: "(516) 852-9900" },
  // Sin teléfono en ningún lado comparable: nombre completo exacto.
  { id: "r-5", clientId: "", passengerName: "Margaret Sullivan", passengerPhone: "" },
  // Nombre suelto distinto: fuera.
  { id: "r-6", clientId: "", passengerName: "Tomás Herrera", passengerPhone: "(516) 555-0100" },
];
const messages = [
  // Entrante de Margaret, sin enlazar.
  { id: "m-1", clientId: "", reservationId: "", fromName: "Margaret Sullivan", fromPhone: "+1 (516) 852-9900" },
  // Saliente de Miguel amarrado al viaje r-1 (fromPhone suyo/vacío):
  // entra porque sigue a su reserva.
  { id: "m-2", clientId: "", reservationId: "r-1", fromName: "Island City Transit", fromPhone: "" },
  // Entrante con el teléfono de Margaret pero nombre de otro: fuera.
  { id: "m-3", clientId: "", reservationId: "", fromName: "Mr. Shah", fromPhone: "(516) 852-9900" },
  // De otra ficha: fuera.
  { id: "m-4", clientId: "c-shah", reservationId: "", fromName: "Margaret Sullivan", fromPhone: "(516) 852-9900" },
  // Nombre completo exacto sin teléfono: entra.
  { id: "m-5", clientId: "", reservationId: "", fromName: "Margaret Sullivan", fromPhone: "" },
];

console.log("\n== LA JUNTA AL NACER LA CUENTA (planHistoryMerge) ==");
{
  const plan = AM.planHistoryMerge(MARGARET, reservations, messages);
  t('entran los viajes sueltos de Margaret (r-1 por teléfono, r-5 por nombre exacto)', JSON.stringify([...plan.reservationIds].sort()) === '["r-1","r-5"]', plan);
  t('NO entra el viaje con su teléfono pero nombre de otra persona (r-2, guarda de identidad)', !plan.reservationIds.includes("r-2"));
  t('NO se toca el viaje de otra ficha (r-3)', !plan.reservationIds.includes("r-3"));
  t('entran sus mensajes sueltos (m-1 por teléfono, m-5 por nombre)', plan.messageIds.includes("m-1") && plan.messageIds.includes("m-5"), plan);
  t('la conversación sigue a su viaje: el saliente de r-1 entra entero (m-2)', plan.messageIds.includes("m-2"));
  t('NO entra el mensaje con su teléfono pero nombre de otro (m-3)', !plan.messageIds.includes("m-3"));
  t('NO se toca el mensaje de otra ficha (m-4)', !plan.messageIds.includes("m-4"));
  t('total: 2 viajes y 3 mensajes — constancia completa', plan.reservationIds.length === 2 && plan.messageIds.length === 3, plan);
}

console.log("\n== SIN TELÉFONO EN LA FICHA: SOLO NOMBRE COMPLETO EXACTO ==");
{
  const plan = AM.planHistoryMerge({ id: "c-x", name: "Tomás Herrera", phone: "" }, reservations, messages);
  t('entra solo su viaje por nombre exacto (r-6)', JSON.stringify(plan.reservationIds) === '["r-6"]', plan);
  t('un nombre suelto (1 token) nunca identifica: plan vacío', AM.planHistoryMerge({ id: "c-y", name: "Tomás", phone: "" }, reservations, messages).reservationIds.length === 0);
}

console.log("\n== SIN HISTORIAL: PLAN VACÍO ==");
{
  const plan = AM.planHistoryMerge({ id: "c-z", name: "Persona Nueva", phone: "(516) 555-7777" }, reservations, messages);
  t('nadie empareja → nada se mueve', plan.reservationIds.length === 0 && plan.messageIds.length === 0, plan);
}

console.log(`\n${pass} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
