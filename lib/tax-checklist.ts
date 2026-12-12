// Tax 2026 (auditoría integral 2026-12-12, Vera): el nombre de
// archivo solo SUGIERE el ítem del checklist («Suggested —
// confirm»); nunca marca recibido. Recibido lo confirma Miguel.
export function suggestDocIdsFromFilename(filename: string): string[] {
  const n = String(filename || "").toLowerCase()
  const out: string[] = []
  if (n.includes("1099-k") || n.includes("1099k") || n.includes("1099_k")) out.push("1099-k")
  else if (n.includes("1099-nec") || n.includes("1099nec") || n.includes("1099_nec")) out.push("1099-nec")
  else if (n.includes("1099")) out.push("1099-k")
  if (n.includes("summary") || n.includes("annual") || n.includes("earnings")) out.push("annual-summary")
  if (n.includes("bank") || n.includes("statement") || n.includes("stmt")) out.push("bank-statements")
  if (n.includes("phone") || n.includes("verizon") || n.includes("t-mobile")) out.push("phone")
  if (n.includes("tlc") || n.includes("license") || n.includes("permit")) out.push("licenses")
  if (n.includes("1040") || n.includes("prior-return") || n.includes("prior_return")) out.push("prior-return")
  return out
}
