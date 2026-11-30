// Harness de la ronda Dixie (2026-11-30) sobre el módulo REAL
// lib/crm/stage.ts: FINISH TRIP completa la reserva (escribe
// Completed) desde CUALQUIER etapa previa del viaje — la acción de
// terminar no mira la etapa — y la pulsación del botón de etapa es
// total: desde cualquier etapa, una secuencia de pulsaciones llega
// a Completed sin reiniciar el flujo ni quedarse sin salida. Es la
// misma función que llaman el hero de TODAY, CAR MODE y el detalle
// de reservas.tsx.
// Uso: node scripts/_test-crm-stage.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = mkdtempSync(join(tmpdir(), "crm-stage-"));
execFileSync(process.execPath, [
  join(root, "node_modules/typescript/bin/tsc"),
  join(root, "lib/crm/stage.ts"),
  "--outDir", out,
  "--module", "esnext",
  "--target", "es2022",
  "--lib", "es2022,dom",
  "--moduleResolution", "bundler",
  "--skipLibCheck",
], { stdio: "inherit" });
renameSync(join(out, "stage.js"), join(out, "stage.mjs"));
const ST = await import(join(out, "stage.mjs"));

let pass = 0, fail = 0;
const t = (name, cond, extra) => {
  if (cond) { pass++; console.log("  ok  " + name); }
  else { fail++; console.log("FAIL  " + name + (extra !== undefined ? "  → " + JSON.stringify(extra) : "")); }
};
const NOW = "2026-11-30T22:00:00.000Z";
const STAGES = ["", "enroute", "arrived", "onboard"];

console.log("\n== (c) LA ACCIÓN DE TERMINAR NO MIRA LA ETAPA ==");
for (const s of STAGES) {
  const patch = ST.finishTripPatch(NOW);
  t(`finishTripPatch con etapa previa "${s || "(vacía)"}": escribe Completed`, patch.status === "Completed" && patch.updatedAt === NOW, patch);
}

console.log("\n== (c) PULSACIÓN POR ETAPA (stageButtonPress) ==");
{
  const p0 = ST.stageButtonPress("", NOW);
  t('"" → avanza a enroute y arma peajes, sin completar', p0.patch.stage === "enroute" && p0.armsTolls === true && p0.completes === false && p0.patch.status === undefined, p0);
  const p1 = ST.stageButtonPress("enroute", NOW);
  t('"enroute" → avanza a arrived, sin completar', p1.patch.stage === "arrived" && p1.completes === false && p1.patch.status === undefined, p1);
  const p2 = ST.stageButtonPress("arrived", NOW);
  t('"arrived" → FINISH: escribe Completed (el hueco de Dixie, cerrado)', p2.completes === true && p2.patch.status === "Completed", p2);
  t('"arrived" → la etapa queda sellada onboard (el pasajero abordó)', p2.patch.stage === "onboard", p2.patch);
  const p3 = ST.stageButtonPress("onboard", NOW);
  t('"onboard" → FINISH: escribe Completed', p3.completes === true && p3.patch.status === "Completed", p3);
  const pX = ST.stageButtonPress("etapa-rara-de-la-nube", NOW);
  t("etapa desconocida → termina (nunca reinicia a \"\" ni se atasca)", pX.completes === true && pX.patch.status === "Completed", pX);
  const pU = ST.stageButtonPress(undefined, NOW);
  t("etapa undefined → avanza a enroute (viaje sin empezar)", pU.patch.stage === "enroute" && pU.completes === false, pU);
}

console.log("\n== (c) SECUENCIA COMPLETA DESDE CADA ETAPA ==");
for (const start of [...STAGES, "etapa-rara"]) {
  let stage = start;
  let status = "Requested";
  let presses = 0;
  while (status !== "Completed" && presses < 6) {
    const press = ST.stageButtonPress(stage, NOW);
    if (press.patch.stage) stage = press.patch.stage;
    if (press.patch.status) status = press.patch.status;
    presses++;
  }
  t(`desde "${start || "(vacía)"}": Completed en ${presses} pulsación(es), sin atasco`, status === "Completed", { stage, presses });
}

console.log("\n== (c) RÓTULOS: EL BOTÓN NOMBRA SU ACCIÓN ==");
t('"" → ON THE WAY', ST.stageBtnLabel("") === "ON THE WAY", ST.stageBtnLabel(""));
t('"enroute" → ARRIVED', ST.stageBtnLabel("enroute") === "ARRIVED", ST.stageBtnLabel("enroute"));
t('"arrived" → FINISH TRIP', ST.stageBtnLabel("arrived") === "FINISH TRIP", ST.stageBtnLabel("arrived"));
t('"onboard" → FINISH TRIP', ST.stageBtnLabel("onboard") === "FINISH TRIP", ST.stageBtnLabel("onboard"));

console.log(`\nstage: ${pass} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
