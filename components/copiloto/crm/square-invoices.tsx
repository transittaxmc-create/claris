"use client"

import { useCallback, useEffect, useState } from "react"
import { tx } from "./i18n"
import type { Client, CRMReservation } from "./types"

type SquareInvoiceRow = {
  id: string
  status: string
  title: string
  invoiceNumber: string
  publicUrl: string | null
  dueDate: string | null
  deliveryMethod: string | null
  scheduledAt: string | null
  createdAt: string | null
  updatedAt: string | null
}

export function SquareInvoicesPanel({ signedIn, reservations, clients }: { signedIn: boolean; reservations: CRMReservation[]; clients: Client[] }) {
  const [invoices, setInvoices] = useState<SquareInvoiceRow[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [loaded, setLoaded] = useState(false)
  const [selectedReservationId, setSelectedReservationId] = useState("")
  const [creatingDraft, setCreatingDraft] = useState(false)
  const [draftMessage, setDraftMessage] = useState("")
  const [draftError, setDraftError] = useState("")
  const [checkedAt, setCheckedAt] = useState("")
  const eligibleReservations = reservations.filter((r) => r.status === "Completed" && !r.paid && !!r.clientId)

  const load = useCallback(async (nextCursor?: string, append = false) => {
    if (!signedIn) return
    setBusy(true)
    setError("")
    // Señal visible SIEMPRE (lote CRM 2026-12-05): el Refresh anterior
    // parecía muerto — sin hora de chequeo ni resultado en pantalla, y
    // una petición colgada no devolvía nunca el botón. Ahora: la
    // petición se corta a los 20 s con error visible en el panel, el
    // botón dice "Refreshing…" mientras trabaja y al terminar queda la
    // hora del chequeo con el conteo. Un fallo vive SOLO en esta
    // tarjeta: jamás desmonta el resto de CHARGES.
    const control = new AbortController()
    const timer = setTimeout(() => control.abort(), 20000)
    try {
      const query = nextCursor ? "?cursor=" + encodeURIComponent(nextCursor) : ""
      const response = await fetch("/api/square/invoices" + query, { cache: "no-store", signal: control.signal })
      const result = await response.json() as {
        ok?: boolean
        error?: string
        invoices?: SquareInvoiceRow[]
        nextCursor?: string | null
      }
      if (!response.ok || !result.ok) {
        const message = result.error === "square_not_connected"
          ? "Connect Square Sandbox in Settings first."
          : result.error === "square_invoice_scope_required"
            ? "Reconnect Square Sandbox and approve invoice read permission."
            : "Square invoices could not be loaded."
        throw new Error(message)
      }
      // Filas sin id válido se descartan: un dato roto del proveedor
      // no puede tumbar el render de toda la pestaña CHARGES.
      const rows = (result.invoices || []).filter((row) => row && typeof row.id === "string" && row.id)
      setInvoices((current) => append ? [...current, ...rows] : rows)
      setCursor(result.nextCursor || null)
      setLoaded(true)
    } catch (err) {
      setError(err instanceof Error && err.name === "AbortError" ? "Square did not answer in 20 seconds. Try Refresh again." : err instanceof Error ? err.message : "Square invoices could not be loaded.")
    } finally {
      clearTimeout(timer)
      setBusy(false)
      setCheckedAt(new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" }))
    }
  }, [signedIn])

  useEffect(() => { void load() }, [load])

  const createDraft = async () => {
    if (!selectedReservationId || creatingDraft) return
    setCreatingDraft(true)
    setDraftMessage("")
    setDraftError("")
    try {
      const response = await fetch("/api/square/invoices/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId: selectedReservationId }),
        cache: "no-store",
      })
      const result = await response.json() as { ok?: boolean; error?: string; invoiceId?: string; status?: string; replayed?: boolean }
      if (!response.ok || !result.ok) {
        const message = result.error === "square_customer_not_linked"
          ? "Sync this client with Square before creating an invoice."
          : result.error === "square_invoice_write_scopes_required"
            ? "Reconnect Square Sandbox and approve Orders and Invoices write permissions."
            : result.error === "reservation_already_paid"
              ? "This reservation is already paid; no invoice draft was created."
              : result.error === "reservation_has_square_payment" || result.error === "reservation_billing_mode_conflict"
                ? "This reservation already has a Square payment or invoice attempt. Do not create a second billing route."
                : result.error === "reservation_not_completed"
                  ? "Only completed reservations can be invoiced."
                  : "Square could not create the invoice draft. You can safely retry."
        throw new Error(message)
      }
      setDraftMessage("Draft saved in Square Sandbox. It has not been published or sent.")
      await load()
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : "Invoice draft creation failed.")
    } finally {
      setCreatingDraft(false)
    }
  }

  return (
    <div className="card" style={{ marginTop: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div className="lab" style={{ margin: 0, flex: 1 }}>▤ {tx("SQUARE SANDBOX INVOICES")}</div>
        <button type="button" className="btn" disabled={!signedIn || busy} onClick={() => void load()}>
          {busy ? tx("Refreshing…") : tx("Refresh")}
        </button>
      </div>
      {!signedIn && <div className="notebox">{tx("Sign in to the CRM cloud to view Square invoices.")}</div>}
      {busy && <div className="notebox">{tx("Loading Square invoices…")}</div>}
      {error && <div className="err">{tx(error)}</div>}
      {!busy && checkedAt && (
        <div className="row-s" style={{ marginTop: 6 }}>
          {tx("Last checked")} {checkedAt}{loaded ? ` · ${invoices.length} ${tx("invoices")}` : ""}
        </div>
      )}
      <div style={{ borderTop: "1px solid var(--line, #ddd)", marginTop: 12, paddingTop: 12 }}>
        <div className="lab" style={{ marginBottom: 8 }}>{tx("CREATE A DRAFT INVOICE")}</div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <select
            value={selectedReservationId}
            onChange={(event) => setSelectedReservationId(event.target.value)}
            disabled={!signedIn || creatingDraft || eligibleReservations.length === 0}
            className="input"
            style={{ flex: "1 1 220px", minWidth: 0 }}
          >
            <option value="">{tx("Select a completed, unpaid reservation")}</option>
            {eligibleReservations.map((reservation) => {
              const client = clients.find((item) => item.id === reservation.clientId)
              return <option key={reservation.id} value={reservation.id}>{reservation.serviceDate || "—"} · {reservation.passengerName || client?.name || tx("Client")} · {reservation.id.slice(0, 8)}</option>
            })}
          </select>
          <button type="button" className="btn primary" disabled={!signedIn || !selectedReservationId || creatingDraft} onClick={() => void createDraft()}>
            {creatingDraft ? tx("Creating draft…") : tx("Create draft")}
          </button>
        </div>
        <div className="row-s" style={{ marginTop: 6 }}>{tx("Creates a Square order and an unpublished invoice. Nothing is emailed, texted, charged, or published.")}</div>
        {draftMessage && <div className="notebox">{tx(draftMessage)}</div>}
        {draftError && <div className="err">{tx(draftError)}</div>}
        {eligibleReservations.length === 0 && <div className="empty">{tx("No completed unpaid reservations are available for invoicing.")}</div>}
      </div>
      {loaded && !busy && invoices.length === 0 && !error && (
        <div className="empty">{tx("No Square Sandbox invoices were found.")}</div>
      )}
      {invoices.map((invoice) => (
        <div key={invoice.id} className="row" style={{ alignItems: "flex-start", gap: 10 }}>
          <div className="row-main">
            <span className="row-t">{invoice.title || tx("Square invoice")}</span>
            <span className="row-s">
              {invoice.invoiceNumber ? tx("Invoice") + " #" + invoice.invoiceNumber + " · " : ""}
              {tx("Status")}: {tx(invoice.status)}
              {invoice.dueDate ? " · " + tx("Due") + " " + invoice.dueDate : ""}
              {invoice.deliveryMethod ? " · " + tx("Delivery method") + " " + invoice.deliveryMethod : ""}
            </span>
            <span className="row-s" style={{ fontSize: 10 }}>{invoice.id}</span>
        {invoice.publicUrl && <a className="row-s" href={invoice.publicUrl} target="_blank" rel="noopener noreferrer">{tx("Open Square invoice page")}</a>}
            {invoice.publicUrl && (
              <a className="btn" href={invoice.publicUrl} target="_blank" rel="noreferrer" style={{ display: "inline-flex", marginTop: 6 }}>
                {tx("Open Square invoice page")}
              </a>
            )}
          </div>
          <span className="stchip">{tx(invoice.status)}</span>
        </div>
      ))}
      {cursor && !busy && (
        <button type="button" className="btn" style={{ width: "100%", marginTop: 8 }} onClick={() => void load(cursor, true)}>
          {tx("Load more invoices")}
        </button>
      )}
    </div>
  )
}
