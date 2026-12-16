/**
 * §280 diseño «todo el país» honesto (Miguel, 2026-12-16).
 *
 * Vía elegida sin gastar ni crear cuentas:
 * 1) Ubicación de plazas/gantries: OpenStreetMap (barrier=toll_booth /
 *    highway=toll_gantry), extracto USA offline agrupado por plaza
 *    (clusterOsmTollNodes junta las casetas de carriles en UNA plaza).
 * 2) Tarifa: tabla propia por operador/autoridad con fuente oficial
 *    (toll-plazas-2026.ts). Sin tarifa verificada del operador, la
 *    pasada se marca y el monto queda null — nunca inventado.
 * 3) TollGuru (API comercial) queda como opción pagada SOLO con OK de
 *    Miguel: Starter $80/mes hasta 5,000 transacciones (verificado
 *    2026-12-16); requiere cuenta/llave y conexión. No se creó nada.
 *
 * Cobertura de tarifas hoy en este previo: NY, NJ, CT (sin peajes,
 * CTDOT), corredor DE/MD a Georgia. El resto de estados entra por
 * operador con su fuente oficial; no se declara «todo el país hecho»
 * hasta probarlo en el teléfono de Miguel.
 */
export interface OsmTollNode { lat: number; lng: number; name?: string; operator?: string; ref?: string }
export interface TollCandidate { lat: number; lng: number; name: string; operator: string; booths: number }

function distM(a: OsmTollNode, b: OsmTollNode): number {
  const kx = 111320 * Math.cos((a.lat * Math.PI) / 180), ky = 110540
  return Math.hypot((a.lng - b.lng) * kx, (a.lat - b.lat) * ky)
}

/** Agrupa casetas/gantries OSM cercanos (carriles de una misma plaza)
 *  en un solo candidato: una pasada = una marca, sin duplicar carriles. */
export function clusterOsmTollNodes(nodes: OsmTollNode[], radiusM = 250): TollCandidate[] {
  const used = new Array(nodes.length).fill(false)
  const out: TollCandidate[] = []
  for (let i = 0; i < nodes.length; i++) {
    if (used[i]) continue
    const group = [nodes[i]]; used[i] = true
    for (let j = i + 1; j < nodes.length; j++) {
      if (!used[j] && group.some((g) => distM(g, nodes[j]) <= radiusM)) { group.push(nodes[j]); used[j] = true }
    }
    out.push({
      lat: group.reduce((s, g) => s + g.lat, 0) / group.length,
      lng: group.reduce((s, g) => s + g.lng, 0) / group.length,
      name: group.find((g) => g.name)?.name || "Toll plaza (check statement)",
      operator: group.find((g) => g.operator)?.operator || "unknown",
      booths: group.length,
    })
  }
  return out
}

export const TOLL_COVERAGE_2026 = {
  verifiedRates: ["NY", "NJ", "DE (I-95 Newark)", "MD (JFK/Fort McHenry/Harbor)"],
  noTolls: ["CT — no tolls in Connecticut (CTDOT, portal.ct.gov); app must never invent a CT toll"],
  pendingOperators: "Resto de USA: entra por autoridad/estado con tarifa oficial en toll-plazas-2026.ts + plazas OSM offline; dueño DeepSeek, por corredor que Miguel maneje primero.",
  paidOption: "TollGuru API Starter $80/month up to 5,000 transactions — only with Miguel OK; nothing created or paid.",
} as const
