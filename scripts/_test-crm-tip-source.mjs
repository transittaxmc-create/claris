// Harness del arreglo tip/tipAmount (2026-12-01, previo visual de
// Vera): la fila de cobro del Trip Detail pintaba solo `r.tip` y
// mostraba Tip $0.00 mientras el CHARGE sumaba los $12 que el
// formulario escribió en `tipAmount`. Fuente única: `tipOf()` en
// components/copiloto/crm/sheets.tsx, usada por chargeTotal, por el
// tipSum de la hoja de cobro y por la fila del Trip Detail.
// Extensión (orden de Miguel, 2026-12-01 ~21:15 EST): el gemelo del
// defecto en el RECIBO DE PANTALLA (trip-receipt.tsx) — su fila Tip
// y su texto de compartir leían el mismo campo huérfano `r.tip`;
// ahora leen `tipOf(r)`, la misma fuente que su TOTAL (chargeTotal)
// y que el Trip Detail. El recibo impreso (snapshot de la nube,
// tip_amount) no se toca.
//
// sheets.tsx es un componente (React, alias @/, Supabase) y no se
// puede importar suelto en node; el harness extrae el TEXTO REAL de
// `tipOf` y `chargeTotal` del archivo y lo evalúa tal cual, con
// `roundMoney` extraído también de helpers.ts. `waitFeeOf` se fija
// en 0 porque el viaje de ejemplo de Vera no tiene espera (Fare $55
// + Tip $12 = CHARGE $67 exactos). Uso: node scripts/_test-crm-tip-source.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const sheets = readFileSync(join(root, "components/copiloto/crm/sheets.tsx"), "utf8");
const detail = readFileSync(join(root, "components/copiloto/crm/trip-detail.tsx"), "utf8");
const receipt = readFileSync(join(root, "components/copiloto/crm/trip-receipt.tsx"), "utf8");
const helpers = readFileSync(join(root, "components/copiloto/crm/helpers.ts"), "utf8");

let pass = 0, fail = 0;
const t = (name, cond, extra) => {
  if (cond) { pass++; console.log("  ok  " + name); }
  else { fail++; console.log("FAIL  " + name + (extra !== undefined ? "  → " + JSON.stringify(extra) : "")); }
};

const grab = (src, re, label) => {
  const m = src.match(re);
  if (!m) throw new Error("No se encontró " + label);
  return m[0];
};

// --- El código real, extraído de los archivos del lote ---
const roundMoneySrc = grab(helpers, /export const roundMoney = \(n: number\): number => .*/, "roundMoney");
const tipOfSrc = grab(sheets, /export const tipOf = \(r: CRMReservation\): number =>\n  .*/, "tipOf");
const chargeSrc = grab(sheets, /export const chargeTotal = \(r: CRMReservation\): number => \{[\s\S]*?\n\}/, "chargeTotal");

const strip = (s) => s
  .replace("export const", "const")
  .replace("(n: number): number =>", "(n) =>")
  .replace("(r: CRMReservation): number =>", "(r) =>");
const factory = new Function(
  "waitFeeOf",
  `${strip(roundMoneySrc)}
   ${strip(tipOfSrc)}
   ${strip(chargeSrc)}
   return { tipOf, chargeTotal };`
);
const { tipOf, chargeTotal } = factory(() => 0);
const money = (n) => "$" + (Number(n) || 0).toFixed(2);

console.log("\n== LA FUENTE ES ÚNICA (fuente) ==");
t("chargeTotal pasa por tipOf(r)", chargeSrc.includes("const tip = tipOf(r)"), chargeSrc);
t("fareAllIn total suma la propina por separado", chargeSrc.includes("roundMoney((Number(r.fare) || 0) + tip)"), chargeSrc);
t("el desglose Tip de la hoja incluye también tarifas all-in", sheets.includes("const tipSum = roundMoney(targets.reduce((s, x) => s + tipOf(x), 0))"));
t("la fila Tip del Trip Detail pinta tipOf(r)", detail.includes("<b>{money(tipOf(r))}</b>"));
t("la fila Tip ya NO pinta r.tip a secas", !detail.includes("<b>{money(Number(r.tip) || 0)}</b>"));
t("el tipSum de la hoja de cobro pasa por tipOf(x)", sheets.includes("tipOf(x)"));
t("el recibo de pantalla importa tipOf de ./sheets", receipt.includes('import { chargeTotal, tipOf, waitFeeOf } from "./sheets"'));
t("el recibo de pantalla saca su tip de tipOf(r)", receipt.includes("const tip = tipOf(r)"));
t("la fila Tip del recibo pinta ese tip canónico", receipt.includes('[tx("Tip"), tip],'));
t("el texto de compartir del recibo usa el tip canónico", receipt.includes('${tx("Tip")} ${money(tip)}'));
t("el recibo de pantalla ya NO lee el campo huérfano r.tip", !receipt.includes("Number(r.tip) || 0"));

console.log("\n== EL CASO DE VERA: formulario Tip $12 (tipAmount), Fare $55 ==");
{
  const r = { fare: 55, tolls: 0, tip: 0, tipAmount: 12, fareAllIn: false };
  t("tipOf(r) = 12 (el campo que escribió el formulario)", tipOf(r) === 12, tipOf(r));
  t("la fila pinta Tip $12.00", money(tipOf(r)) === "$12.00", money(tipOf(r)));
  t("CHARGE = $67 (55 + 12, sin tocar el cálculo)", chargeTotal(r) === 67, chargeTotal(r));
}

console.log("\n== EL MISMO CASO EN EL RECIBO DE PANTALLA: Fare $55 + Tip $12 (tipAmount) ==");
{
  const r = { fare: 55, tolls: 0, tip: 0, tipAmount: 12, fareAllIn: false };
  t("la fila Tip del recibo pinta $12.00 (tipOf, no el huérfano)", money(tipOf(r)) === "$12.00", money(tipOf(r)));
  t("el TOTAL del recibo es $67.00 (chargeTotal, la misma fuente)", money(chargeTotal(r)) === "$67.00", money(chargeTotal(r)));
  const legado = { fare: 55, tolls: 0, tip: 12, tipAmount: 0, fareAllIn: false };
  t("legado en el recibo: tip en `tip` pinta $12.00 y total $67.00", money(tipOf(legado)) === "$12.00" && money(chargeTotal(legado)) === "$67.00");
}

console.log("\n== CASOS BORDE ==");
{
  const legado = { fare: 55, tolls: 0, tip: 12, tipAmount: 0, fareAllIn: false };
  t("legado: tip en `tip` también pinta y suma 12/67", tipOf(legado) === 12 && chargeTotal(legado) === 67);
  const ambos = { fare: 55, tolls: 0, tip: 5, tipAmount: 12, fareAllIn: false };
  t("ambos campos: manda el mayor (12), NUNCA la suma (17)", tipOf(ambos) === 12 && chargeTotal(ambos) === 67);
  const cero = { fare: 55, tolls: 0, tip: 0, tipAmount: 0, fareAllIn: false };
  t("sin propina: pinta $0.00 y CHARGE = $55", tipOf(cero) === 0 && chargeTotal(cero) === 55);
  const cerrado = { fare: 98, tolls: 10, tip: 0, tipAmount: 12, fareAllIn: true };
  t("todo incluido (fareAllIn): el total es tarifa + propina ($110), sin sumar tolls/espera", chargeTotal(cerrado) === 110, chargeTotal(cerrado));
}

console.log(`\n${pass} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
