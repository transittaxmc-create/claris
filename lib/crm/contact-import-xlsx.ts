/**
 * §125 — Lector MÍNIMO de .xlsx para la importación de contactos
 * (solo servidor / Node: usa node:zlib). Un .xlsx es un zip: se lee
 * el directorio central, se inflan `xl/sharedStrings.xml` y la
 * primera hoja `xl/worksheets/*.xml`, y las filas resultantes pasan
 * por el MISMO mapeo de encabezados de contact-import.ts. No es un
 * lector general de Excel: hojas planas de contactos (la lista de
 * clientes de Miguel) es exactamente su alcance; fórmulas se leen
 * por su valor cacheado y celdas combinadas por su celda ancla.
 */
import { inflateRawSync } from "node:zlib"
import { rowsToContacts, type ExtractedContact } from "./contact-import.ts"

type ZipEntry = { name: string; method: number; size: number; offset: number }

function zipEntries(buf: Buffer): ZipEntry[] {
  // Directorio central: buscar la firma EOCD desde el final.
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65536); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error("xlsx_not_a_zip")
  const count = buf.readUInt16LE(eocd + 10)
  let p = buf.readUInt32LE(eocd + 16)
  const entries: ZipEntry[] = []
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break
    const method = buf.readUInt16LE(p + 10)
    const size = buf.readUInt32LE(p + 20)
    const nameLen = buf.readUInt16LE(p + 28)
    const extraLen = buf.readUInt16LE(p + 30)
    const commentLen = buf.readUInt16LE(p + 32)
    const offset = buf.readUInt32LE(p + 42)
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen)
    entries.push({ name, method, size, offset })
    p += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

function zipRead(buf: Buffer, entry: ZipEntry): Buffer {
  // entry.size = tamaño COMPRIMIDO (campo +20 del directorio
  // central); el dato empieza tras el encabezado local.
  const p = entry.offset
  if (buf.readUInt32LE(p) !== 0x04034b50) throw new Error("xlsx_bad_local_header")
  const nameLen = buf.readUInt16LE(p + 26)
  const extraLen = buf.readUInt16LE(p + 28)
  const start = p + 30 + nameLen + extraLen
  const raw = buf.subarray(start, start + entry.size)
  if (entry.method === 0) return Buffer.from(raw)
  if (entry.method === 8) return inflateRawSync(raw)
  throw new Error("xlsx_unsupported_compression")
}

function xmlUnescape(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&")
}

function sharedStrings(xml: string): string[] {
  const out: string[] = []
  const siRe = /<si>([\s\S]*?)<\/si>/g
  let m: RegExpExecArray | null
  while ((m = siRe.exec(xml))) {
    const texts = [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => xmlUnescape(t[1]))
    out.push(texts.join(""))
  }
  return out
}

function colIndex(ref: string): number {
  const letters = /^[A-Z]+/.exec(ref)?.[0] || "A"
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

function sheetRows(xml: string, shared: string[]): string[][] {
  const rows: string[][] = []
  const rowRe = /<row[^>]*>([\s\S]*?)<\/row>/g
  let rm: RegExpExecArray | null
  while ((rm = rowRe.exec(xml))) {
    const cells: string[] = []
    const cellRe = /<c\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g
    let cm: RegExpExecArray | null
    while ((cm = cellRe.exec(rm[1]))) {
      const attrs = cm[1] || ""
      const inner = cm[2] || ""
      const ref = /r="([A-Z]+\d+)"/.exec(attrs)?.[1] || ""
      const idx = ref ? colIndex(ref) : cells.length
      const type = /t="(\w+)"/.exec(attrs)?.[1] || ""
      let value = ""
      if (type === "s") {
        const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1]
        value = v != null ? shared[Number(v)] ?? "" : ""
      } else if (type === "inlineStr") {
        value = [...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => xmlUnescape(t[1])).join("")
      } else {
        const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1]
        value = v != null ? xmlUnescape(v) : ""
      }
      while (cells.length < idx) cells.push("")
      cells[idx] = value
    }
    rows.push(cells)
  }
  return rows
}

/** Lee la primera hoja de un .xlsx y devuelve los contactos
 *  extraídos y cruzables (mismo mapeo que el CSV). */
export function parseContactsXlsx(bytes: Uint8Array): ExtractedContact[] {
  const buf = Buffer.from(bytes)
  if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) throw new Error("xlsx_not_a_zip")
  const entries = zipEntries(buf)
  const byName = new Map(entries.map((e) => [e.name, e]))
  const sharedEntry = byName.get("xl/sharedStrings.xml")
  const shared = sharedEntry ? sharedStrings(zipRead(buf, sharedEntry).toString("utf8")) : []
  const sheetEntry =
    byName.get("xl/worksheets/sheet1.xml") ||
    entries.filter((e) => /^xl\/worksheets\/[^/]+\.xml$/.test(e.name)).sort((a, b) => a.name.localeCompare(b.name))[0]
  if (!sheetEntry) throw new Error("xlsx_no_sheet")
  const rows = sheetRows(zipRead(buf, sheetEntry).toString("utf8"), shared)
  return rowsToContacts(rows)
}
