"use client"

import { useCallback, useEffect, useState } from "react"
import { tx } from "./i18n"

type SquareInvoiceRow = {
  id: string
  status: string
  title: string
  invoiceNumber: string
  publicUrl: string | null
  dueDate: string | null
  publicUrl: string | null
  deliveryMethod: string | null
  scheduledAt: string | null
  createdAt: string | null
  updatedAt: string | null
}

export function SquareInvoicesPanel({ signedIn }: { signedIn: boolean }) {
  const [invoices, setInvoices] = useState<SquareInvoiceRow[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [loaded, setLoaded] = useState(false)

  const load = useCallback(async (nextCursor?: string, append = false) => {
    if (!signedIn) return
    setBusy(true)
    setError("")
    try {
      const query = nextCursor ? "?cursor=" + encodeURIComponent(nextCursor) : ""
      const response = await fetch("/api/square/invoices" + query, { cache: "no-store" })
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
      setInvoices((current) => append ? [...current, ...(result.invoices || [])] : (result.invoices || []))
      setCursor(result.nextCursor || null)
      setLoaded(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Square invoices could not be loaded.")
    } finally {
      setBusy(false)
    }
  }, [signedIn])

  useEffect(() => { void load() }, [load])

  return (
    <div className="card" style={{ marginTop: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div className="lab" style={{ margin: 0, flex: 1 }}>▤ {tx("SQUARE SANDBOX INVOICES")}</div>
        <button type="button" className="btn" disabled={!signedIn || busy} onClick={() => void load()}>
          {tx("Refresh")}
        </button>
      </div>
      {!signedIn && <div className="notebox">{tx("Sign in to the CRM cloud to view Square invoices.")}</div>}
      {busy && <div className="notebox">{tx("Loading Square invoices…")}</div>}
      {error && <div className="err">{tx(error)}</div>}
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
