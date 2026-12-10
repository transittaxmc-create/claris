/**
 * §145 — WhatsApp job-group detection, filter v1 (Miguel dictated
 * 2026-12-09). The iPhone Shortcuts automation forwards each WhatsApp
 * group notification (group, sender, text, and Miguel's live GPS when
 * the Shortcut includes it) to /api/crm/incoming/whatsapp-jobs; this
 * pure module decides:
 *  - the same job repeated across his ~20 groups counts as ONE
 *    (fingerprint: normalized text without price/phone/group);
 *  - «any vehicle» / «any car» QUALIFIES (his Toyota Grand
 *    Highlander); sedan, luxury, Black SUV (Escalade/Suburban) or
 *    suit required does NOT;
 *  - live GPS against the pickup time: only passes if he can arrive
 *    on time (when both his position and the pickup position/time
 *    are known; otherwise it is flagged, never silently dropped);
 *  - Long Island early-morning also enters, with time;
 *  - price NEVER filters.
 * What qualifies is shown in Copiloto (Work groups) for Miguel to
 * decide — nothing is ever accepted automatically.
 */

export interface JobPostInput {
  group: string
  sender: string
  text: string
  /** Miguel's live position, if the Shortcut sends it. */
  lat?: number
  lng?: number
  /** Pickup position, if known (rare in a notification). */
  pickupLat?: number
  pickupLng?: number
  /** When the notification arrived (epoch ms). */
  nowMs: number
}

export interface JobVerdict {
  qualifies: boolean
  /** Why — shown to Miguel, in his words' terms. */
  reasons: string[]
  fingerprint: string
  pickupAtMs: number | null
  longIslandEarly: boolean
  etaMinutes: number | null
  summary: string
}

const DISQUALIFIERS: { re: RegExp; label: string }[] = [
  { re: /\bsedan\b/i, label: "asks for a sedan" },
  { re: /\bluxury\b|\blujo\b/i, label: "asks for luxury" },
  { re: /\bblack\s*suv\b|\bescalade\b|\bsuburban\b|\btahoe\b/i, label: "asks for a Black SUV (Escalade/Suburban)" },
  { re: /\bsuit\b|\btuxedo\b|\btraje\b|\bblack\s*tie\b/i, label: "asks for a suit" },
  { re: /\bsprinter\b|\bparty\s*bus\b|\bcoach\b/i, label: "asks for a Sprinter/bus" },
]

const QUALIFIERS: { re: RegExp; label: string }[] = [
  { re: /\bany\s*(vehicle|car)\b|\bcualquier\s*(carro|vehiculo|vehículo)\b/i, label: "any vehicle — the Grand Highlander qualifies" },
  { re: /\bsuv\b|\bminivan\b|\bvan\b|\bhighlander\b/i, label: "SUV/minivan — the Grand Highlander qualifies" },
]

const LONG_ISLAND = /\blong island\b|\bmassapequa\b|\bfarmingdale\b|\bamityville\b|\bhicksville\b|\bgarden city\b|\bmineola\b|\bhempstead\b|\bfreeport\b|\bbabylon\b|\bisli[pt]\b|\bsmithtown\b|\bhuntington\b|\bmelville\b|\bhauppauge\b|\bronkokoma\b|\bmacarthur\b|\bisp\b|\bjones beach\b|\bwestbury\b|\bsyosset\b|\bplainview\b|\bbethpage\b|\blevittown\b|\bwantagh\b|\bseaford\b|\bmerrick\b|\bbellmore\b|\blynbrook\b|\bvalley stream\b|\brockville centre\b|\boceanside\b|\blong beach\b|\bgreat neck\b|\bmanhasset\b|\bport washington\b|\broslyn\b|\bjericho\b|\bcommack\b|\bdeer park\b|\blindenhurst\b|\bcopiague\b|\bmassapequa park\b/i

