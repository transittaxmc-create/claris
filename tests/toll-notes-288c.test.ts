import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import {
  appendNote,
  detectCrossedTollsDetailed,
  formatTollNote,
  tollHitEntry,
  tollHitNamesRecent,
} from "../components/copiloto/toll-detect.ts"
import { TOLL_PLAZAS_2026 } from "../components/copiloto/toll-plazas-2026.ts"

/**
 * §288C — Miguel 2026-12-21 10:35 EST: tolls no detectados ni
 * anotados en Notes con la app abierta (viaje Shah hoy: en la nube
 * tolls=0, toll_hits=[], Notes sin tolls — evidencia solo lectura).
 * Fixture: fixes de autopista que saltan la plaza sin caer en el
 * círculo de 400 m; el segmento prev→actual sí la cruza.
 */
const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8")
const MORNING = new Date(2026, 11, 21, 6, 40) // lunes, peak PANYNJ/MTA

test("§288C segmento prev→actual detecta la plaza que el punto solo perdía", () => {
  const qmt = TOLL_PLAZAS_2026.find((p) => p.name === "Queens Midtown Tunnel")!
  assert.ok(qmt)
  // Fixes ~900 m antes/después del punto de la plaza, cruzándola.
  const prev = { lat: qmt.lat, lng: qmt.lng - 0.011, heading: 90 }
  const curr = { lat: qmt.lat, lng: qmt.lng + 0.011, heading: 90 }
  const pointOnly = detectCrossedTollsDetailed(null, curr, new Set(), MORNING)
  assert.equal(pointOnly.some((c) => c.plaza.name === qmt.name), false, "reproduce el fallo: prev=null perdía la plaza")
  const crossed = detectCrossedTollsDetailed(prev, curr, new Set(), MORNING)
  const hit = crossed.find((c) => c.plaza.name === qmt.name)
  assert.ok(hit, "el segmento cruza y detecta")
  assert.equal(hit!.free, false)
  const note = formatTollNote(hit!.plaza, MORNING)
  assert.match(note.text, /Queens Midtown Tunnel - \$7\.46/)
  const notes = appendNote("Round trip. Fare $90 each way.", note.text)
  assert.match(notes, /Round trip\. Fare \$90 each way\. \| \[Dec 21 · 06:40\] Queens Midtown Tunnel - \$7\.46/)
})

test("§288C misma plaza: una vez por pasada, otra vez en el regreso tras cooldown", () => {
  const now = MORNING.getTime()
  const hits = [tollHitEntry("Queens Midtown Tunnel", now)]
  assert.ok(tollHitNamesRecent(hits, now + 5 * 60_000).has("Queens Midtown Tunnel"), "tráfico junto a la plaza no duplica")
  assert.equal(tollHitNamesRecent(hits, now + 21 * 60_000).has("Queens Midtown Tunnel"), false, "regreso tras 20 min cuenta otra vez")
  assert.ok(tollHitNamesRecent(["Queens Midtown Tunnel"], now).has("Queens Midtown Tunnel"), "entrada vieja sin hora bloquea este tramo")
})

test("§288C CRM usa segmento, viaje vivo, dirty/flush; TODAY no muere por pickup viejo", () => {
  const screen = read("components/copiloto/crm-screen.tsx")
  assert.match(screen, /detectCrossedTollsDetailed\(prev, curr/)
  assert.doesNotMatch(screen, /detectCrossedTolls\(null/)
  assert.match(screen, /claris_last_crm_toll_fix_v1/)
  assert.match(screen, /tollHitNamesRecent\(trip\.tollHits/)
  assert.match(screen, /updateReservation\(trip\.id, \{ notes, tolls:/)
  assert.match(screen, /copiloto:flush-reservations/)
  const app = read("components/copiloto/copiloto-app.tsx")
  assert.match(app, /12 \* 3600_000/, "pickup viejo no apaga el diario TODAY")
  const hiw = read("components/copiloto/how-it-works-screen.tsx")
  assert.match(hiw, /§288C TOLLS/)
})
