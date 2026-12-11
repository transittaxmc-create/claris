"use client"

/**
 * CLIENTES del CRM nuevo — puerto de la vista del prototipo:
 * una ficha por cliente (nunca una por llamada), número de cuenta
 * ACT-0-### SOLO en la ficha y asignado a mano por Miguel con su
 * botón (regla refinada 2026-11-28: aceptar un mensaje crea la ficha
 * SIN número), VALOR DEL CLIENTE calculado de SUS reservas, tarifa
 * preferencial ("preferential rate" — jamás "trato especial"; el
 * motivo es interno y no sale en ningún mensaje) y lugares frecuentes
 * nacidos de su historial.
 */
import { useMemo, useState } from "react"
import type { CrmCtx } from "./ctx"
import { fmtDateTime, fmtPickupTime, frequentPlaces, initials, money, normalizeAccount, phoneKey } from "./helpers"
import { tx } from "./i18n"
import { RequestDocsButton } from "./request-docs"
import { NavLogos } from "./logos"
import { CrmPhotosBlock } from "./photos-block"
import { CLIENT_LIST_TAGS, CLIENT_SOURCES, CLIENT_STATUSES, emptyClient, type Client, type ClientStatus } from "./types"
import { ContactImportSheet } from "./contact-import"
import {
  PERSON_CATEGORIES, PERSON_CATEGORY_FILTER_LABEL, categoryCounts, effectiveCategory,
  notesWithoutCategory, peopleInCategory, withCategory, type PersonCategory,
} from "@/lib/crm/person-category"
import { CategoryChip, CategorySelector } from "./person-category-ui"

export function clientValue(ctx: CrmCtx, clientId: string): { trips: number; value: number } {
  const rs = ctx.reservations.filter((r) => r.clientId === clientId && r.status === "Completed")
  return { trips: rs.length, value: rs.reduce((s, r) => s + (Number(r.fare) || 0) + (Number(r.tolls) || 0), 0) }
}

const LANE_LABEL: Record<string, string> = { transport: "Transport", taxes: "Taxes", both: "Transport + Taxes" }

