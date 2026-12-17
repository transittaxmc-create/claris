import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import { formatHeaderPlace, headerFixIsTrustworthy } from "../components/copiloto/geo.ts"

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8")

test("§281 Miguel en Virginia: I-85 South con town y estado abreviado, nunca I-185", () => {
  const place = formatHeaderPlace(
    {
      class: "highway",
      type: "motorway",
      name: "Interstate 85",
      namedetails: { name: "Interstate 85", ref: "I 85" },
      address: {
        road: "Interstate 85",
        town: "South Hill",
        county: "Mecklenburg County",
        state: "Virginia",
        "ISO3166-2-lvl4": "US-VA",
        country_code: "us",
      },
    },
    225, // suroeste, el rumbo real de I-85 South
    30,
  )
  assert.equal(place.label, "I-85 South · South Hill, VA")
  assert.equal(place.town, "South Hill")
  assert.equal(place.stateCode, "VA")
})

test("§281 estados de la ruta abreviados: NC, SC y GA", () => {
  for (const [town, state, iso, expected] of [
    ["Mebane", "North Carolina", "US-NC", "I-85 South · Mebane, NC"],
    ["Fair Play", "South Carolina", "US-SC", "I-85 South · Fair Play, SC"],
    ["Hogansville", "Georgia", "US-GA", "I-85 South · Hogansville, GA"],
  ] as const) {
    const place = formatHeaderPlace(
      {
        namedetails: { ref: "I 85" },
        address: { road: "Interstate 85", town, state, "ISO3166-2-lvl4": iso },
      },
      225,
      30,
    )
    assert.equal(place.label, expected)
  }
})

test("§281 sin town confirmado no inventa pueblo; sin movimiento no inventa dirección", () => {
  const rural = formatHeaderPlace(
    {
      namedetails: { ref: "I 85" },
      address: {
        road: "Interstate 85",
        county: "Brunswick County",
        state: "Virginia",
        "ISO3166-2-lvl4": "US-VA",
      },
    },
    225,
    30,
  )
  assert.equal(rural.label, "I-85 South · VA")
  assert.equal(rural.town, "")

  const stopped = formatHeaderPlace(
    {
      namedetails: { ref: "I 85" },
      address: { road: "Interstate 85", town: "Alberta", state: "Virginia", "ISO3166-2-lvl4": "US-VA" },
    },
    225,
    0,
  )
  assert.equal(stopped.label, "I-85 · Alberta, VA")
})

test("§281 concurrencia prefiere Interstate y calle normal conserva town, ST", () => {
  const concurrent = formatHeaderPlace(
    {
      namedetails: { ref: "US 58;I 85" },
      address: { road: "Interstate 85", town: "South Hill", state: "Virginia", "ISO3166-2-lvl4": "US-VA" },
    },
    225,
    30,
  )
  assert.equal(concurrent.label, "I-85 South · South Hill, VA")

  const street = formatHeaderPlace(
    {
      address: {
        house_number: "116",
        road: "West Granada Avenue",
        town: "Lindenhurst",
        state: "New York",
        "ISO3166-2-lvl4": "US-NY",
      },
    },
    90,
    10,
  )
  assert.equal(street.label, "116 West Granada Avenue · Lindenhurst, NY")
})

test("§281 TODAY se actualiza solo, limpia fijadas viejas y letra un poco más grande", () => {
  const entry = read("../components/copiloto/entry-screen.tsx")
  assert.ok(entry.includes("refreshHeaderPlace({ fresh: true })"))
  assert.ok(entry.includes("window.setInterval(poll, 20_000)"))
  assert.ok(entry.includes("90_000"), "una fijada vieja no sigue nombrando carretera/pueblo")
  assert.ok(entry.includes("{place.label}"))
  assert.ok(entry.includes("text-[15px] font-bold"), "línea highway/town visible de lejos manejando")

  const geo = read("../components/copiloto/geo.ts")
  assert.ok(geo.includes("heading = null, speed = null"), "dirección desde GPS real")
  assert.ok(geo.includes("HEADER_PLACE_TTL_MS = 30 * 1000"))
  assert.ok(geo.includes("!p.label"), "caché viejo ambiguo no se pinta")

  const css = read("../app/globals.css")
  assert.ok(css.includes(".today-fit { zoom: 1.03; }"))
  assert.ok(css.includes(".today-fit { zoom: 0.94; }"))
})

