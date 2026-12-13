// Compara la versión de ESTE deployment con la de producción.
//
// Solo se declara una copia antigua cuando ambas versiones tienen una hora
// de build verificable y la copia abierta es realmente anterior. Un SHA
// distinto, por sí solo, NO significa que sea viejo: también puede ser una
// preview más nueva, un alias de producción o un build sin metadatos.
//
// Si faltan horas de build, el resultado es "unknown" y no se muestra el
// banner. Es preferible no alertar a bloquear al propietario con un falso
// positivo. Puro (sin imports) para poder probarlo en Node.

export type VersionInfo = { sha?: string | null; builtAt?: string | null }
export type VersionStatus = "same" | "older" | "newer" | "unknown"

export function compareVersion(own: VersionInfo, prod: VersionInfo): VersionStatus {
  const ownSha = own.sha || ""
  const prodSha = prod.sha || ""
  if (!ownSha || !prodSha) return "unknown"
  if (ownSha === prodSha) return "same"

  const ownAt = Date.parse(own.builtAt || "")
  const prodAt = Date.parse(prod.builtAt || "")
  if (!Number.isFinite(ownAt) || !Number.isFinite(prodAt)) return "unknown"

  return ownAt < prodAt ? "older" : "newer"
}
