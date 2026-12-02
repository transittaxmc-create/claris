/**
 * Codificador Code 39 mínimo hecho en casa — el barcode del recibo
 * (diseño de ChatGPT escogido por Miguel, 2026-12-01 ~19:58 EST:
 * "Me gusta ese, el que tiene el barcode. Y de la manera que está").
 *
 * Code 39 clásico, sin dígito de control: cada carácter son 9
 * elementos (barra/espacio alternados, empezando y terminando en
 * barra), angosto = 1 unidad, ancho = 3, hueco entre caracteres =
 * 1, zonas de silencio de 8 a cada lado. El valor codificado es un
 * dato REAL del recibo (su número TR-…), nunca un adorno: un escáner
 * lee exactamente el texto impreso bajo las barras.
 *
 * La tabla de patrones es la canónica de Code 39 (cada carácter
 * tiene exactamente 3 elementos anchos) y quedó verificada módulo a
 * módulo contra una implementación independiente (python-barcode).
 */

const CODE39_MAP: Record<string, string> = {
  "0": "nnnwwnwnn", "1": "wnnwnnnnw", "2": "nnwwnnnnw", "3": "wnwwnnnnn",
  "4": "nnnwwnnnw", "5": "wnnwwnnnn", "6": "nnwwwnnnn", "7": "nnnwnnwnw",
  "8": "wnnwnnwnn", "9": "nnwwnnwnn",
  A: "wnnnnwnnw", B: "nnwnnwnnw", C: "wnwnnwnnn", D: "nnnnwwnnw",
  E: "wnnnwwnnn", F: "nnwnwwnnn", G: "nnnnnwwnw", H: "wnnnnwwnn",
  I: "nnwnnwwnn", J: "nnnnwwwnn", K: "wnnnnnnww", L: "nnwnnnnww",
  M: "wnwnnnnwn", N: "nnnnwnnww", O: "wnnnwnnwn", P: "nnwnwnnwn",
  Q: "nnnnnnwww", R: "wnnnnnwwn", S: "nnwnnnwwn", T: "nnnnwnwwn",
  U: "wwnnnnnnw", V: "nwwnnnnnw", W: "wwwnnnnnn", X: "nwnnwnnnw",
  Y: "wwnnwnnnn", Z: "nwwnwnnnn",
  "-": "nwnnnnwnw", ".": "wwnnnnwnn", " ": "nwwnnnwnn",
  $: "nwnwnwnnn", "/": "nwnwnnnwn", "+": "nwnnnwnwn", "%": "nnnwnwnwn",
  "*": "nwnnwnwnn",
}

const NARROW = 1
const WIDE = 3
const GAP = 1
const QUIET = 8
export const CODE39_HEIGHT = 12

/** Texto limpio para Code 39 (mayúsculas, solo su alfabeto) o "". */
export function code39Text(value: string): string {
  return (value || "").toUpperCase().split("").filter((c) => c in CODE39_MAP && c !== "*").join("")
}

/**
 * Path SVG de las barras (con zonas de silencio) o null si el valor
 * no tiene ningún carácter codificable. `total` = ancho en unidades;
 * la altura es CODE39_HEIGHT unidades.
 */
export function code39SvgPath(value: string): { d: string; total: number; text: string } | null {
  const text = code39Text(value)
  if (!text) return null
  const full = `*${text}*`
  let x = QUIET
  let d = ""
  for (const ch of full) {
    const pattern = CODE39_MAP[ch]
    for (let i = 0; i < 9; i++) {
      const w = pattern[i] === "w" ? WIDE : NARROW
      if (i % 2 === 0) d += `M${x} 0h${w}v${CODE39_HEIGHT}h-${w}z`
      x += w
    }
    x += GAP
  }
  return { d, total: x - GAP + QUIET, text }
}
