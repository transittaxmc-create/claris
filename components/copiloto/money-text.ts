// §271 (Miguel, 2026-12-15 10:21 EST, foto Samsung): en el MONEY
// BREAKDOWN del scanner tecleó el toll $7.46 y el campo lo convirtió en
// 746 — total falso $796.00 en verde. Causa: el input guardaba el monto
// como NÚMERO y se repintaba con String(amount); al teclear «7.» el
// número es 7, el punto desaparece de la pantalla y el «46» siguiente
// se pega detrás: 746. La coma decimal del teclado Samsung caía en
// Number("7,46") = NaN → 0.
//
// Regla general para todo campo de dinero editable: mientras Miguel
// escribe, el campo guarda TEXTO saneado (el punto intermedio vive,
// coma o punto valen, máximo 2 decimales) y el monto se deriva de ese
// texto. Nunca se repinta el texto desde el número a mitad de tecleo.

export type MoneyLineLike = {
  id: string
  label: string
  kind: string
  amount: number
}

/** Sanea lo tecleado sin perder el decimal en curso: "7." queda "7.",
 *  "7,46" queda "7.46", "1.234" queda "1.23", letras fuera. */
export function sanitizeMoneyText(raw: string): string {
  let text = String(raw ?? "").replace(",", ".")
  const negative = text.trimStart().startsWith("-")
  text = text.replace(/[^0-9.]/g, "")
  const firstDot = text.indexOf(".")
  if (firstDot >= 0) {
    const whole = text.slice(0, firstDot)
    const decimals = text.slice(firstDot + 1).replace(/\./g, "").slice(0, 2)
    text = `${whole}.${decimals}`
  }
  if (text === ".") text = "0."
  return negative && text !== "" ? `-${text}` : text
}

/** Monto exacto al centavo desde el texto del campo. Vacío = 0. */
export function parseMoneyText(raw: string): number {
  const text = sanitizeMoneyText(raw)
  if (!text || text === "-" || text === "0.") return 0
  const value = Number(text)
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : 0
}

/** Texto inicial de un campo desde un monto ya guardado/leído. */
export function moneyTextFromAmount(amount: number | null | undefined): string {
  const value = Number(amount ?? 0)
  if (!Number.isFinite(value) || value === 0) return "0"
  return String(Math.round(value * 100) / 100)
}

/** Suma firmada de las líneas, exacta al centavo. */
export function sumMoneyLines(lines: MoneyLineLike[]): number {
  const cents = lines.reduce((sum, line) => sum + Math.round(Number(line.amount || 0) * 100), 0)
  return cents / 100
}

const BASE_KINDS = new Set(["base_fare", "fare", "charges", "charge", "trip_fare"])

/** Líneas que no cuadran con el viaje: un toll/tip/fee mayor que todo
 *  el fare base (ej. toll $746 en un viaje de $50) es sospechoso y el
 *  aviso de reconciliación NO puede salir verde. Sin línea base no se
 *  juzga: lo ausente no se inventa. */
export function suspiciousMoneyLines(lines: MoneyLineLike[]): MoneyLineLike[] {
  const baseCents = lines
    .filter((line) => BASE_KINDS.has(String(line.kind || "").toLowerCase()))
    .reduce((sum, line) => sum + Math.round(Number(line.amount || 0) * 100), 0)
  if (baseCents <= 0) return []
  return lines.filter(
    (line) =>
      !BASE_KINDS.has(String(line.kind || "").toLowerCase()) &&
      Math.round(Math.abs(Number(line.amount || 0)) * 100) > baseCents,
  )
}
