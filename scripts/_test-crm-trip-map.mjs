// Harness del MAPA EN VIVO del Trip Detail (TomTom — orden de
// Miguel, 2026-12-01 ~21:18/21:23 EST; manual §66/§67) sobre el
// módulo REAL lib/crm/trip-map.ts: matemática de teselas Web
// Mercator, encaje de la vista, plan de waypoints por etapa,
// parseo de la respuesta de TomTom Routing (traffic=true) y
// formato del ETA — más aserciones de fuente: la llave vive solo
// en el servidor (el cliente no contiene ni la URL de TomTom ni
// la llave), las rutas propias piden traffic=true, el bloque va
// entre la tarjeta principal y la tarjeta Pickup, Settings tiene
// el campo de la llave + los QR + Document Information, y el
// manual §66/§67 existe en los dos idiomas.
// Uso: node scripts/_test-crm-trip-map.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = mkdtempSync(join(tmpdir(), "crm-trip-map-"));
execFileSync(process.execPath, [
  join(root, "node_modules/typescript/bin/tsc"),
  join(root, "lib/crm/trip-map.ts"),
  "--outDir", out,
  "--module", "esnext",
  "--target", "es2022",
  "--lib", "es2022,dom",
  "--moduleResolution", "bundler",
  "--skipLibCheck",
], { stdio: "inherit" });
renameSync(join(out, "trip-map.js"), join(out, "trip-map.mjs"));
const TM = await import(join(out, "trip-map.mjs"));

let pass = 0, fail = 0;
const t = (name, cond, extra) => {
  if (cond) { pass++; console.log("  ok  " + name); }
  else { fail++; console.log("FAIL  " + name + (extra !== undefined ? "  → " + JSON.stringify(extra) : "")); }
};

const ME = { lat: 40.6683, lng: -73.3841 };       // Copiague/Lindenhurst
const JFK = { lat: 40.6413, lng: -73.7781 };
const GCT = { lat: 40.7527, lng: -73.9773 };
const slot = (point, address = "") => ({ point, address });

console.log("\n== MERCATOR / TESELAS ==");
t("worldX(0) = mitad del mundo (z0)", Math.abs(TM.worldX(0, 0) - 128) < 1e-9);
t("worldY(0) = mitad del mundo (z0)", Math.abs(TM.worldY(0, 0) - 128) < 1e-9);
t("tilePath pasa por el proxy propio (sin llave, sin TomTom)", TM.tilePath(12, 1242, 1548) === "/api/crm/tomtom/tile/12/1242/1548");

console.log("\n== ENCAJE DE LA VISTA ==");
const view = TM.fitMapView([ME, JFK, GCT], 360, 200);
t("el zoom encaja en 3..16", view.zoom >= 3 && view.zoom <= 16, view.zoom);
const px = [ME, JFK, GCT].map((p) => TM.projectPoint(p.lat, p.lng, view));
t("todos los puntos caen dentro del contenedor", px.every((p) => p.x >= -1 && p.x <= 361 && p.y >= -1 && p.y <= 201), px);
t("las teselas cubren el contenedor", view.tiles.length > 0 && view.tiles.every((tl) => tl.z === view.zoom) && Math.min(...view.tiles.map((tl) => tl.left)) <= 0 && Math.min(...view.tiles.map((tl) => tl.top)) <= 0);
const single = TM.fitMapView([ME], 360, 200);
t("un solo punto → zoom 15 centrado", single.zoom === 15 && Math.abs(TM.projectPoint(ME.lat, ME.lng, single).x - 180) < 1.5);

console.log("\n== PLAN DE WAYPOINTS POR ETAPA ==");
let plan = TM.planWaypoints("", ME, slot(JFK), slot(GCT));
t("sin etapa: yo→recogida→destino, ETA = tramo a la recogida", plan && plan.slots.length === 3 && plan.etaLeg === 0 && plan.target === "pickup");
plan = TM.planWaypoints("onboard", ME, slot(JFK), slot(GCT));
t("a bordo: yo→destino, ETA al destino", plan && plan.slots.length === 2 && plan.target === "destination");
plan = TM.planWaypoints("enroute", null, slot(JFK), slot(GCT));
t("sin GPS: recogida→destino", plan && plan.slots.length === 2 && plan.target === "destination");
plan = TM.planWaypoints("", ME, slot(null, "JFK Airport"), slot(GCT));
t("recogida sin coordenadas pero con dirección → entra por dirección", plan && plan.slots.length === 3 && plan.slots[1].point === null && plan.slots[1].address === "JFK Airport");
plan = TM.planWaypoints("", null, slot(null), slot(null));
t("sin nada que rutear → null", plan === null);
plan = TM.planWaypoints("arrived", null, slot(JFK), slot(GCT));
t("llegado: recogida→destino", plan && plan.slots.length === 2 && plan.target === "destination");