export function ClientesTab({ ctx }: { ctx: CrmCtx }) {
  const [importOpen, setImportOpen] = useState(false)
  // §191: la lista abre en CLIENTS — familia/amigos/hermanos/
  // business/por clasificar viven en su filtro, no entre clientes.
  const [cat, setCat] = useState<PersonCategory>("client")
  // §191 refinamiento (13:06): CLIENTES y CONTACTOS son listados
  // SEPARADOS. Nadie es cliente por estar en la libreta ni por
  // escribir: Miguel elige desde el mensaje.
  const mode: "clients" | "contacts" = cat === "client" ? "clients" : "contacts"
  const contactCats = PERSON_CATEGORIES.filter((c) => c !== "client")
  const contactsTotal = contactCats.reduce((n, c) => n + categoryCounts(ctx.clients)[c], 0)
  const q = ctx.ui.clientQuery.trim().toLowerCase()
  const f = ctx.ui.clientFilter
  const inCat = peopleInCategory(ctx.clients, cat)
  const catCounts = categoryCounts(ctx.clients)
  const list = inCat
    .filter((c) => f === "All" || c.status === f)
    .filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        (c.company || "").toLowerCase().includes(q) ||
        (c.phone || "").includes(q) ||
        (c.accountNumber || "").toLowerCase().includes(q) ||
        (c.listTag || "").toLowerCase().includes(q),
    )
    .sort((a, b) => a.name.localeCompare(b.name))
  const counts = (s: string) => (s === "All" ? inCat.length : inCat.filter((c) => c.status === s).length)
  const gps = ctx.gps.lat != null && ctx.gps.lng != null ? { lat: ctx.gps.lat, lng: ctx.gps.lng } : null
  void gps
  return (
    <>
      <div style={{ display: "flex", gap: 8 }}>
        <div className="searchbar" style={{ flex: 1 }}>
          <input
            placeholder={tx("Search name, phone or account…")}
            value={ctx.ui.clientQuery}
            onChange={(e) => ctx.patchUi({ clientQuery: e.target.value })}
          />
        </div>
        <button type="button" className="btn" onClick={() => setImportOpen(true)}>
          ⇪ {tx("IMPORT")}
        </button>
        <button type="button" className="btn primary" onClick={() => ctx.patchUi({ clientForm: "new" })}>
          + {tx("NEW")}
        </button>
      </div>
      {importOpen && <ContactImportSheet ctx={ctx} onClose={() => setImportOpen(false)} />}
      <div className="fchips">
        <button type="button" className={mode === "clients" ? "on" : ""} onClick={() => setCat("client")}>
          {tx("CLIENTS")} · {catCounts.client}
        </button>
        <button type="button" className={mode === "contacts" ? "on" : ""} onClick={() => setCat("unclassified")}>
          {tx("CONTACTS")} · {contactsTotal}
        </button>
      </div>
      {mode === "contacts" && (
        <div className="fchips">
          {contactCats.map((c) => (
            <button key={c} type="button" className={cat === c ? "on" : ""} onClick={() => setCat(c)}>
              {tx(PERSON_CATEGORY_FILTER_LABEL[c])} · {catCounts[c]}
            </button>
          ))}
        </div>
      )}
      <div className="fchips">
        {["All", ...CLIENT_STATUSES].map((s) => (
          <button key={s} type="button" className={f === s ? "on" : ""} onClick={() => ctx.patchUi({ clientFilter: s })}>
            {tx(s)} · {counts(s)}
          </button>
        ))}
      </div>
      {list.length === 0 && <div className="empty">{cat === "client" ? tx("No clients match.") : tx("Nobody in this group yet. Classify people from their file or from a message.")}</div>}
      {list.map((c) => {
        const v = clientValue(ctx, c.id)
        return (
          <button key={c.id} type="button" className="row" onClick={() => ctx.patchUi({ clientSel: c.id, retTab: "clients" })}>
            <span className="avatar">{initials(c.name)}</span>
            <span className="row-main">
              <span className="row-t">
                {c.name}
                {c.vip ? " ⭐" : ""}
              </span>
              <span className="row-s">
                {c.accountNumber || tx("No account number")} · {c.phone || "—"}
              </span>
              {effectiveCategory(c) === "client" ? (
                <span className="row-s">
                  {tx("Client value")} {money(v.value)} · {v.trips} {tx("trips")}
                </span>
              ) : (
                <span className="row-s">{tx("Not a client — record saved in Copiloto")}</span>
              )}
            </span>
            <span style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-end" }}>
              <CategoryChip category={effectiveCategory(c)} />
              <span className={"stchip st-" + c.status}>{tx(c.status)}</span>
              <span className="chip">{tx(LANE_LABEL[c.laneLabel] || "Transport")}</span>
              {c.listTag && <span className="chip">{c.listTag}</span>}
            </span>
          </button>
        )
      })}
    </>
  )
}

