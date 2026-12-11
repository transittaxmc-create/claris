/**
 * §174 recordatorios de viaje a Miguel (2026-12-11 12:01 EST):
 * «un día antes, una hora antes o dos horas antes y media hora
 * antes» — corrección: SOLO 1 día antes, 2 horas antes y 30
 * minutos antes. Nada continuo cada media/hora. Cada ventana
 * avisa UNA vez por tramo (ida y retorno round trip por separado).
 * Retorno sin hora: pin pendiente visible, sin push (sin spam).
 * Nunca al cliente: es para Miguel.
 */
export type ReminderKind = "day-before" | "two-hours" | "thirty-min"
export type ReminderReservation = {
  id: string
  status?: string | null
  serviceDate?: string | null
  pickupTime?: string | null
  leg?: string | null
  returnTime?: string | null
  roundTrip?: boolean | null
  notes?: string | null
}
export type DueReminder = { id: string; kind: ReminderKind; leg: string; key: string }

const parseTime = (t?: string | null): { h: number; m: number } | null => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t || "")
  if (!m) return null
  const h = Number(m[1]), min = Number(m[2])
  return h <= 23 && min <= 59 ? { h, m: min } : null
}
const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

export function dueTripReminders(reservations: ReminderReservation[], now: Date): DueReminder[] {
  const out: DueReminder[] = []
  const today = dayKey(now)
  const tomorrow = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))
  for (const r of reservations) {
    if (r.status !== "Requested" && r.status !== "Confirmed") continue
    const leg = r.leg === "return" ? "return" : "outbound"
    // Retorno sin hora fijada: pin visible, ningún push.
    const time = leg === "return" ? r.returnTime || "" : r.pickupTime || ""
    if (leg === "return" && !time) continue
    if (r.serviceDate === tomorrow) {
      out.push({ id: r.id, kind: "day-before", leg, key: `${r.id}|${leg}|day-before|${r.serviceDate}|${time}` })
    }
    if (r.serviceDate === today && time) {
      const t = parseTime(time)
      if (!t) continue
      const pickup = new Date(now.getFullYear(), now.getMonth(), now.getDate(), t.h, t.m)
      const diffMin = (pickup.getTime() - now.getTime()) / 60000
      if (diffMin > 30 && diffMin <= 120) out.push({ id: r.id, kind: "two-hours", leg, key: `${r.id}|${leg}|two-hours|${r.serviceDate}|${time}` })
      if (diffMin > 0 && diffMin <= 30) out.push({ id: r.id, kind: "thirty-min", leg, key: `${r.id}|${leg}|thirty-min|${r.serviceDate}|${time}` })
    }
  }
  return out
}

export const reminderTitle = (kind: ReminderKind, leg: string): string =>
  leg === "return"
    ? kind === "day-before" ? "Return trip tomorrow" : kind === "two-hours" ? "Return pickup in 2 hours" : "Return pickup in 30 minutes"
    : kind === "day-before" ? "Pickup tomorrow" : kind === "two-hours" ? "Pickup in 2 hours" : "Pickup in 30 minutes"
