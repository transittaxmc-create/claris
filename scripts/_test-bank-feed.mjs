// Prueba del arreglo del feed bancario caído (Miguel, 2026-11-28):
// la ruta /api/bank/snapshot devolvía HTTP 500 con cuerpo vacío (Blob
// suspendido + cuota de Supabase agotada + listPlaidItems fuera del
// try/catch), las cuentas del banco desaparecían de MONEY y de
// DATA → ACCOUNTS, y el toque para abrir una cuenta moría en silencio.
//
// Este harness cubre la capa de datos del arreglo:
//   1. La última copia buena se guarda y se lee (bank-snapshot-cache).
//   2. Una respuesta feedDown o vacía NUNCA pisa la copia buena.
//   3. Con la copia cargada, buildRegisters trae las cuentas del banco:
//      el panel las pinta y el pedido de abrir cuenta SÍ se consume.
//   4. Un id ausente no está en registers → el camino del aviso (miss).
//   5. Switch de una cuenta manual con balance $0: aparece en la lista
//      y prende/apaga sin snapshot. La ★ solo se mueve a otra cuenta y
//      la primaria no se puede apagar.
//   6. fetchBankSnapshot con timeout: un fetch que nunca responde
//      rechaza por aborto, no cuelga.
// La ruta en sí se prueba por HTTP contra el build local (ver informe).
//
// Ejecutar: node scripts/_test-bank-feed.mjs
import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

const ROOT = resolve(import.meta.dirname, "..")
const tmp = mkdtempSync(join(tmpdir(), "bank-feed-test-"))

execFileSync(
  process.execPath,
  [
    join(ROOT, "node_modules", "typescript", "bin", "tsc"),
    join(ROOT, "components", "copiloto", "bank-snapshot-cache.ts"),
    join(ROOT, "components", "copiloto", "registers-store.ts"),
    join(ROOT, "components", "copiloto", "account-flags.ts"),
    "--outDir", tmp,
    "--module", "commonjs",
    "--target", "es2022",
    "--moduleResolution", "node",
    "--skipLibCheck",
  ],
  { stdio: "inherit" },
)

// --- localStorage simulado (antes de importar los módulos) ---
const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}
globalThis.window = globalThis

const { createRequire } = await import("node:module")
const req = createRequire(join(tmp, "harness.cjs"))
const cache = req(join(tmp, "bank-snapshot-cache.js"))
const regs = req(join(tmp, "registers-store.js"))
const flags = req(join(tmp, "account-flags.js"))

let pass = 0
let fail = 0
function ok(name, cond) {
  if (cond) {
    pass++
    console.log(`  ✓ ${name}`)
  } else {
    fail++
    console.log(`  ✗ FALLO: ${name}`)
  }
}

const GOOD = {
  as_of: "2026-11-18T14:03:00.000Z",
  generated_at: "2026-11-18T14:03:05.000Z",
  total_balance: 1234.5,
  stale: true,
  freshness: "stale",
  source: "supabase",
  accounts: [
    { name: "Access Account …6393", current_balance: 1184.5, institution: "Citibank", mask: "6393" },
    { name: "PayPal", current_balance: 50, institution: "PayPal", mask: null },
  ],
  transactions: [
    { date: "2026-11-18", bank_account: "Access Account …6393", detail: "UBER TRIP", amount: -25.5 },
  ],
}

console.log("1) Última copia buena: guardar y leer")
cache.saveBankSnapshotCache(GOOD)
const loaded = cache.loadBankSnapshotCache()
ok("la copia se guardó", !!loaded)
ok("trae las 2 cuentas del banco", loaded?.accounts.length === 2)
ok("conserva el as_of del 18-nov", loaded?.as_of === GOOD.as_of)
ok("la etiqueta de fecha dice Nov 18", cache.snapshotDateLabel(loaded?.as_of) === "Nov 18")