export function ClientDetail({ ctx, id }: { ctx: CrmCtx; id: string }) {
  const c = ctx.clients.find((x) => x.id === id)
  if (!c) {
    return (
      <>
        <button type="button" className="btn" onClick={() => ctx.patchUi({ clientSel: null })}>
          ‹ {tx("Back")}
        </button>
        <div className="empty">{tx("This client no longer exists.")}</div>
      </>
    )
  }
  const v = clientValue(ctx, c.id)
  const category = effectiveCategory(c)
  const isClient = category === "client"
  const places = frequentPlaces(ctx.reservations, c.id)
  const res = ctx.reservations
    .filter((r) => r.clientId === c.id)
    .sort((a, b) => (b.serviceDate || "").localeCompare(a.serviceDate || ""))
  const msgs = ctx.messages
    .filter((m) => m.clientId === c.id)
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""))
  const gps = ctx.gps.lat != null && ctx.gps.lng != null ? { lat: ctx.gps.lat, lng: ctx.gps.lng } : null
  const telHref = "tel:" + (c.phone || "").replace(/[^+\d]/g, "")
  const waHref = "https://wa.me/" + (c.phone || "").replace(/\D/g, "")

  return (
    <>
      {/* Ítem 4 (2026-11-30): salida SIEMPRE visible — además del
          botón de volver, la X de cierre estándar de las hojas,
          con la misma acción. Ninguna vista queda sin salida. */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <button type="button" className="btn" style={{ width: "auto" }} onClick={() => ctx.patchUi({ clientSel: null })}>
          ‹ {tx("Clients")}
        </button>
        <button type="button" className="x" aria-label={tx("Close")} onClick={() => ctx.patchUi({ clientSel: null })}>✕</button>
      </div>
      <div className="card" style={{ marginTop: 10 }}>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <span className="avatar" style={{ width: 52, height: 52, fontSize: 19 }}>{initials(c.name)}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ font: "700 20px var(--cond)", letterSpacing: ".02em" }}>
              {c.name}
              {c.vip ? " ⭐" : ""}
            </div>
            <div style={{ color: "var(--muted)", fontSize: 13, fontWeight: 600 }}>
              {isClient ? <>{tx("Client value")} <b>{money(v.value)}</b> · {v.trips} {tx("trips")}</> : tx("Not a client — record saved in Copiloto")}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
          {!isClient ? <CategoryChip category={category} /> : c.accountNumber ? (
            <span className="chip">{c.accountNumber}</span>
          ) : (
            <>
              <button type="button" className="btn" onClick={() => ctx.assignAccountNumber(c.id)}>
                {tx("Assign account number")}
              </button>
              <span style={{ alignSelf: "center", color: "var(--muted)", fontSize: 12.5 }}>
                {tx("No account number yet — it is assigned only when you tap the button (a phone number must be on file).")}
              </span>
            </>
          )}
          <span className="chip">{tx(LANE_LABEL[c.laneLabel] || "Transport")}</span>
          {c.listTag && <span className="chip">{c.listTag}</span>}
          {c.vip && <span className="chip">⭐ VIP</span>}
        </div>
        <CategorySelector value={category} onPick={(cat) => { ctx.saveClient(withCategory(c, cat)); ctx.toast(tx("Saved in Copiloto.")) }} />
        <div className="fld">
          <label>{tx("Status")}</label>
          <select
            value={c.status}
            onChange={(e) => ctx.saveClient({ ...c, status: e.target.value as ClientStatus })}
          >
            {CLIENT_STATUSES.map((s) => (
              <option key={s} value={s}>{tx(s)}</option>
            ))}
          </select>
        </div>
        {c.company && <div className="kv"><span>{tx("Company")}</span><b>{c.company}</b></div>}
        {c.phone && (
          <div className="kv">
            <span>{tx("Phone")}</span>
            <b>
              <a href={telHref}>{c.phone}</a>{" "}
              <a href={waHref} target="_blank" rel="noreferrer">· WhatsApp</a>
            </b>
          </div>
        )}
        {c.email && <div className="kv"><span>{tx("Email")}</span><b>{c.email}</b></div>}
        {isClient && (
        <div style={{ marginTop: 10 }}>
          <button type="button" className="btn" onClick={() => {
            // §186 paquete cliente para el programa de taxes que
            // Miguel nombre: datos de ficha + lista de documentos.
            const pkg = { client: { name: c.name, phone: c.phone, email: c.email, address: c.address, accountNumber: c.accountNumber, lane: c.laneLabel },
              messages: msgs.map((m) => ({ at: m.createdAt, direction: m.direction, body: m.body, media: (m.media || []).map((x: any) => x.filename || x.type) })),
              exportedAt: new Date().toISOString() }
            const a = document.createElement("a")
            a.href = URL.createObjectURL(new Blob([JSON.stringify(pkg, null, 2)], { type: "application/json" }))
            a.download = "client-package-" + (c.accountNumber || c.phone || c.id) + ".json"; a.click()
            ctx.saveClient({ ...c, notes: [c.notes, "Client package downloaded " + new Date().toISOString()].filter(Boolean).join("\n") })
          }}>⬇ {tx("Download client package")}</button>
          <RequestDocsButton clientId={c.id} clientName={c.name} phone={c.phone} email={c.email}
            onRecord={(note) => ctx.saveClient({ ...c, notes: [c.notes, note].filter(Boolean).join("\n") })} />
        </div>
        )}
        {/* §125: el campo Social EXISTE en la ficha (orden de
            Miguel, 2026-12-08) y queda vacío — el dato no se pone
            por ahora y la importación nunca lo trae. */}
        <div className="kv"><span>{tx("Social Security")}</span><b>{c.ssn || "—"}</b></div>
        {c.address && (
          <>
            <div className="kv"><span>{tx("Home address")}</span><b>{c.address}</b></div>
            <NavLogos address={c.address} gps={gps} />
          </>
        )}
        {c.source && <div className="kv"><span>{tx("Source")}</span><b>{tx(c.source)}</b></div>}
        {(c as Client & { referredBy?: string }).referredBy && (
          <div className="kv"><span>{tx("Referred by")}</span><b>{(c as Client & { referredBy?: string }).referredBy}</b></div>
        )}
        {c.nextContact && <div className="kv"><span>{tx("Next contact")}</span><b>{c.nextContact}</b></div>}
        {notesWithoutCategory(c.notes) && <div className="notebox" style={{ margin: "6px 0 0", whiteSpace: "pre-wrap" }}>{notesWithoutCategory(c.notes)}</div>}
      </div>

      {isClient && (
      <div className="card">
        <div className="lab" style={{ marginTop: 0 }}>🎖️ {tx("PREFERENTIAL RATE")}</div>
        {c.specialFare ? (
          <>
            <div style={{ font: "700 17px var(--cond)" }}>{c.specialFare}</div>
            {c.fareReason && <div style={{ marginTop: 2, color: "var(--muted)", fontSize: 13 }}>{tx("Internal reason:")} {c.fareReason}</div>}
            <div style={{ marginTop: 4, color: "var(--muted)", fontSize: 13 }}>
              {tx("This client's quotes use this rate. The reason never appears in messages to the client.")}
            </div>
          </>
        ) : (
          <div style={{ color: "var(--muted)", fontSize: 13 }}>{tx("No preferential rate — quotes use the standard formula + market.")}</div>
        )}
      </div>
      )}

      {places.length > 0 && (
        <div className="card">
          <div className="lab" style={{ marginTop: 0 }}>{tx("FREQUENT PLACES")}</div>
          <div className="placechips">
            {places.map((p) => (
              <button key={p} type="button" onClick={() => ctx.openReservationForm({ clientId: c.id, prefill: { pickupAddress: p } })}>
                {p}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <div className="lab" style={{ marginTop: 0 }}>{tx("PHOTOS")}</div>
        <CrmPhotosBlock photos={c.photos} kind="clients" recordId={c.id} userId={ctx.ownerId} onChange={(photos) => ctx.saveClient({ ...c, photos })} />
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {isClient && (
          <button type="button" className="btn primary" onClick={() => ctx.openReservationForm({ clientId: c.id })}>
            + {tx("NEW RESERVATION")}
          </button>
        )}
        <button type="button" className="btn" onClick={() => ctx.patchUi({ clientForm: c.id })}>
          {tx("Edit")}
        </button>
        <button
          type="button"
          className="btn danger"
          onClick={() => {
            if (window.confirm(tx("Delete this file? Their reservations and messages stay, unlinked."))) {
              ctx.removeClient(c.id)
              ctx.patchUi({ clientSel: null })
            }
          }}
        >
          {tx("Delete")}
        </button>
      </div>

      <p className="lab" style={{ margin: "16px 0 6px", fontSize: 13 }}>{tx("RESERVATIONS")}</p>
      {res.length === 0 && <div className="empty">{tx("No reservations yet.")}</div>}
      {res.map((r) => (
        <button key={r.id} type="button" className="row" onClick={() => ctx.openReservation(r.id, "clients")}>
          <span className="row-main">
            <span className="row-t">{r.serviceDate} · {fmtPickupTime(r.pickupTime)}</span>
            <span className="row-s">{r.pickupAddress || "—"} → {r.dropoffAddress || "—"}</span>
          </span>
          <span className="chip">{tx(r.status)}</span>
        </button>
      ))}

      <p className="lab" style={{ margin: "16px 0 6px", fontSize: 13 }}>{tx("MESSAGE HISTORY")}</p>
      {msgs.length === 0 && <div className="empty">{tx("No messages yet.")}</div>}
      {msgs.map((m) => (
        <button key={m.id} type="button" className="row" onClick={() => ctx.openMessage(m.id)}>
          <span className="row-main">
            <span className="row-t">{m.direction === "outbound" ? "→ " : ""}{(m.body || "").slice(0, 70) || "—"}</span>
            <span className="row-s">{fmtDateTime(m.createdAt, ctx.lang === "es" ? "es-ES" : "en-US")} · {tx(m.status === "discarded" ? "Archived" : m.status)}</span>
          </span>
          {/* Ignorado (B): salió de la bandeja, pero su registro
              queda AQUÍ, en el historial del cliente, etiquetado. */}
          {m.status === "discarded" && <span className="stchip st-discarded">{tx("ARCHIVED")}</span>}
          {m.needsFollowUp && <span className="flagchip">📌</span>}
        </button>
      ))}
    </>
  )
}

/** Formulario de cliente (hoja): sale sin guardar con X/Cancel. */
export function ClientFormSheet({ ctx }: { ctx: CrmCtx }) {
  const editing = ctx.ui.clientForm && ctx.ui.clientForm !== "new" ? ctx.clients.find((c) => c.id === ctx.ui.clientForm) : undefined
  const [draft, setDraft] = useState<Client>(() => (editing ? { ...editing } : emptyClient()))
  // referredBy: campo nuevo del tipo Client (cadena de referidos) —
  // estado local para compilar igual lo agregue el tipo o no.
  const [referredBy, setReferredBy] = useState(() => (editing as (Client & { referredBy?: string }) | undefined)?.referredBy || "")
  const [dupId, setDupId] = useState("")
  const [error, setError] = useState("")
  const set = (p: Partial<Client>) => setDraft((d) => ({ ...d, ...p }))
  const close = () => ctx.patchUi({ clientForm: null })

  function save() {
    if (!draft.name.trim()) {
      setError(tx("The name is required."))
      return
    }
    const acct = normalizeAccount(draft.accountNumber)
    if (acct && ctx.clients.some((c) => c.id !== draft.id && normalizeAccount(c.accountNumber) === acct)) {
      setError(tx("That account number is already used by another client."))
      return
    }
    // P2-14: el mismo anti-duplicado por teléfono de findOrCreateClient,
    // también al guardar a mano — avisa y enlaza a la ficha existente
    // en vez de crear una gemela.
    const phone = draft.phone.trim()
    if (phone) {
      const dup = ctx.clients.find((c) => c.id !== draft.id && c.phone && phoneKey(c.phone) === phoneKey(phone))
      if (dup) {
        setDupId(dup.id)
        setError(tx("A client file with this phone already exists:") + " " + dup.name + ". " + tx("Open that file instead of creating a duplicate."))
        return
      }
    }
    setDupId("")
    const saved = withCategory(
      { ...draft, name: draft.name.trim(), accountNumber: acct, referredBy: referredBy.trim() } as Client,
      effectiveCategory(draft),
    )
    ctx.saveClient(saved)
    // Cuenta nueva creada a mano: su historial anterior (viajes y
    // mensajes sin dueño de esta persona) entra a su récord en el
    // mismo acto (decisión de Miguel, 2026-12-01 ~20:28 EST).
    if (!editing) ctx.mergeClientHistory(saved)
    close()
    ctx.toast(tx("Saved in Copiloto."))
  }

  return (
    <div className="sheetwrap">
      <div className="sheet">
        <div className="sheet-h">
          <b>{editing ? (effectiveCategory(draft) === "client" ? tx("Edit client") : tx("Edit person")) : tx("New client")}</b>
          <button type="button" className="x" aria-label={tx("Close")} onClick={close}>✕</button>
        </div>
        <CategorySelector value={effectiveCategory(draft)} onPick={(cat) => setDraft((d) => withCategory(d, cat))} />
        <div className="fld">
          <label>{tx("Name")} *</label>
          <input value={draft.name} onChange={(e) => set({ name: e.target.value })} />
        </div>
        <div className="grid2">
          <div className="fld">
            <label>{tx("Phone")}</label>
            <input inputMode="tel" value={draft.phone} onChange={(e) => set({ phone: e.target.value })} />
          </div>
          <div className="fld">
            <label>{tx("Email")}</label>
            <input type="email" value={draft.email} onChange={(e) => set({ email: e.target.value })} />
          </div>
        </div>
        <div className="fld">
          <label>{tx("Social Security (SSN)")}</label>
          <input value="" disabled placeholder="—" />
          <div style={{ fontSize: 12, color: "var(--muted)" }}>{tx("The field is on the file; the number is not collected for now, and imports never fill it.")}</div>
        </div>
        <div className="fld">
          <label>{tx("Company")}</label>
          <input value={draft.company} onChange={(e) => set({ company: e.target.value })} />
        </div>
        <div className="fld">
          <label>{tx("Home address")}</label>
          <input value={draft.address} onChange={(e) => set({ address: e.target.value })} />
        </div>
        <div className="grid2">
          <div className="fld">
            <label>{tx("Status")}</label>
            <select value={draft.status} onChange={(e) => set({ status: e.target.value as ClientStatus })}>
              {CLIENT_STATUSES.map((s) => (
                <option key={s} value={s}>{tx(s)}</option>
              ))}
            </select>
          </div>
          <div className="fld">
            <label>{tx("Source")}</label>
            <select value={draft.source} onChange={(e) => set({ source: e.target.value })}>
              {CLIENT_SOURCES.map((s) => (
                <option key={s} value={s}>{tx(s)}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="fld">
          <label>{tx("List")}</label>
          <select value={draft.listTag} onChange={(e) => set({ listTag: e.target.value })}>
            <option value="">—</option>
            {CLIENT_LIST_TAGS.map((tag) => (
              <option key={tag} value={tag}>{tag}</option>
            ))}
          </select>
        </div>
        <div className="grid2">
          <div className="fld">
            <label>{tx("Group (lane)")}</label>
            <select value={draft.laneLabel} onChange={(e) => set({ laneLabel: e.target.value as Client["laneLabel"] })}>
              <option value="transport">{tx("Transport")}</option>
              <option value="taxes">{tx("Taxes")}</option>
              <option value="both">{tx("Transport + Taxes")}</option>
            </select>
          </div>
          <div className="fld">
            <label>{tx("Account number (optional)")}</label>
            <input value={draft.accountNumber} onChange={(e) => set({ accountNumber: e.target.value })} placeholder="ACT-0-###" />
          </div>
        </div>
        <div className="notebox">{tx("Leave it empty: the number is assigned from the client file, with its button, when the client becomes recurring.")}</div>
        <div className="fld">
          <label>{tx("Referred by (who referred this client)")}</label>
          <input value={referredBy} onChange={(e) => setReferredBy(e.target.value)} placeholder={tx("E.g.: another client, a driver…")} />
        </div>
        <div className="fld">
          <label>🎖️ {tx("Preferential rate (e.g. $90 Manhattan / $55 JFK)")}</label>
          <input value={draft.specialFare} onChange={(e) => set({ specialFare: e.target.value })} />
        </div>
        <div className="fld">
          <label>{tx("Reason (internal — never sent to the client)")}</label>
          <input value={draft.fareReason} onChange={(e) => set({ fareReason: e.target.value })} />
        </div>
        <div className="grid2">
          <div className="fld">
            <label>{tx("Next contact")}</label>
            <input type="date" value={draft.nextContact} onChange={(e) => set({ nextContact: e.target.value })} />
          </div>
          <div className="fld">
            <label>⭐ VIP</label>
            <select value={draft.vip ? "1" : "0"} onChange={(e) => set({ vip: e.target.value === "1" })}>
              <option value="0">{tx("No")}</option>
              <option value="1">{tx("Yes")}</option>
            </select>
          </div>
        </div>
        <div className="fld">
          <label>{tx("Notes")}</label>
          <textarea rows={3} value={notesWithoutCategory(draft.notes)} onChange={(e) => set({ notes: e.target.value })} />
        </div>
        {error && <div className="err">{error}</div>}
        {dupId && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              close()
              ctx.patchUi({ clientSel: dupId, retTab: "clients" })
            }}
          >
            {tx("Open the existing file")}
          </button>
        )}
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={close}>{tx("Cancel")}</button>
          <button type="button" className="btn primary" onClick={save}>{tx("SAVE")}</button>
        </div>
      </div>
    </div>
  )
}

export function useClientName(ctx: CrmCtx) {
  return useMemo(() => {
    const map = new Map(ctx.clients.map((c) => [c.id, c.name]))
    return (id: string) => map.get(id) || "—"
  }, [ctx.clients])
}
