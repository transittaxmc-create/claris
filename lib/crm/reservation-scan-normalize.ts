/**
 * §298c — Normalización DETERMINISTA de una reserva de plataforma
 * (Miguel re-probó 2026-12-25 22:44 EST: «esto no funciona, no creo
 * que esté leyendo correctamente… parece un parche»).
 *
 * El lector IA transcribe la pantalla en sourceText; esta pieza NO
 * vuelve a adivinar: aplica reglas fijas sobre esa transcripción y
 * corrige los campos cuando la IA los dejó mal o vacíos, sea cual
 * sea el lector elegido (Gemini/ChatGPT/Claude/Meta):
 * - "Tomorrow/Today/Tonight" y día de semana → fecha real contra
 *   HOY America/New_York. Tomorrow NUNCA es hoy.
 * - "Be online by 1:00 PM" NUNCA es la hora de recogida: la recogida
 *   es la hora junto a la dirección de recogida / el "Tomorrow at…".
 * - La clase impresa nombra la plataforma: UberXL/UberX/… = Uber,
 *   Lyft XL/… = Lyft, con la clase como evidencia.
 * - Un solo monto grande impreso = total del viaje.
 * - "85 min (44.0 mi)" → duración/distancia.
 * - Recogida/destino con sus horas, en orden, si la transcripción
 *   los trae en secuencia y los campos vinieron vacíos.
 * General para cualquier screenshot de reserva de plataforma; nada
 * hard-codeado de un caso. Lo que la pantalla no trae queda vacío.
 */

export type ReservationScanFields = {
  platform?: string
  platformIdentified?: boolean
  platformEvidence?: string
  documentType?: string
  date?: string
  time?: string
  pickupTime?: string
  dropoffTime?: string
  pickup?: string
  dropoff?: string
  displayedTotal?: number
  netAmount?: number
  grossAmount?: number
  durationMinutes?: number
  distance?: number
  distanceUnit?: string
  sourceText?: string
  uncertainFields?: string[]
}

const TIME = "(\\d{1,2}:\\d{2}\\s*[AaPp][Mm])"

