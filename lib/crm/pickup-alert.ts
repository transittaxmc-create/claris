// §192 (Miguel 2026-12-11 14:00 EST, en vivo): «el mensaje tiene
// que POP en pantalla y llamarle la atención MUCHO cuando es una
// reservación / un cliente que tiene que recoger / un trabajo de
// recogida. No todos los mensajes: lo que se puede esperar, se
// espera sin pop.» Caso real: Mrs. Shah «You can pick us up by
// 2.15 pm» — cambio de hora de recogida SIN dirección ni fecha,
// y la clasificación vieja (isOrder = dirección o fecha) lo dejó
// pasar como mensaje común.
//
// Función general por CONTENIDO, misma en servidor (push con la
// app cerrada) y en la app (pop grande con sonido particular):
//   POP  = reservación, recogida, cambio de hora/lugar de
//          recogida, «estoy fuera / esperando», vuelo que aterrizó.
//   NO   = mensaje común, bill/cobro, taxes sin urgencia de
//          recogida, gracias, códigos, salientes propios.

export type PickupAlertInput = {
  body?: string | null
  lane?: string | null
  fn?: string | null
  direction?: string | null
}

const PICKUP_WORDS =
  /\b(pick\s?up|pick\s+(me|us|him|her|them)\s+up|recogida|rec[oó]geme|recogerme|recoger|recoges|recogen|que\s+me\s+(recojas|busques)|p[aá]same\s+a\s+buscar|ven\s+(a\s+buscarme|por\s+m[ií]|a\s+recogerme)|need\s+a\s+(ride|car)|need\s+transportation|necesito\s+(un\s+)?(viaje|carro|taxi|transporte)|book(ing)?(\s+(a\s+)?(ride|car|trip))?|reservation|reserv(a|aci[oó]n|ar)|reserve(\s+(a\s+)?(ride|car))?)\b/i
// Recogida de PERSONA (no de un papel/paquete): es lo único que
// puede ganarle a un bill en el mismo texto.
const PERSON_PICKUP =
  /\b(pick\s+(me|us|him|her|them)\s+up|rec[oó]geme|recogerme|que\s+me\s+(recojas|busques)|p[aá]same\s+a\s+buscar|ven\s+(a\s+buscarme|por\s+m[ií]|a\s+recogerme)|need\s+a\s+(ride|car)|necesito\s+(un\s+)?(viaje|carro|taxi))\b/i
const WAITING_WORDS =
  /\b(i'?m\s+(outside|here|waiting|ready)|we'?re\s+(outside|here|waiting|ready)|we\s+are\s+(outside|here|waiting|ready)|at\s+the\s+curb|estoy\s+(fuera|aqu[ií]|esperando|listo|lista)|ya\s+(sal[ií]|estoy\s+fuera)|coming\s+out|landed|aterriz[oó]|just\s+landed|flight\s+(landed|arrived))\b/i
// Cambio de hora sin decir «pickup»: «make it 2:15», «move it to
// 3 pm», «instead at 2:15» — en la línea de transporte eso mueve
// una recogida; sin hora no dispara.
const TIME_CHANGE_PHRASE =
  /\b(make\s+it|move\s+(it|the\s+pickup)\s+to|change\s+(it\s+)?to|instead\s+(at|by)|mejor\s+a\s+las|c[aá]mbialo\s+a\s+las)\s+\d{1,2}([:.]\d{2})?\s*(am|pm)?\b/i
const TIME_CHANGE =
  /\b(by|at|a\s+las|para\s+las)\s+\d{1,2}([:.]\d{2})?\s*(am|pm)?\b/i
const BILL_WORDS =
  /\b(bill|invoice|payment\s+due|amount\s+due|balance\s+due|promise\s+to\s+pay|factura|recibo\s+de\s+(luz|agua|tel[eé]fono)|verizon|con\s*ed|pseg|national\s+grid)\b/i
const CODE_WORDS = /\b(verification\s+code|security\s+code|one[-\s]?time\s+code|c[oó]digo\s+de\s+verificaci[oó]n)\b/i

/** ¿Este mensaje entrante es reservación/recogida y debe POP? */
export function isPickupAlert(input: PickupAlertInput): boolean {
  if (input.direction === "outbound") return false
  const body = String(input.body || "").trim()
  if (!body) return false
  if (CODE_WORDS.test(body)) return false
  const pickup = PICKUP_WORDS.test(body) || WAITING_WORDS.test(body) || TIME_CHANGE_PHRASE.test(body)
  if (!pickup) return false
  // Bill/cobro nunca pop: «your bill is ready for pickup» es un
  // papel que puede esperar, no una persona que recoger. Solo una
  // recogida de persona explícita en el mismo texto lo vence.
  if (BILL_WORDS.test(body) && !PERSON_PICKUP.test(body) && !WAITING_WORDS.test(body)) return false
  // Taxes: solo pop si es recogida de verdad con hora (urgencia
  // real), no un papel/documento que puede esperar.
  const isTaxes = input.fn === "taxes" || input.lane === "wa_personal"
  if (isTaxes && !TIME_CHANGE.test(body) && !TIME_CHANGE_PHRASE.test(body)) return false
  return true
}

/** Título del aviso fuerte (push con app cerrada + pop en app). */
export function pickupAlertTitle(input: PickupAlertInput): string {
  return isPickupAlert(input) ? "🚨 PICKUP — open Copiloto now" : "New client message"
}
