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
// Dixie 2026-12-11: el flujo toque→popup→confirmar vive en
// useStatusConfirm (compartido con TODAY/CAR MODE); mismas garantías.
ok(panel.includes("void confirmFlow.tap(reservation, request.kind)"), "la petición abre el popup con el texto exacto")
ok(panel.includes('aria-label={tx("Close — do not send")}'), "✕ cierra sin enviar")
ok(panel.includes("status.cancelPrepared(cur.reservation, cur.prepared.kind)"), "Cancel/✕ solo cierra, no encola")
ok(panel.includes("status.confirmStatus(cur.reservation, cur.prepared)"), "solo Confirm encola, una vez")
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

// §172 — etiquetas visibles, status honesto, actualización visible
const logos = read("components/copiloto/crm/logos.tsx")
ok(logos.includes("<span>Google Maps</span>") && logos.includes("<span>Waze</span>"), "botones con nombre visible, sin iconos solos")
ok(logos.includes("hideGoogle"), "sin duplicado Google cuando el principal ya es Google")
ok(td.includes('navApp === "tomtom" ? "TomTom GO" : "Google Maps"'), "Navigate dice qué app abre")
const screen2 = read("components/copiloto/crm-screen.tsx")
ok(screen2.includes("queueOutgoingConfirmed"), "outbox confirmado antes de marcar")
ok(panel.includes("queueOutgoingConfirmed"), "status espera confirmación del outbox")
ok(panel.includes("In outbox — not sent yet"), "chip honesto: en outbox no es enviado")
ok(panel.includes("Failed — tap to retry"), "fallo del outbox se puede reintentar")
ok(panel.includes("Sent from your phone"), "SENT solo cuando el despacho confirma")
const app2 = read("components/copiloto/copiloto-app.tsx")
ok(app2.includes("Tap to update"), "actualización visible con botón, no silencio")
ok(app2.includes('searchParams.set("v"'), "recarga con cache-bust")
console.log(`trip-detail-172: ${n}/${n}`)

// §172 E2E controlado (sin enviar a nadie): texto exacto + una vez + reintento tras fallo
import { statusMessageText, markSent, alreadySent, emptyStatusSwitch, resetTripStatus } from "../lib/crm/status-switch.ts"
let st = emptyStatusSwitch()
const txtArrived = statusMessageText({ kind: "arrived", lang: "en", name: "Mr. Shah", now: new Date(2026, 11, 21, 9, 5) })
ok(txtArrived === "Good morning, Mr. Shah. I have arrived at the pickup. Please come out when you are ready. Thank you.\n— Miguel", "texto exacto ARRIVED formal §288")
const txtOutside = statusMessageText({ kind: "outside", lang: "en", name: "Mrs. Shah", now: new Date(2026, 11, 21, 9, 5) })
ok(txtOutside === "Good morning, Mrs. Shah. I am outside. Please come out when you are ready. Thank you.\n— Miguel", "texto exacto I'M OUTSIDE formal §288")
st = markSent(st, "trip1", "arrived", new Date("2026-12-11T15:23:00Z"), "msg-1")
ok(alreadySent(st, "trip1", "arrived") && st.msgIds?.["trip1:arrived"] === "msg-1", "marcado solo con msgId del outbox")
st = markSent(st, "trip1", "arrived", new Date(), "msg-2")
ok(st.sent.filter((k) => k === "trip1:arrived").length === 1, "no se repite")
st = resetTripStatus(st, "trip1")
ok(!alreadySent(st, "trip1", "arrived") && !st.msgIds?.["trip1:arrived"], "reset limpia para mandar deliberadamente")
console.log(`status-e2e-controlado: ${n}/${n}`)

// §172 tracking + cámara
import { etaMinutes, trackActive } from "../lib/crm/live-tracking.ts"
{
  const t = { token: "abc", reservationId: "r1", pickupAddress: "62 Riviera Drive South", pickupTime: "10:30 AM", driverName: "Miguel", lat: 40.66, lng: -73.45, pickupLat: 40.67, pickupLng: -73.46, updatedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3600e3).toISOString(), active: true }
  assert(trackActive(t), "§172 tracking activo dentro de ventana")
  assert(!trackActive({ ...t, active: false }), "§172 tracking apagado al completar")
  assert(!trackActive({ ...t, expiresAt: new Date(Date.now() - 1000).toISOString() }), "§172 tracking expirado se apaga")
  const eta = etaMinutes(t); assert(eta != null && eta >= 1 && eta <= 15, "§172 ETA minutos calculado")
  const app = read("components/copiloto/copiloto-app.tsx")
  assert(app.includes('claris_dispatch_fab_on_v2") === "1"'), "§172 camarita apagada por defecto, solo botón")
  const sw = read("components/copiloto/crm/status-switch-ui.tsx")
  assert(sw.includes("/api/crm/tracking") && sw.includes("claris_track_"), "§172 ON MY WAY crea link tracking")
  const page = read("app/track/[token]/page.tsx")
  assert(page.includes("is on the way") && page.includes("turns off when the trip ends"), "§172 cliente ve mapita y aviso de apagado")
  const rec = read("components/copiloto/crm/trip-receipt.tsx")
  assert(rec.includes("Island City Transit") && rec.includes("Miguel Cabrera"), "§172 recibo seteado Island City + Miguel")
}
console.log("§172 tracking/cámara/recibo: OK")