console.log("\n== PARSEO DE TOMTOM ROUTING (traffic=true) ==");
const fixture = {
  routes: [{
    legs: [
      { summary: { lengthInMeters: 20000, travelTimeInSeconds: 1800, noTrafficTravelTimeInSeconds: 1500, trafficDelayInSeconds: 300 },
        points: [{ latitude: 40.6683, longitude: -73.3841 }, { latitude: 40.65, longitude: -73.6 }, { latitude: 40.6413, longitude: -73.7781 }] },
      { summary: { lengthInMeters: 41393, travelTimeInSeconds: 2400, trafficDelayInSeconds: 600 },
        points: [{ latitude: 40.6413, longitude: -73.7781 }, { latitude: 40.7527, longitude: -73.9773 }] },
    ],
  }],
};
const parsed = TM.parseTomTomRoute(fixture);
t("parsea 2 tramos", parsed && parsed.legs.length === 2);
t("tramo 1: con tráfico 1800 s / sin tráfico 1500 s (campo directo)", parsed && parsed.legs[0].durationTrafficS === 1800 && parsed.legs[0].durationNoTrafficS === 1500);
t("tramo 2: sin tráfico derivado = 2400 − 600 de demora", parsed && parsed.legs[1].durationNoTrafficS === 1800);
t("totales: 4200 s con tráfico · 61393 m", parsed && parsed.durationTrafficS === 4200 && parsed.distanceM === 61393);
t("geometría unida de los dos tramos (5 puntos)", parsed && parsed.geometry.length === 5 && parsed.geometry[4].lat === GCT.lat);
t("respuesta vacía → null", TM.parseTomTomRoute({}) === null && TM.parseTomTomRoute(null) === null);

console.log("\n== FORMATO DEL ETA ==");
const eta = TM.formatEta(3619.6, 61393.7);
t("3619.6 s → 60 min", eta.mins === 60, eta);
t("61393.7 m → 38.1 mi", eta.miles === "38.1", eta);
t("0 s → mínimo 1 min", TM.formatEta(0, 0).mins === 1);

console.log("\n== FUENTE: LA LLAVE SOLO EN EL SERVIDOR ==");
const read = (p) => readFileSync(join(root, p), "utf8");
const clientComp = read("components/copiloto/crm/trip-map.tsx");
const libSrc = read("lib/crm/trip-map.ts");
t("el componente cliente NO contiene api.tomtom.com", !clientComp.includes("api.tomtom.com"));
t("la librería pura NO contiene api.tomtom.com ni la llave", !libSrc.includes("api.tomtom.com") && !libSrc.includes("TOMTOM_API_KEY"));
t("el componente pide las teselas al proxy propio", clientComp.includes("tilePath") && libSrc.includes("/api/crm/tomtom/tile/"));
const routeSrc = read("app/api/crm/tomtom/route/route.ts");
t("la ruta server-side pide traffic=true y computeTravelTimeFor=all", routeSrc.includes("traffic=true") && routeSrc.includes("computeTravelTimeFor=all"));
t("la ruta server-side resuelve la llave con getTomTomKey", routeSrc.includes("getTomTomKey"));
const tileSrc = read("app/api/crm/tomtom/tile/[z]/[x]/[y]/route.ts");
t("el proxy de teselas usa el estilo night de TomTom con la llave server-side", tileSrc.includes("basic/night") && tileSrc.includes("getTomTomKey"));
const keySrc = read("lib/crm/tomtom-key.ts");
t("getTomTomKey: entorno primero, Settings (crm_settings) después, server-only", keySrc.includes('import "server-only"') && keySrc.includes("TOMTOM_API_KEY") && keySrc.includes("crm_settings") && keySrc.includes("tomtomApiKey"));
const settingsSrc = read("app/api/crm/settings/tomtom/route.ts");
t("Settings→TomTom valida contra TomTom antes de guardar (401/403 = rechazo)", settingsSrc.includes("key_rejected_by_tomtom") && settingsSrc.includes("api.tomtom.com/search/2/geocode"));
t("Settings→TomTom GET devuelve solo { configured } (sin la llave)", /export async function GET[\s\S]*?configured/.test(settingsSrc) && !settingsSrc.includes("NextResponse.json({ configured: true, key"));
const stateSrc = read("app/api/crm/state/route.ts");
t("la ruta de estado QUITA tomtomApiKey de la bajada y lo PRESERVA al guardar", stateSrc.includes('delete vehicle.tomtomApiKey') && stateSrc.includes("curVehicle.tomtomApiKey"));

console.log("\n== FUENTE: COLOCACIÓN Y SETTINGS ==");
const detail = read("components/copiloto/crm/trip-detail.tsx");
const iMap = detail.indexOf("<TripMapBlock");
const iPickup = detail.indexOf('addrCard("pickup"');
t("TripMapBlock va ANTES de la tarjeta Pickup (posición de la foto)", iMap > 0 && iPickup > iMap);
const ajustes = read("components/copiloto/crm/ajustes.tsx");
t("Settings tiene la sección de la llave de TomTom", ajustes.includes("TomTomKeySection") && ajustes.includes("/api/crm/settings/tomtom"));
t("Settings tiene PayPal + los 4 QR de cobro", ajustes.includes('"paypal"') && ajustes.includes("zelleQr") && ajustes.includes("venmoQr") && ajustes.includes("cashappQr") && ajustes.includes("paypalQr"));
t("Settings tiene Document Information con presets", ajustes.includes("DOCUMENT INFORMATION") && ajustes.includes("DOC_PRESETS") && ajustes.includes("documents"));
const manual = read("components/copiloto/how-it-works-screen.tsx");
t("manual §66 en ES y EN + §67 en ES y EN, con índice", manual.includes("66. MAPA EN VIVO") && manual.includes("66. LIVE MAP") && manual.includes("67. SETTINGS — LLAVE") && manual.includes("67. SETTINGS — TOMTOM KEY") && manual.includes("§66 LIVE MAP") && manual.includes("§67 SETTINGS"));

console.log(`\n== RESULTADO: ${pass} ok · ${fail} FAIL ==`);
process.exit(fail ? 1 : 0);
