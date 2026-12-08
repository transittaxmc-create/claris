// Resolve hook for suites that import components/copiloto modules: those
// import through the "@/…" alias (tsconfig paths) and extensionless
// relative paths, neither of which Node resolves on its own. Maps "@/x"
// to the repo root and appends ".ts" to extensionless relative imports
// (same rule as ts-resolve.mjs).
import { existsSync } from "node:fs"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../", import.meta.url))

function withExtension(path) {
  if (/\.[a-z]+$/i.test(path)) return path
  if (existsSync(`${path}.ts`)) return `${path}.ts`
  if (existsSync(`${path}.tsx`)) return `${path}.tsx`
  return `${path}.ts`
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    return nextResolve(new URL(withExtension(root + specifier.slice(2)), "file://").href, context)
  }
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && !/\.[a-z]+$/i.test(specifier)) {
    return nextResolve(specifier + ".ts", context)
  }
  return nextResolve(specifier, context)
}
