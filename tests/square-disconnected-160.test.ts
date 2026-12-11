// §160 Square desconectado completamente (2026-12-11).
import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"

let n = 0
const ok = (c: unknown, m: string) => { n++; if (!c) throw new Error(m) }
const root = new URL("..", import.meta.url).pathname
const read = (p: string) => readFileSync(join(root, p), "utf8")

function routes(dir: string): string[] {
  const out: string[] = []
  for (const e of readdirSync(join(root, dir))) {
    const p = join(dir, e)
    if (statSync(join(root, p)).isDirectory()) out.push(...routes(p))
    else if (e === "route.ts") out.push(p)
  }
  return out
}
const all = [...routes("app/api/square"), ...routes("app/api/crm/square")]
ok(all.length === 26, `26 rutas Square, hay ${all.length}`)
for (const r of all) {
  const s = read(r)
  ok(s.includes("square_disconnected") && s.includes("410"), `${r} responde 410`)
  ok(!/squareup|lib\/square|lib\/crm\/square|fetch\(/.test(s), `${r} no llama a Square`)
}
ok(!read("components/copiloto/crm/ajustes.tsx").includes("Square"), "Settings sin Square")
const cobros = read("components/copiloto/crm/cobros.tsx")
ok(!cobros.includes("SquareInvoicesPanel") && !cobros.includes("SquareReceiptButton"), "CHARGES sin panel Square")
ok(cobros.includes("SIMULATED") && cobros.includes('startsWith("SQ-SIM")'), "SQ-SIM etiquetado")
ok(cobros.includes("r.paid && !isSimulated(r)"), "SQ-SIM no suma")
ok(!read("components/copiloto/crm/clientes.tsx").includes("Sync customer to Square"), "cliente sin sync Square")
const sheets = read("components/copiloto/crm/sheets.tsx")
ok(sheets.includes("Stripe is the card merchant"), "tarjeta = Stripe")
ok(!sheets.includes('setPopup("square")'), "ya no abre popup Square")

console.log(`square-disconnected-160: ${n}/${n}`)
