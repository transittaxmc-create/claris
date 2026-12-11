import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { mergeCloudList } from "../lib/crm/merge.ts"

let n = 0
const ok = (cond: unknown, msg: string) => { assert.ok(cond, msg); n++ }
const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8")
const td = read("components/copiloto/crm/trip-detail.tsx")
const helpers = read("components/copiloto/crm/helpers.ts")
const panel = read("components/copiloto/crm/status-switch-ui.tsx")
const map = read("components/copiloto/crm/trip-map.tsx")
const styles = read("components/copiloto/crm/crm-styles.ts")
const route = read("app/api/crm/tomtom/route/route.ts")

// 1) TomTom: formato verificado (Cachly + foro TomTom GO 3.9.x)
ok(
  helpers.includes('tomtomgo://x-callback-url/navigate?destination=" + p.lat'),
  "deep link TomTom GO con destino lat,lng",
)
// Lanzamiento síncrono: pre-geocodifica al abrir, el toque no espera red
ok(td.includes("geocodeOnly: true"), "prefetch geocodeOnly al abrir")
ok(td.includes("navPointsRef.current[target]"), "punto cacheado por dirección")
ok(/const point = navPointsRef\.current\[target\][\s\S]{0,200}launchTomTomGo\(point, fallback, google\)/.test(td), "toque lanza síncrono sin await previo")
// Android intent con fallback propio (Samsung sin página de error)
ok(helpers.includes("intent://x-callback-url/navigate?destination="), "intent Android")
ok(helpers.includes("package=com.tomtom.gplay.navapp"), "paquete TomTom GO Android")
ok(helpers.includes("S.browser_fallback_url="), "fallback web en el intent")
// App ausente: marca y no repite la página inválida; reseleccionar limpia
ok(helpers.includes("TOMTOM_GO_MISSING_KEY"), "marca de app ausente")
ok(td.includes("tomtomGoMissing()"), "si ya falló, directo a Google")
ok(td.includes("clearTomtomGoMissing()"), "reseleccionar TomTom limpia la marca")
// Geocodificación sin llave del mapa (respaldo Nominatim server-side)
ok(route.includes("geocodeOnly"), "endpoint geocodeOnly")
ok(route.includes("nominatim.openstreetmap.org"), "respaldo Nominatim sin llave")

// 2) Popup ON THE WAY: el botón de etapa lo abre; cerrar no envía
ok(td.includes('setStatusRequest({ kind: st === "" ? "onmyway" : "arrived"'), "I'm On My Way / Arrived piden el popup")
ok(panel.includes("request?: { kind: StatusKind; nonce: number }"), "panel acepta la petición")
ok(panel.includes("void tap(request.kind)"), "la petición abre el popup con el texto exacto")
ok(panel.includes('aria-label={tx("Close — do not send")}'), "✕ cierra sin enviar")
ok(panel.includes("onClick={() => setPrepared(null)}"), "Cancel/✕ solo cierra, no encola")
ok(panel.includes("status.confirmStatus(reservation, prepared)"), "solo Confirm encola, una vez")
ok(panel.includes("AbortController"), "ETA con timeout: el popup no espera la red")

// 3) Bloque superior compacto + mapa apagado en una línea
ok(!map.includes('tx("TomTom map is off. The key is missing.")'), "fuera el bloque gigante key missing")
ok(map.includes("Live map off — TomTom key missing in Settings. Navigate opens your chosen GPS."), "una línea pequeña")
ok(map.includes("probe(true)"), "sonda con reintento: red caída no acusa la llave")
ok((map.match(/Navigation app/g) || []).length === 1, "selector en la misma fila del mapa, sin fila propia")
ok(styles.includes("§171 — bloque superior compacto"), "estilos compactos §171")
ok(styles.includes(".td-mapview{height:clamp(88px,24vw,104px)}"), "mapa a la mitad")

// 4) SYNC etapa entre teléfonos (Miguel 10:13 EST)
const base = { id: "shah", stage: "", updatedAt: "2026-12-11T15:05:00Z" }
const samsung = { id: "shah", stage: "enroute", updatedAt: "2026-12-11T15:13:00Z" }
// iPhone con copia vieja dirty: la nube más nueva (Samsung) manda
let r = mergeCloudList({ cloud: [samsung], local: [base], syncedBefore: new Set(["shah"]), hydrated: true, pullOk: true, dirtyIds: new Set(["shah"]) })
ok(r.merged[0].stage === "enroute", "iPhone ve On My Way del Samsung aunque su copia esté dirty")
// edición local más nueva sin confirmar: se protege
r = mergeCloudList({ cloud: [base], local: [samsung], syncedBefore: new Set(["shah"]), hydrated: true, pullOk: true, dirtyIds: new Set(["shah"]) })
ok(r.merged[0].stage === "enroute", "edición local más nueva no se revierte")
// reset en un teléfono (stage "" más nuevo) llega al otro
const reset = { id: "shah", stage: "", updatedAt: "2026-12-11T15:20:00Z" }
r = mergeCloudList({ cloud: [reset], local: [samsung], syncedBefore: new Set(["shah"]), hydrated: true, pullOk: true, dirtyIds: new Set(["shah"]) })
ok(r.merged[0].stage === "", "reset del otro teléfono manda")
const screen = read("components/copiloto/crm-screen.tsx")
ok(screen.includes("copiloto:flush-reservations"), "etapa sube de inmediato")
ok(screen.includes("keepalive: true"), "subida sobrevive al cierre")
ok(td.includes("ctx.refreshCloud()"), "Trip Detail trae la nube al abrir")
ok(td.includes("Sign in with the same account as your other phone"), "aviso de sesión dentro del viaje")

console.log(`trip-detail-171: ${n}/${n}`)