console.log("2) feedDown / vacío nunca pisan la copia buena")
cache.saveBankSnapshotCache({ feedDown: true, accounts: [], transactions: [], total_balance: null })
ok("feedDown no pisó la copia", cache.loadBankSnapshotCache()?.accounts.length === 2)
cache.saveBankSnapshotCache({ accounts: [], transactions: [] })
ok("snapshot vacío no pisó la copia", cache.loadBankSnapshotCache()?.accounts.length === 2)
ok("isFeedDownSnapshot detecta la bandera", cache.isFeedDownSnapshot({ feedDown: true }) === true)
ok("isFeedDownSnapshot no marca el bueno", cache.isFeedDownSnapshot(GOOD) === false)

console.log("3) Con la copia, las cuentas del banco entran a la lista (panel + MONEY)")
const fromCache = regs.buildRegisters(cache.loadBankSnapshotCache().accounts)
const citiId = regs.accountIdFor("Access Account …6393")
ok("Citibank …6393 está en registers", fromCache.some((r) => r.id === citiId))
ok("PayPal está en registers", fromCache.some((r) => regs.accountIdFor(r.name) === regs.accountIdFor("PayPal")))
ok("el pedido de abrir esa cuenta SÍ se consume (some() === true)", fromCache.some((r) => r.id === citiId))

console.log("4) Id ausente → camino del aviso, no silencio")
const missingId = regs.accountIdFor("Bank That Does Not Exist")
ok("el id ausente NO está en registers (miss)", !fromCache.some((r) => r.id === missingId))

console.log("5) Switches siempre: cuenta manual en $0, sin snapshot")
const zero = regs.addManualAccount({ name: "Test Zero Bank", kind: "bank", balance: 0 })
const sinFeed = regs.buildRegisters([])
ok("la cuenta manual en $0 aparece sin snapshot", sinFeed.some((r) => r.id === zero.id))
let f = flags.resolveAccountFlags(sinFeed)
ok("recién creada no está activa por default", !f.activeIds.includes(zero.id))
f = flags.setAccountActive(zero.id, true, sinFeed)
ok("el switch la PRENDE en $0", f.activeIds.includes(zero.id))
f = flags.setAccountActive(zero.id, false, sinFeed)
ok("el switch la APAGA en $0", !f.activeIds.includes(zero.id))

console.log("6) La ★ no cambia de lógica")
const lista = regs.buildRegisters(cache.loadBankSnapshotCache().accounts)
let g = flags.resolveAccountFlags(lista)
const primaryBefore = g.primaryId
ok("hay una primaria resuelta", !!primaryBefore)
g = flags.setAccountActive(primaryBefore, false, lista)
ok("la primaria NO se puede apagar", g.activeIds.includes(primaryBefore))
const other = lista.find((r) => r.id !== primaryBefore)
g = flags.setPrimaryAccount(other.id, lista)
ok("la ★ se mueve marcando otra primero", g.primaryId === other.id && g.activeIds.includes(other.id))

console.log("7) Timeout: un fetch que nunca responde no cuelga")
const realFetch = globalThis.fetch
// Como el fetch real del navegador: nunca responde, pero SÍ rechaza
// cuando la señal de aborto se dispara.
globalThis.fetch = (_url, opts) =>
  new Promise((_res, rej) => {
    opts?.signal?.addEventListener("abort", () =>
      rej(Object.assign(new Error("The operation was aborted"), { name: "AbortError" })),
    )
  })
let aborted = false
const t0 = Date.now()
try {
  await cache.fetchBankSnapshot(60)
} catch (e) {
  aborted = e?.name === "AbortError" || /abort/i.test(String(e?.message || e))
}
globalThis.fetch = realFetch
ok("fetchBankSnapshot rechazó por timeout", aborted)
ok("resolvió rápido (<3s)", Date.now() - t0 < 3000)

rmSync(tmp, { recursive: true, force: true })
console.log(`\nResultado: ${pass} ✓ · ${fail} ✗`)
process.exit(fail ? 1 : 0)
