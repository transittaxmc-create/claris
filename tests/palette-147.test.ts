/**
 * §147 — Paleta Claude bloqueante nº4, residuo cerrado.
 * Ejecutar: npx tsx --test tests/palette-147.test.ts
 */
import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"

const root = new URL("..", import.meta.url).pathname

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next") continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, out)
    else if (/\.(ts|tsx|css)$/.test(name)) out.push(path)
  }
  return out
}

test("#5b8cff lives only in its token definitions", () => {
  const hits = [...walk(join(root, "components")), ...walk(join(root, "lib")), ...walk(join(root, "app"))]
    .filter((f) => !f.endsWith("how-it-works-screen.tsx")) // the manual names the hex in prose
    .filter((f) => readFileSync(f, "utf8").toLowerCase().includes("#5b8cff"))
    .map((f) => f.slice(root.length))
    .sort()
  assert.deepEqual(hits, ["app/globals.css", "lib/theme-tokens.ts"])
})

test("Proyecciones: no cyan, + Recurrente and UNCATEGORIZED neutral ink", () => {
  const dinero = readFileSync(join(root, "components/copiloto/dinero-proyeccion.tsx"), "utf8")
  assert.doesNotMatch(dinero, /cyan-/)
  assert.match(dinero, /\+ Recurrente/)
  const report = readFileSync(join(root, "components/copiloto/bank-tx-report.tsx"), "utf8")
  assert.match(report, /border-dashed[^"]*UNCATEGORIZED|UNCATEGORIZED/)
  assert.match(report, /border-dashed/)
  const split = readFileSync(join(root, "components/copiloto/split-editor.tsx"), "utf8")
  assert.match(split, /const BLUE = T\.ink/)
})