test("§283 accurate: fix viejo/impreciso no nombra pueblo; concurrencia sin dirección inventada", () => {
  const now = 1_800_000_000_000
  assert.equal(headerFixIsTrustworthy(now - 2_000, 12, now), true)
  assert.equal(headerFixIsTrustworthy(now - 11_000, 12, now), false)
  assert.equal(headerFixIsTrustworthy(now - 1_000, 150, now), false)
  assert.equal(headerFixIsTrustworthy(now - 1_000, null, now), false)

  const greensboro = formatHeaderPlace(
    { namedetails: { ref: "I 85;I 40" }, address: { town: "Greensboro", state: "North Carolina", "ISO3166-2-lvl4": "US-NC" } },
    90, 30,
  )
  assert.equal(greensboro.label, "I-85/I-40 · Greensboro, NC")

  const columbus = formatHeaderPlace(
    { namedetails: { ref: "I 185" }, address: { town: "Columbus", state: "Georgia", "ISO3166-2-lvl4": "US-GA" } },
    180, 30,
  )
  assert.equal(columbus.label, "I-185 South · Columbus, GA")

  const geo = read("../components/copiloto/geo.ts")
  assert.ok(geo.includes("GPS stale · location unavailable"))
  assert.ok(geo.includes("savedAt: new Date(pos.timestamp).toISOString()"))
})

test("§285 ciudad en todos los estados y rural sin ciudad; I-185 nunca en NC", () => {
  for (const [town, state, iso, expected] of [
    ["South Hill", "Virginia", "US-VA", "I-85 South · South Hill, VA"],
    ["Middleburg", "North Carolina", "US-NC", "I-85 South · Middleburg, NC"],
    ["Greenville", "South Carolina", "US-SC", "I-85 South · Greenville, SC"],
    ["Columbus", "Georgia", "US-GA", "I-185 South · Columbus, GA"],
  ] as const) {
    const ref = iso === "US-GA" ? "I 185" : "I 85"
    const p = formatHeaderPlace({ namedetails: { ref }, address: { road: `Interstate ${ref.slice(2)}`, town, state, "ISO3166-2-lvl4": iso } }, 225, 30)
    assert.equal(p.label, expected)
  }
  // Defecto vivo 22:28 EST: ref I-185 con estado NC => I-85 + ciudad + NC
  const wrong = formatHeaderPlace(
    { namedetails: { ref: "I 185" }, address: { road: "Interstate 85", town: "Middleburg", state: "North Carolina", "ISO3166-2-lvl4": "US-NC" } },
    225, 30,
  )
  assert.equal(wrong.label, "I-85 South · Middleburg, NC")
  const wrong2 = formatHeaderPlace(
    { namedetails: { ref: "I 185" }, address: { town: "Henderson", state: "North Carolina", "ISO3166-2-lvl4": "US-NC" } },
    225, 30,
  )
  assert.equal(wrong2.label, "I-85 South · Henderson, NC")
  // Rural sin localidad confirmada: solo estado, nada inventado
  const rural = formatHeaderPlace(
    { namedetails: { ref: "I 85" }, address: { road: "Interstate 85", county: "Vance County", state: "North Carolina", "ISO3166-2-lvl4": "US-NC" } },
    225, 30,
  )
  assert.equal(rural.label, "I-85 South · NC")
  const geo = read("../components/copiloto/geo.ts")
  assert.ok(geo.includes("localityFallback"), "ciudad confirmada cuando Nominatim solo da condado")
  assert.ok(geo.includes("claris_header_place_v285"), "caché vieja I-185 no se pinta")
  assert.ok(geo.includes("code !== expectedStateCode"), "localidad solo si el estado coincide")
})