/** Same job in 20 groups = one: strip price, phones, punctuation. */
export function jobFingerprint(text: string): string {
  const core = String(text || "")
    .toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/\$\s?\d[\d,.]*/g, " ")
    .replace(/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/g, " ")
    .replace(/\b(call|text|whatsapp|dm|please|pls|thanks|thank you)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ")
  // FNV-1a — stable, no dependency.
  let h = 0x811c9dc5
  for (let i = 0; i < core.length; i++) {
    h ^= core.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return "job-" + (h >>> 0).toString(16).padStart(8, "0")
}

/** Pickup instant from the text: "3:30 pm", "15:30", "in 20 min",
 *  "ASAP/now". Times are read in America/New_York (Miguel's zone). */
export function parsePickupAt(text: string, nowMs: number): number | null {
  const t = String(text || "")
  const inMin = t.match(/\bin\s+(\d{1,3})\s*(min|mins|minutes|minutos)\b/i)
  if (inMin) return nowMs + Number(inMin[1]) * 60_000
  if (/\basap\b|\bright now\b|\bahora mismo\b|\bimmediate(ly)?\b/i.test(t)) return nowMs
  const m = t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i) || t.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/)
  if (!m) return null
  let hour = Number(m[1])
  const minute = Number(m[2] || 0)
  const ampm = (m[3] || "").toLowerCase()
  if (ampm === "pm" && hour < 12) hour += 12
  if (ampm === "am" && hour === 12) hour = 0
  if (hour > 23 || minute > 59) return null
  // Build today's date in New York, then the instant at hour:minute NY.
  const ny = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" })
  const [y, mo, d] = ny.format(new Date(nowMs)).split("-").map(Number)
  // Offset of NY at that date: compare UTC noon rendering.
  const probe = Date.UTC(y, mo - 1, d, 12, 0)
  const nyHour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hour12: false }).format(new Date(probe)))
  const offsetH = 12 - (nyHour % 24)
  let at = Date.UTC(y, mo - 1, d, hour + offsetH, minute)
  if (at < nowMs - 30 * 60_000) at += 24 * 3600_000 // already passed → tomorrow's pickup
  return at
}

function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371
  const dLat = ((bLat - aLat) * Math.PI) / 180
  const dLng = ((bLng - aLng) * Math.PI) / 180
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

export function evaluateJobPost(input: JobPostInput): JobVerdict {
  const text = String(input.text || "")
  const reasons: string[] = []
  let qualifies = true

  for (const d of DISQUALIFIERS) {
    if (d.re.test(text)) { qualifies = false; reasons.push(`✕ ${d.label} — Miguel: «Yo no tengo una»`) }
  }
  const q = QUALIFIERS.find((x) => x.re.test(text))
  if (q && qualifies) reasons.push(`✓ ${q.label}`)
  if (!q && qualifies) reasons.push("✓ no vehicle restriction in the post")

  const pickupAtMs = parsePickupAt(text, input.nowMs)
  const nyHour = pickupAtMs == null ? null
    : Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hour12: false }).format(new Date(pickupAtMs))) % 24
  const longIslandEarly = LONG_ISLAND.test(text) && nyHour != null && nyHour < 9
  if (longIslandEarly) reasons.push("✓ Long Island early — enters, with time (Miguel's rule)")

  // GPS against pickup time — only when both positions are known.
  let etaMinutes: number | null = null
  if (
    Number.isFinite(input.lat) && Number.isFinite(input.lng) &&
    Number.isFinite(input.pickupLat) && Number.isFinite(input.pickupLng)
  ) {
    const km = haversineKm(input.lat!, input.lng!, input.pickupLat!, input.pickupLng!)
    etaMinutes = Math.round((km / 45) * 60) + 5 // ~45 km/h door to door + buffer
    if (pickupAtMs != null) {
      const minutesLeft = Math.round((pickupAtMs - input.nowMs) / 60_000)
      if (etaMinutes > minutesLeft && !longIslandEarly) {
        qualifies = false
        reasons.push(`✕ GPS: ~${etaMinutes} min away, pickup in ${minutesLeft} min — does not arrive on time`)
      } else {
        reasons.push(`✓ GPS: ~${etaMinutes} min away, pickup in ${minutesLeft} min — arrives on time`)
      }
    } else {
      reasons.push(`GPS: ~${etaMinutes} min from the pickup (no pickup time in the post — check)`)
    }
  } else if (pickupAtMs != null) {
    const minutesLeft = Math.round((pickupAtMs - input.nowMs) / 60_000)
    reasons.push(minutesLeft < 30
      ? `⚠ pickup in ${minutesLeft} min and no GPS in the notification — check if you arrive`
      : `pickup in ${minutesLeft} min`)
  }

  const when = pickupAtMs == null ? "time not in the post"
    : new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).format(new Date(pickupAtMs))
  const summary = `${qualifies ? "🚗 JOB DETECTED" : "✕ Job filtered out"} · ${input.group} · ${input.sender} · pickup ${when} — ${reasons.join(" · ")}`
  return { qualifies, reasons, fingerprint: jobFingerprint(text), pickupAtMs, longIslandEarly, etaMinutes, summary }
}
