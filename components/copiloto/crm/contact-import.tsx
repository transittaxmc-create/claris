"use client"

/**
 * §125 — Hoja de IMPORTAR CONTACTOS de la lista de clientes
 * (CLIENTES → IMPORT): Miguel sube el documento con su lista
 * (Excel .xlsx, CSV, PDF o foto/screenshot), la app lo lee, cruza
 * cada contacto por número contra las fichas y los mensajes que ya
 * existen, y le muestra la VISTA PREVIA completa — cuántos leyó,
 * cuántos completan una ficha, cuántos son fichas nuevas — antes
 * de aplicar nada. Nada se aplica sin su confirmación aquí, y los
 * ítems que no cruzan quedan fuera con su motivo a la vista.
 * Completar una ficha llena SOLO sus campos vacíos (el nombre
 * cuenta como vacío cuando la ficha quedó con el puro número, el
 * caso de los mensajes de WhatsApp); una ficha nueva nace sin
 * número de cuenta, como todas, y su historial sin dueño se enlaza
 * en el mismo acto (mergeClientHistory, la regla de la casa).
 * El Social NUNCA se importa: la extracción lo prohíbe y la
 * limpieza de lib/crm/contact-import.ts lo descarta — la ficha
 * tiene el campo, creado y vacío (orden de Miguel, 2026-12-08).
 */
import { useMemo, useState } from "react"
import type { CrmCtx } from "./ctx"
import { tx } from "./i18n"
import { CLIENT_LIST_TAGS, emptyClient, type Client } from "./types"
import {
  cleanExtractedContact,
  dedupeExtracted,
  parseContactsCsv,
  planContactImport,
  type ExtractedContact,
  type ImportPlanItem,
} from "@/lib/crm/contact-import"

/* §188: lectura local del .vcf (iPhone: Contacts → Lists → Export)
 * y de los contactos elegidos en la libreta del teléfono (Contact
 * Picker, Samsung/Chrome). lib/crm/contact-import no exporta estas
 * dos funciones; viven aquí y TODO pasa por cleanExtractedContact
 * (lista blanca + redactor de Social) y dedupeExtracted, igual que
 * el CSV. De cada contacto se toma UN teléfono: el celular si la
 * tarjeta lo marca, si no el primero. */
function decodeVCardValue(value: string, params: string): string {
  let v = value
  if (/QUOTED-PRINTABLE/i.test(params)) {
    const bytes: number[] = []
    const raw = v.replace(/=$/, "")
    for (let i = 0; i < raw.length; i++) {
      if (raw[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(raw.slice(i + 1, i + 3))) {
        bytes.push(parseInt(raw.slice(i + 1, i + 3), 16))
        i += 2
      } else {
        bytes.push(raw.charCodeAt(i) & 0xff)
      }
    }
    v = new TextDecoder("utf-8").decode(new Uint8Array(bytes))
  }
  return v
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim()
}

function parseVCardContacts(text: string): ExtractedContact[] {
  const unfolded = String(text ?? "").replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "")
  const cards = unfolded.split(/BEGIN:VCARD/i).slice(1)
  const blocks = cards.length ? cards : [unfolded]
  const out: ExtractedContact[] = []
  for (const block of blocks) {
    const body = block.split(/END:VCARD/i)[0]
    const fields: Record<string, string> = {}
    const tels: { value: string; cell: boolean }[] = []
    for (const line of body.split(/\r\n|\n|\r/)) {
      const colon = line.indexOf(":")
      if (colon < 0) continue
      const left = line.slice(0, colon)
      const semi = left.indexOf(";")
      const name = (semi < 0 ? left : left.slice(0, semi)).split(".").pop()?.toUpperCase() || ""
      const params = semi < 0 ? "" : left.slice(semi + 1)
      const value = decodeVCardValue(line.slice(colon + 1), params)
      if (!value) continue
      if (name === "TEL") {
        tels.push({ value: value.replace(/^tel:/i, ""), cell: /CELL|MOBILE/i.test(params) })
      } else if (name === "N" && !fields.name) {
        const [family = "", given = ""] = value.split(";")
        fields.name = [given, family].filter(Boolean).join(" ")
      } else if (name === "FN") fields.name = value
      else if (name === "EMAIL" && !fields.email) fields.email = value
      else if (name === "ORG" && !fields.company) fields.company = value.split(";")[0]
      else if (name === "ADR" && !fields.address) {
        fields.address = value.split(";").map((s) => s.trim()).filter(Boolean).join(", ")
      } else if (name === "NOTE" && !fields.notes) fields.notes = value
    }
    const phone = (tels.find((t) => t.cell) || tels[0])?.value || ""
    const contact = cleanExtractedContact({ ...fields, phone })
    if (contact) out.push(contact)
  }
  return dedupeExtracted(out)
}

