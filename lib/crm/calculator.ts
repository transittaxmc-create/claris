/**
 * §168 — Calculadora del campo del precio (diseño de Miguel
 * 2026-12-11): sumar, restar, multiplicar, dividir; al dar igual el
 * resultado pasa solo al campo del precio. Evaluador seguro sin
 * eval: solo dígitos, punto decimal y + − × ÷ con precedencia.
 */
export function evalCalc(expr: string): number | null {
  const s = String(expr || "").replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/\s+/g, "")
  if (!s || !/^[0-9.+\-*/]+$/.test(s)) return null
  const tokens = s.match(/\d+(?:\.\d+)?|[+\-*/]/g)
  if (!tokens || tokens.join("") !== s) return null
  // Unario inicial: -5+3
  const vals: number[] = []
  const ops: string[] = []
  let expectVal = true
  for (const t of tokens) {
    if (/^[+\-*/]$/.test(t)) {
      if (expectVal) {
        if (t === "-") { vals.push(0); ops.push("-"); continue }
        if (t === "+") continue
        return null
      }
      ops.push(t)
      expectVal = true
    } else {
      if (!expectVal) return null
      vals.push(parseFloat(t))
      expectVal = false
    }
  }
  if (expectVal || vals.length !== ops.length + 1) return null
  // × ÷ primero
  for (let i = 0; i < ops.length; i++) {
    if (ops[i] === "*" || ops[i] === "/") {
      if (ops[i] === "/" && vals[i + 1] === 0) return null
      vals[i] = ops[i] === "*" ? vals[i] * vals[i + 1] : vals[i] / vals[i + 1]
      vals.splice(i + 1, 1)
      ops.splice(i, 1)
      i--
    }
  }
  let out = vals[0]
  for (let i = 0; i < ops.length; i++) out = ops[i] === "+" ? out + vals[i + 1] : out - vals[i + 1]
  if (!Number.isFinite(out)) return null
  return Math.round(out * 100) / 100
}