function addDays(dateKey: string, days: number): string {
  const d = new Date(`${dateKey}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

function weekdayDate(dateKey: string, weekday: string): string {
  const names = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
  const target = names.indexOf(weekday.toLowerCase())
  if (target < 0) return dateKey
  const today = new Date(`${dateKey}T12:00:00Z`).getUTCDay()
  let delta = (target - today + 7) % 7
  if (delta === 0) delta = 7 // un día de semana nombrado en una reserva futura es el próximo
  return addDays(dateKey, delta)
}

function normTime(t: string): string {
  return t.replace(/\s+/g, " ").trim().toUpperCase()
}

function normAddr(value: unknown): string {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
}

export function isReservationScreen(sourceText: string): boolean {
  const s = sourceText || ""
  return /upcoming reservation|reserve access|be online by/i.test(s) ||
    (/\b(tomorrow|today|tonight)\s+at\s+\d{1,2}:\d{2}/i.test(s) && /\$\s*\d/.test(s))
}

export function normalizeReservationScan<T extends ReservationScanFields>(
  fields: T,
  todayNY: string,
): T {
  const text = String(fields.sourceText || "").replace(/\s+/g, " ").trim()
  if (!text || !isReservationScreen(text)) return fields
  const out: T = { ...fields }
  // Keep the model output before deterministic corrections so every changed
  // value can be marked for human review, including the relative-time rule.
  const original = { pickup: fields.pickup, dropoff: fields.dropoff, pickupTime: fields.pickupTime, dropoffTime: fields.dropoffTime }

  // Fecha: la palabra relativa impresa manda sobre lo que la IA puso.
  const rel = text.match(/\b(tomorrow|today|tonight)\b/i)
  const weekday = text.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i)
  if (rel) {
    out.date = rel[1].toLowerCase() === "tomorrow" ? addDays(todayNY, 1) : todayNY
  } else if (weekday && !/^\d{4}-\d{2}-\d{2}$/.test(String(out.date || ""))) {
    out.date = weekdayDate(todayNY, weekday[1])
  }

  // Plataforma por la clase impresa.
  const uberClass = text.match(/\bUber\s?(XL|X|Comfort|Black|Premier|Green|Pet|Reserve|Share|Pool|Moto)\b/i)
  const lyftClass = text.match(/\bLyft\s?(XL|Standard|Lux|Black|Preferred|Shared|Wait\s?&\s?Save)\b/i)
  if (uberClass && (out.platform !== "uber" || !out.platformIdentified)) {
    out.platform = "uber"
    out.platformIdentified = true
    out.platformEvidence = `Printed service class "${uberClass[0].replace(/\s+/g, "")}"`
  } else if (lyftClass && (out.platform !== "lyft" || !out.platformIdentified)) {
    out.platform = "lyft"
    out.platformIdentified = true
    out.platformEvidence = `Printed service class "${lyftClass[0]}"`
  }

  // Horas: "Be online by" nunca es recogida.
  const online = text.match(new RegExp(`be online by\\s*${TIME}`, "i"))
  const onlineTime = online ? normTime(online[1]) : ""
  const relAt = text.match(new RegExp(`\\b(?:tomorrow|today|tonight)\\s+at\\s*${TIME}`, "i"))
  if (relAt) {
    const pickupAt = normTime(relAt[1])
    if (!out.pickupTime || normTime(String(out.pickupTime)) === onlineTime) {
      out.pickupTime = pickupAt
    }
    if (!out.time || normTime(String(out.time)) === onlineTime) out.time = pickupAt
  } else if (onlineTime && out.pickupTime && normTime(String(out.pickupTime)) === onlineTime) {
    out.pickupTime = undefined
  }

  // The screenshot transcription is also used to validate non-empty
  // fields that the model may have confused. Corrections are flagged for
  // human review instead of silently trusting the model's first value.
  const afterOnline = online
    ? text.slice(text.toLowerCase().indexOf(online[0].toLowerCase()) + online[0].length)
    : text
  const seq = afterOnline.match(
    new RegExp(`(?:reserve access\\s*)?([A-Za-z0-9][^$]{2,80}?)\\s+${TIME}\\s+([A-Za-z0-9][^$]{2,80}?)\\s+${TIME}`, "i"),
  )
  if (seq) {
    const cleanAddr = (value: string) =>
      value.replace(/^(this affects your\s+)?(reserve access\s*)?(what to know\s*)?/i, "").trim()
    const sourcePickup = cleanAddr(seq[1])
    const sourcePickupTime = normTime(seq[2])
    const sourceDropoff = cleanAddr(seq[3])
    const sourceDropoffTime = normTime(seq[4])
    const uncertain = new Set(out.uncertainFields || [])
    if (original.pickup && normAddr(original.pickup) !== normAddr(sourcePickup)) uncertain.add("pickup_corrected_from_source_transcription")
    if (original.dropoff && normAddr(original.dropoff) !== normAddr(sourceDropoff)) uncertain.add("dropoff_corrected_from_source_transcription")
    if (original.pickupTime && normTime(String(original.pickupTime)) !== sourcePickupTime) uncertain.add("pickup_time_corrected_from_source_transcription")
    if (original.dropoffTime && normTime(String(original.dropoffTime)) !== sourceDropoffTime) uncertain.add("dropoff_time_corrected_from_source_transcription")
    out.pickup = sourcePickup
    out.pickupTime = sourcePickupTime
    out.dropoff = sourceDropoff
    out.dropoffTime = sourceDropoffTime
    out.uncertainFields = [...uncertain]
  }

  // Total: un solo monto impreso es el total del viaje.
  const amounts = [...text.matchAll(/\$\s*([\d,]+\.\d{2})/g)].map((m) =>
    Number(m[1].replace(/,/g, "")),
  )
  if (amounts.length === 1 && amounts[0] > 0) {
    if (out.displayedTotal == null) out.displayedTotal = amounts[0]
    if (out.netAmount == null) out.netAmount = amounts[0]
    if (out.grossAmount == null) out.grossAmount = amounts[0]
  }

  // Duración/distancia impresas.
  const dur = text.match(/(\d+)\s*min\s*\(\s*([\d.]+)\s*(mi|km)\s*\)/i)
  if (dur) {
    if (out.durationMinutes == null) out.durationMinutes = Number(dur[1])
    if (out.distance == null) out.distance = Number(dur[2])
    if (!out.distanceUnit || out.distanceUnit === "unknown") {
      out.distanceUnit = dur[3].toLowerCase()
    }
  }

  if (!out.documentType || out.documentType === "unknown") out.documentType = "voucher"
  return out
}