function pickerContactsToExtracted(
  picked: { name?: string[]; tel?: string[]; email?: string[] }[],
): ExtractedContact[] {
  const out: ExtractedContact[] = []
  for (const p of picked) {
    const contact = cleanExtractedContact({
      name: p.name?.[0] || "",
      phone: p.tel?.[0] || "",
      email: p.email?.[0] || "",
    })
    if (contact) out.push(contact)
  }
  return dedupeExtracted(out)
}

type Phase = "pick" | "reading" | "preview" | "done"

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error("file_read_failed"))
    reader.onload = () => resolve(String(reader.result))
    reader.readAsDataURL(file)
  })
}

const FIELD_LABEL: Record<string, string> = {
  name: "Name", email: "Email", company: "Company", address: "Address", notes: "Notes",
}

export function ContactImportSheet({ ctx, onClose }: { ctx: CrmCtx; onClose: () => void }) {
  const [phase, setPhase] = useState<Phase>("pick")
  const [error, setError] = useState("")
  const [fileName, setFileName] = useState("")
  // El indicador de lista que Miguel elige ANTES de subir (orden
  // 2026-12-08 12:51 EST, etiquetas exactas): decide a qué
  // grupo/lista va cada cliente de esta subida. Sin elección no se
  // lee el documento.
  const [listTag, setListTag] = useState("")
  const [items, setItems] = useState<ImportPlanItem[]>([])
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [applied, setApplied] = useState("")
  // §188: sincronizar la libreta DEL TELÉFONO y GUARDARLA en
  // Copiloto (nube): si Miguel cambia de teléfono, sigue ahí.
  const [fromPhone, setFromPhone] = useState(false)
  const pickerAvailable = typeof navigator !== "undefined" &&
    "contacts" in navigator && typeof (navigator as { contacts?: { select?: unknown } }).contacts?.select === "function"

  const counts = useMemo(() => ({
    read: items.length,
    updates: items.filter((i) => i.action === "update").length,
    news: items.filter((i) => i.action === "create-linked" || i.action === "create-new").length,
    skips: items.filter((i) => i.action === "skip").length,
  }), [items])

  async function extract(file: File): Promise<ExtractedContact[]> {
    const name = file.name.toLowerCase()
    if (name.endsWith(".vcf") || file.type === "text/vcard" || file.type === "text/x-vcard") {
      return parseVCardContacts(await file.text())
    }
    if (name.endsWith(".csv") || file.type === "text/csv" || file.type === "text/plain") {
      return parseContactsCsv(await file.text())
    }
    const data = await readAsDataUrl(file)
    const kind = name.endsWith(".xlsx") ? "xlsx" : "doc"
    const res = await fetch("/api/crm/contact-import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, mimeType: file.type, data }),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body.error || "extract_failed")
    return Array.isArray(body.contacts) ? (body.contacts as ExtractedContact[]) : []
  }

  async function onFile(file: File | null) {
    if (!file) return
    setError("")
    setFileName(file.name)
    setPhase("reading")
    const isVcf = file.name.toLowerCase().endsWith(".vcf")
    try {
      const contacts = await extract(file)
      if (!contacts.length) {
        setError(tx("No contacts could be read from that document. Check that it lists names with phone numbers."))
        setPhase("pick")
        return
      }
      showPlan(contacts, isVcf)
      setPhase("preview")
    } catch {
      setError(tx("The document could not be read. Check the file and your connection, then try again."))
      setPhase("pick")
    }
  }

  // Vista previa común. Contactos del teléfono: marcados de
  // entrada los que completan una ficha o tienen mensajes
  // esperando (esos nombres salen en la bandeja); el resto de la
  // libreta se guarda también si Miguel toca «Save ALL».
  function showPlan(contacts: ExtractedContact[], phoneSync: boolean) {
    const plan = planContactImport(contacts, ctx.clients, ctx.messages, phoneSync ? "" : listTag)
    setFromPhone(phoneSync)
    setItems(plan)
    setChecked(new Set(plan.map((it, i) =>
      it.action === "skip" || (phoneSync && it.action === "create-new") ? -1 : i,
    ).filter((i) => i >= 0)))
  }

  async function syncFromPhone() {
    setError("")
    try {
      const nav = navigator as unknown as {
        contacts: { select: (props: string[], opts: { multiple: boolean }) => Promise<{ name?: string[]; tel?: string[]; email?: string[] }[]> }
      }
      const picked = await nav.contacts.select(["name", "tel", "email"], { multiple: true })
      const contacts = pickerContactsToExtracted(picked)
      if (!contacts.length) {
        setError(tx("No contacts were chosen. Tap Sync phone contacts and choose your people."))
        return
      }
      setFileName(tx("Phone contacts"))
      showPlan(contacts, true)
      setPhase("preview")
    } catch {
      setError(tx("The phone contacts could not be read. Allow access when the phone asks, then try again."))
    }
  }

  function apply() {
    let updated = 0
    let created = 0
    items.forEach((item, i) => {
      if (!checked.has(i) || item.action === "skip") return
      if (item.action === "update") {
        const client = ctx.clients.find((c) => c.id === item.clientId)
        if (!client) return
        const next: Client = { ...client }
        for (const fill of item.fills) next[fill.field] = fill.value
        if (item.appliesTag) next.listTag = item.listTag
        ctx.saveClient(next)
        ctx.mergeClientHistory(next)
        updated++
      } else {
        const c: Client = {
          ...emptyClient(),
          name: item.contact.name || item.contact.phone,
          phone: item.contact.phone,
          email: item.contact.email,
          company: item.contact.company,
          address: item.contact.address,
          source: "Other",
          // §191: gente de la libreta no es cliente hasta que
          // Miguel la clasifique.
          personCategory: "unclassified" as const,
          notes: item.contact.notes ? item.contact.notes + "\n[Copiloto category: unclassified]" : "[Copiloto category: unclassified]",
          laneLabel: item.laneHint,
          listTag: item.listTag,
        }
        ctx.saveClient(c)
        ctx.mergeClientHistory(c)
        created++
      }
    })
    setApplied(`${updated} ${tx("files completed")} · ${created} ${tx("new files created")} — ${tx("saved in Copiloto. They stay even if you change phones, and both phones show the same.")}`)
    setPhase("done")
    ctx.toast(tx("Contact import applied."))
  }

  return (
    <div className="sheetwrap">
      <div className="sheet">
        <div className="sheet-h">
          <b>{tx("Import contacts")}</b>
          <button type="button" className="x" aria-label={tx("Close")} onClick={onClose}>✕</button>
        </div>
        <p style={{ fontSize: 12.5, color: "var(--muted)" }}>
          {tx("Upload your client list (Excel, CSV, PDF or a photo of it). Each contact is matched by phone number: an existing file is completed, a new one is proposed. Nothing is applied until you confirm the preview. Social Security numbers are never imported.")}
        </p>

        {phase === "pick" && (
          <>
            <div className="notebox" style={{ marginTop: 4 }}>
              <b>{tx("Sync my phone contacts")}</b>
              <div style={{ fontSize: 12.5, marginTop: 4 }}>
                {tx("Your people's names are matched by phone number and SAVED in Copiloto — they stay even if you change phones, and your iPhone and Samsung show the same. Nothing is sent to anyone.")}
              </div>
              {pickerAvailable ? (
                <button type="button" className="btn primary" style={{ marginTop: 8 }} onClick={() => void syncFromPhone()}>
                  📇 {tx("Sync phone contacts")}
                </button>
              ) : (
                <div style={{ fontSize: 12.5, marginTop: 6 }}>
                  {tx("On this iPhone: open Contacts, tap Lists, press and hold a list, Export, then choose that .vcf file below. On your Samsung, this same screen opens your contacts with one tap.")}
                </div>
              )}
              <div className="fld" style={{ marginTop: 8 }}>
                <label>{tx("Phone contacts file (.vcf)")}</label>
                <input
                  type="file"
                  accept=".vcf,text/vcard,text/x-vcard"
                  onChange={(e) => { void onFile(e.currentTarget.files?.[0] ?? null); e.currentTarget.value = "" }}
                />
              </div>
            </div>
            <div className="fld">
              <label>{tx("This list belongs to")}</label>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {CLIENT_LIST_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className={listTag === tag ? "btn primary" : "btn"}
                    onClick={() => setListTag(tag)}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
            <div className="fld">
              <label>{tx("Document")}</label>
              <input
                type="file"
                disabled={!listTag}
                accept=".csv,.xlsx,.pdf,image/jpeg,image/png,image/webp,text/csv"
                onChange={(e) => { void onFile(e.target.files?.[0] ?? null); e.currentTarget.value = "" }}
              />
              {!listTag && <div style={{ fontSize: 12, color: "var(--muted)" }}>{tx("Choose the list first — every client in this upload goes to that list.")}</div>}
            </div>
            {!ctx.signedIn && <p style={{ fontSize: 12, color: "var(--muted)" }}>{tx("Sign in is required to read Excel, PDF or photo documents.")}</p>}
          </>
        )}

        {phase === "reading" && <p style={{ fontSize: 13 }}>{tx("Reading")} {fileName}…</p>}

        {phase === "preview" && (
          <>
            <div className="notebox" style={{ marginTop: 4 }}>
              {fromPhone
                ? <>{tx("Phone contacts")} · {counts.read} {tx("contacts read")} · {counts.updates} {tx("complete an existing file")} · {counts.news} {tx("new files proposed")} · {counts.skips} {tx("skipped")}. {tx("Only the contacts YOU check are saved, as CONTACTS to classify — nobody becomes a client from your phone book. Checked contacts stay saved in Copiloto even if you change phones.")}</>
                : <>{tx("List")}: <b>{listTag}</b> · {counts.read} {tx("contacts read")} · {counts.updates} {tx("complete an existing file")} · {counts.news} {tx("new files proposed")} · {counts.skips} {tx("skipped")}</>}
              {fromPhone && counts.news > 0 && (
                <div style={{ marginTop: 6 }}>
                  <button type="button" className="btn" onClick={() => setChecked(new Set(items.map((it, i) => (it.action === "skip" ? -1 : i)).filter((i) => i >= 0)))}>
                    {tx("Select all (only if you want everyone)")}
                  </button>
                </div>
              )}
            </div>
            {items.map((item, i) => (
              <div key={i} style={{ borderTop: "1px solid var(--line)", padding: "8px 0" }}>
                <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13 }}>
                  <input
                    type="checkbox"
                    disabled={item.action === "skip"}
                    checked={checked.has(i)}
                    onChange={(e) => setChecked((prev) => { const next = new Set(prev); if (e.target.checked) next.add(i); else next.delete(i); return next })}
                  />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <b>{item.contact.name || item.contact.phone || "—"}</b> · {item.contact.phone || "—"}
                    <br />
                    {item.action === "update" && <span className="chip">{tx("COMPLETES FILE")}: {item.clientName}</span>}
                    {item.action === "create-linked" && <span className="chip">{tx("NEW FILE")} · {item.messageCount} {tx("messages waiting")}</span>}
                    {item.action === "create-new" && <span className="chip">{tx("NEW FILE")}</span>}
                    {item.action === "skip" && (
                      <span style={{ color: "var(--muted)" }}>
                        {item.reason === "no_phone" ? tx("Skipped — no phone number to match.") : tx("Skipped — the file already has this data.")}
                      </span>
                    )}
                    {item.action !== "skip" && item.fills.length > 0 && (
                      <span style={{ display: "block", color: "var(--muted)", fontSize: 12 }}>
                        {tx("Adds")}: {item.fills.map((f) => `${tx(FIELD_LABEL[f.field])}: ${f.value}`).join(" · ")}
                      </span>
                    )}
                    {item.action !== "skip" && item.appliesTag && (
                      <span style={{ display: "block", color: "var(--muted)", fontSize: 12 }}>
                        {tx("List")}: {item.listTag}
                      </span>
                    )}
                  </span>
                </label>
              </div>
            ))}
            <div className="sheet-actions">
              <button type="button" className="btn" onClick={onClose}>{tx("Cancel")}</button>
              <button type="button" className="btn primary" disabled={checked.size === 0} onClick={apply}>
                {tx("APPLY IMPORT")} ({checked.size})
              </button>
            </div>
          </>
        )}

        {phase === "done" && (
          <>
            <div className="notebox" style={{ marginTop: 4 }}>{tx("Done")}: {applied}.</div>
            <div className="sheet-actions">
              <button type="button" className="btn primary" onClick={onClose}>{tx("Close")}</button>
            </div>
          </>
        )}

        {error && <div className="err">{error}</div>}
      </div>
    </div>
  )
}
