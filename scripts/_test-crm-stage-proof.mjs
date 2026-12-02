// Harness de la PRUEBA GPS DE ETAPA (decisión de Miguel, 2026-12-01
// ~20:29 EST) sobre el módulo REAL lib/crm/stage-proof.ts: cada
// pulsación de etapa gana su estampa una sola vez, terminar el
// viaje estampa "dropoff" (y "onboard" si el cierre la sella en el
// mismo acto), deshacer el cierre retira la dejada, y un parche que
// no es de etapa no estampa nada. Es la lógica que crm-screen.tsx
// aplica dentro de updateReservation — el único punto por donde
// pasan el hero de TODAY, CAR MODE, el Trip Detail y el cobro.
// Uso: node scripts/_test-crm-stage-proof.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = mkdtempSync(join(tmpdir(), "crm-stage-proof-"));
execFileSync(process.execPath, [
  join(root, "node_modules/typescript/bin/tsc"),
  join(root, "lib/crm/stage-proof.ts"),
  "--outDir", out,
  "--module", "esnext",
  "--target", "es2022",
  "--lib", "es2022,dom",
  "--moduleResolution", "bundler",
  "--skipLibCheck",
], { stdio: "inherit" });
renameSync(join(out, "stage-proof.js"), join(out, "stage-proof.mjs"));
const SP = await import(join(out, "stage-proof.mjs"));

let pass = 0, fail = 0;
const t = (name, cond, extra) => {
  if (cond) { pass++; console.log("  ok  " + name); }
  else { fail++; console.log("FAIL  " + name + (extra !== undefined ? "  → " + JSON.stringify(extra) : "")); }
};
const NOW = "2026-12-01T20:29:00.000Z";
const proof = (stage) => ({ stage, at: NOW, lat: 40.6683, lng: -73.3841, place: "Copiague, NY" });

console.log("\n== QUÉ ESTAMPA CADA PARCHE (proofStagesForPatch) ==");
t('"" + stage enroute → [enroute] (me voy)', JSON.stringify(SP.proofStagesForPatch({ stage: "", status: "Confirmed" }, { stage: "enroute" })) === '["enroute"]');
t('enroute + stage arrived → [arrived] (llegué)', JSON.stringify(SP.proofStagesForPatch({ stage: "enroute", status: "Confirmed" }, { stage: "arrived" })) === '["arrived"]');
t('arrived + stage onboard → [onboard] (recogí)', JSON.stringify(SP.proofStagesForPatch({ stage: "arrived", status: "Confirmed" }, { stage: "onboard" })) === '["onboard"]');
t('onboard + Completed sin stage → [dropoff] (dejé)', JSON.stringify(SP.proofStagesForPatch({ stage: "onboard", status: "Confirmed" }, { status: "Completed" })) === '["dropoff"]');
t('arrived + Completed sellando onboard → [onboard, dropoff] en el mismo acto', JSON.stringify(SP.proofStagesForPatch({ stage: "arrived", status: "Confirmed" }, { stage: "onboard", status: "Completed" })) === '["onboard","dropoff"]');
t('misma etapa otra vez → [] (no se re-estampa)', SP.proofStagesForPatch({ stage: "arrived", status: "Confirmed" }, { stage: "arrived" }).length === 0);
t('parche de cobro (paid/status sin etapa) → []', SP.proofStagesForPatch({ stage: "onboard", status: "Confirmed" }, { status: "Confirmed" }).length === 0);
t('ya Completed + Completed → [] (no hay segunda dejada)', SP.proofStagesForPatch({ stage: "onboard", status: "Completed" }, { status: "Completed" }).length === 0);
t('parche de notas/foto → []', SP.proofStagesForPatch({ stage: "", status: "Requested" }, {}).length === 0);

console.log("\n== DESHACER EL CIERRE (patchReopensTrip / removeStageProof) ==");
t('Completed → Confirmed es reapertura', SP.patchReopensTrip({ status: "Completed" }, { status: "Confirmed" }) === true);
t('Completed → Completed NO es reapertura', SP.patchReopensTrip({ status: "Completed" }, { status: "Completed" }) === false);
t('Confirmed → Completed NO es reapertura', SP.patchReopensTrip({ status: "Confirmed" }, { status: "Completed" }) === false);
{
  const after = SP.removeStageProof([proof("arrived"), proof("dropoff")], "dropoff");
  t('quitar dropoff deja las demás estampas', after.length === 1 && after[0].stage === "arrived", after);
}

console.log("\n== APPEND SIN DUPLICAR (appendStageProofs) ==");
{
  const first = SP.appendStageProofs([], [proof("enroute")]);
  t('primera estampa entra', first.length === 1 && first[0].stage === "enroute");
  const again = SP.appendStageProofs(first, [{ ...proof("enroute"), at: "2026-12-01T21:00:00.000Z" }]);
  t('la misma etapa NO se duplica ni se reescribe (manda la primera)', again === first);
  const ordered = SP.appendStageProofs([proof("onboard")], [proof("arrived")]);
  t('las estampas quedan en orden de flujo', ordered.map((p) => p.stage).join(",") === "arrived,onboard", ordered);
  const fromUndef = SP.appendStageProofs(undefined, [proof("arrived")]);
  t('proofs undefined (récord viejo) → arranca la lista', fromUndef.length === 1 && fromUndef[0].stage === "arrived");
}

console.log(`\n${pass} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
