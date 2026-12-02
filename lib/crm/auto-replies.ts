/** Canned replies. They fill the box. They never send by themselves. */

export const AUTO_REPLY_KEYS = [
  "driver",
  "onmyway",
  "five",
  "arrived",
  "outside",
  "where",
  "eta",
  "clientOmw",
  "cancel",
  "price",
  "thanks",
  "gate",
] as const

export type AutoReplyKey = (typeof AUTO_REPLY_KEYS)[number]
export type AutoReplyLang = "en" | "es"
export type AutoReplyText = { en?: string; es?: string }
export type AutoReplies = Partial<Record<AutoReplyKey, AutoReplyText>>

export const AUTO_REPLY_LABELS: Record<AutoReplyKey, string> = {
  driver: "This is your driver",
  onmyway: "On my way",
  five: "5 minutes",
  arrived: "I've arrived",
  outside: "I'm outside",
  where: "Customer asks where you are",
  eta: "Customer asks how long",
  clientOmw: "Customer says they are on the way",
  cancel: "Customer wants to cancel",
  price: "Customer asks the price",
  thanks: "Customer says thank you",
  gate: "Customer asks the gate",
}

export const AUTO_REPLY_DEFAULTS: Record<AutoReplyKey, { en: string; es: string }> = {
  driver: {
    en: "Hi {name}, this is Miguel, your driver from Island City Transit. I'll be driving a {vehicle}{plate}.",
    es: "Hola {name}, soy Miguel, su conductor de Island City Transit. Voy en un {vehicle}{plate}.",
  },
  onmyway: {
    en: "Hi {name}, I'm on my way. — Miguel",
    es: "Hola {name}, ya voy para allá. — Miguel",
  },
  five: {
    en: "Hi {name}, I'll be there in about 5 minutes. — Miguel",
    es: "Hola {name}, llego en unos 5 minutos. — Miguel",
  },
  arrived: {
    en: "Hi {name}, I've arrived and I'm waiting outside. — Miguel",
    es: "Hola {name}, ya llegué y lo espero afuera. — Miguel",
  },
  outside: {
    en: "Hi {name}, I'm outside. — Miguel",
    es: "Hola {name}, estoy afuera. — Miguel",
  },
  where: {
    en: "Hi {name}, I'm on my way. — Miguel",
    es: "Hola {name}, ya voy para allá. — Miguel",
  },
  eta: {
    en: "Hi {name}, I'll be there in about 5 minutes. — Miguel",
    es: "Hola {name}, llego en unos 5 minutos. — Miguel",
  },
  clientOmw: {
    en: "Hi {name}, perfect, I'll be waiting at the pickup. — Miguel",
    es: "Hola {name}, perfecto, lo espero en la recogida. — Miguel",
  },
  cancel: {
    en: "Hi {name}, got it. Please confirm if you want to cancel this trip. — Miguel",
    es: "Hola {name}, recibido. Confirme si quiere cancelar este viaje. — Miguel",
  },
  price: {
    en: "Hi {name}, I'll confirm the price for you right away. — Miguel",
    es: "Hola {name}, le confirmo el precio enseguida. — Miguel",
  },
  thanks: {
    en: "Hi {name}, you're welcome. — Miguel",
    es: "Hola {name}, con gusto. — Miguel",
  },
  gate: {
    en: "Hi {name}, tell me the terminal and gate and I'll meet you there. — Miguel",
    es: "Hola {name}, dígame la terminal y la puerta y lo busco ahí. — Miguel",
  },
}

export function matchAutoReply(body: string): AutoReplyKey | null {
  const t = (body || "").toLowerCase()
  if (/\b(where are you|where r u|d[oó]nde est[aá]s|donde estas|ubicaci[oó]n|location)\b/.test(t)) return "where"
  if (/\b(how long|how much longer|cu[aá]nto falta|cuanto falta|eta|cu[aá]nto tard)\b/.test(t)) return "eta"
  if (/\b(on my way|omw|voy para|ya voy|estoy saliendo|leaving now)\b/.test(t)) return "clientOmw"
  if (/\b(cancel|cancelar)\b/.test(t)) return "cancel"
  if (/\b(price|precio|cu[aá]nto cuesta|how much|cost)\b/.test(t)) return "price"
  if (/\b(thank|gracias)\b/.test(t)) return "thanks"
  if (/\b(gate|terminal|puerta)\b/.test(t)) return "gate"
  return null
}

export function fillAutoReply(template: string, vars: { name?: string; vehicle?: string; plate?: string }): string {
  const name = (vars.name || "").trim() || "there"
  const vehicle = (vars.vehicle || "").trim() || "2025 Toyota Grand Highlander"
  const plate = (vars.plate || "").trim()
  return template
    .replaceAll("{name}", name)
    .replaceAll("{vehicle}", vehicle)
    .replaceAll("{plate}", plate)
    .replace(/[ \t]{2,}/g, " ")
    .trim()
}

export function autoReplyText(
  saved: AutoReplies | undefined,
  key: AutoReplyKey,
  lang: AutoReplyLang,
  vars: { name?: string; vehicle?: string; plate?: string },
): string {
  const custom = saved?.[key]?.[lang]
  const template = (custom || "").trim() || AUTO_REPLY_DEFAULTS[key][lang]
  return fillAutoReply(template, vars)
}
