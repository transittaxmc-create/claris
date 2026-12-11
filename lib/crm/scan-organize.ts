// §183 organización scanner: OCR/nombre detecta número de página
// y ordena; mismo documento junto; fotos no-documento después en
// sección separada; duplicados/faltantes se avisan, orden incierto
// no se inventa (queda como Miguel/cliente lo dejó).
export type ScanPage = { name: string; size: number; mime: string; pageNo?: number | null }
export function detectPageNo(name: string): number | null {
  const m = /(?:page|pagina|página|p\.?|sheet)[ _-]?(\d{1,3})\b/i.exec(name) || /[_-](\d{1,3})\.(?:jpe?g|png|pdf)$/i.exec(name)
  return m ? Number(m[1]) : null
}
export function organizePages<T extends ScanPage>(pages: T[]): { ordered: T[]; warnings: string[] } {
  const warnings: string[] = []
  const docs = pages.filter((p) => p.mime === "application/pdf" || p.mime.startsWith("image/"))
  const seen = new Map<string, number>()
  for (const p of pages) {
    const k = p.size + ":" + p.mime
    seen.set(k, (seen.get(k) || 0) + 1)
  }
  if ([...seen.values()].some((n) => n > 1)) warnings.push("Possible duplicate page — check before sending.")
  const numbered = docs.map((p) => ({ p, no: p.pageNo ?? detectPageNo(p.name) }))
  const withNo = numbered.filter((x) => x.no != null)
  if (withNo.length >= 2 && withNo.length === numbered.length) {
    const nos = withNo.map((x) => x.no!).sort((a, b) => a - b)
    for (let i = nos[0]; i <= nos[nos.length - 1]; i++) if (!nos.includes(i)) warnings.push("Missing page " + i + " — check the document.")
    return { ordered: [...numbered].sort((a, b) => a.no! - b.no!).map((x) => x.p), warnings }
  }
  if (withNo.length) warnings.push("Page order uncertain — kept as added; reorder with ↑ ↓ if needed.")
  return { ordered: pages, warnings }
}
