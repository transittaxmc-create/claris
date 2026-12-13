import { existsSync } from "node:fs"
import { fileURLToPath } from "node:url"

export async function resolve(specifier, context, nextResolve) {
  // Alias del proyecto "@/..." -> raíz del repo (tsconfig paths).
  if (specifier.startsWith("@/")) {
    const rel = specifier.slice(2)
    for (const cand of [rel + ".ts", rel + ".tsx", rel + "/index.ts", rel]) {
      const url = new URL("../" + cand, import.meta.url)
      if (existsSync(fileURLToPath(url))) return nextResolve(url.href, context)
    }
  }
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && !/\.[a-z]+$/i.test(specifier)) {
    return nextResolve(specifier + ".ts", context)
  }
  return nextResolve(specifier, context)
}
