import { formalGreeting, formalName } from "./formal-address.ts"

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
    en: "{greeting}. This is Miguel, your driver from Island City Transit. I will be driving a {vehicle}{plate}. Thank you.",
    es: "{greeting}. Soy Miguel, su conductor de Island City Transit. Voy en un {vehicle}{plate}. Gracias.",
  },
  onmyway: {
    en: "{greeting}. I am on my way. Please let me know if you need anything. Thank you. — Miguel",
    es: "{greeting}. Ya voy para allá. Por favor avíseme si necesita algo. Gracias. — Miguel",
  },
  five: {
    en: "{greeting}. I will be there in about 5 minutes. Thank you. — Miguel",
    es: "{greeting}. Llego en unos 5 minutos. Gracias. — Miguel",
  },
  arrived: {
    en: "{greeting}. I have arrived and I am waiting outside. Please come out when you are ready. Thank you. — Miguel",
    es: "{greeting}. Ya llegué y le espero afuera. Por favor salga cuando esté listo. Gracias. — Miguel",
  },
  outside: {
    en: "{greeting}. I am outside. Please come out when you are ready. Thank you. — Miguel",
    es: "{greeting}. Estoy afuera. Por favor salga cuando esté listo. Gracias. — Miguel",
  },
  where: {
    en: "{greeting}. I am on my way. Please let me know if you need anything. Thank you. — Miguel",
    es: "{greeting}. Ya voy para allá. Por favor avíseme si necesita algo. Gracias. — Miguel",
  },
  eta: {
    en: "{greeting}. I will be there in about 5 minutes. Thank you. — Miguel",
    es: "{greeting}. Llego en unos 5 minutos. Gracias. — Miguel",
  },
  clientOmw: {
    en: "{greeting}. Perfect, I will be waiting at the pickup. Thank you. — Miguel",
    es: "{greeting}. Perfecto, le espero en la recogida. Gracias. — Miguel",
  },
  cancel: {
    en: "{greeting}. Understood. Please confirm if you would like to cancel this trip. Thank you. — Miguel",
    es: "{greeting}. Recibido. Por favor confirme si quiere cancelar este viaje. Gracias. — Miguel",
  },
  price: {
    en: "{greeting}. I will confirm the price for you right away. Thank you. — Miguel",
    es: "{greeting}. Le confirmo el precio enseguida. Gracias. — Miguel",
  },
  thanks: {
    en: "{greeting}. You are welcome. Thank you. — Miguel",
    es: "{greeting}. Con gusto. Gracias. — Miguel",
  },
  gate: {
    en: "{greeting}. Please tell me the terminal and gate and I will meet you there. Thank you. — Miguel",
    es: "{greeting}. Por favor dígame la terminal y la puerta y le busco ahí. Gracias. — Miguel",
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

export function fillAutoReply(
  template: string,
  vars: { name?: string; vehicle?: string; plate?: string; lang?: AutoReplyLang; now?: Date },
): string {
  /* §288: {name} es el nombre formal; {greeting} el saludo por hora.
   * Las plantillas que Miguel editó en Settings se respetan tal cual. */
  const name = formalName(vars.name) || "there"
  const greeting = formalGreeting(vars.lang || "en", vars.name, vars.now || new Date())
  const vehicle = (vars.vehicle || "").trim() || "2025 Toyota Grand Highlander"
  const plate = (vars.plate || "").trim()
  return template
    .replaceAll("{greeting}", greeting)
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
  vars: { name?: string; vehicle?: string; plate?: string; now?: Date },
): string {
  const custom = saved?.[key]?.[lang]
  const template = (custom || "").trim() || AUTO_REPLY_DEFAULTS[key][lang]
  return fillAutoReply(template, { ...vars, lang })
}
