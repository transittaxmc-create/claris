"use client"

import { useCallback, useEffect, useState } from "react"
import { tx } from "./i18n"

type Invoice = {
  id: string
  status: string
  title: string
  invoiceNumber: string
  publicUrl: string | null
  dueDate: string | null
  deliveryMethod: string | null
  createdAt: string | null
}

type InvoicePage = {
  ok?: boolean
  error?: string
  invoices?: Invoice[]
  nextCursor?: string | null
}

export function SquareInvoicesPanel({ enabled }: { enabled: boolean }) {
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [loaded, setLoaded] = useState(false)

  const load = useCallback(async (next?: string | null, append = false) => {
    if (!enabled) return
    setBusy(true)
    setError("")
    try {
      const query = next ? "?cursor=" + encodeURIComponent(next) : ""
      const response = await fetch("/api/square/invoices" + query, { cache: "no-store" })
      const result = await response.json() as InvoicePage
      if (!response.ok || !result.ok) throw new Error(result.error || "Could not load Square invoices.")
      setInvoices((current) => append ? [...current, ...(result.invoices || [])] : (result.invoices || []))
      setCursor(result.nextCursor || null)
      setLoaded(true)
    } catch {
      setError("Could not load Square invoices.")
    } finally {
      setBusy(false)
    }
  }, [enabled])

  useEffect(() => {
    if (enabled && !loaded) void load(null, false)
  }, [enabled, loaded, load])

  if (!enabled) return null

  return (
    <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--line, #333)" }}>
      <div className="lab" style={{ marginTop: 0 }}>{tx("SQUARE INVOICES")}</div>
      {busy && <div className="notebox">{tx("Loading Square invoices…")}</div>}
      {!busy && loaded && invoices.length === 0 && <div className="notebox">{tx("No Square invoices found in this Sandbox location.")}</div>}
      {invoices.map((invoice) => (
        <div key={invoice.id} className="card" style={{ marginTop: 8, padding: 10 }}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <b>{invoice.title || invoice.invoiceNumber || tx("Square invoice")}</b>
              {invoice.invoiceNumber && <div className="muted">{tx("Invoice")} #{invoice.invoiceNumber}</div>}
            </div>
            <span className="pill">{invoice.status}</span>
          </div>
          <div className="kv"><span>{tx("Due date")}</span><b>{invoice.dueDate || "—"}</b></div>
          {invoice.deliveryMethod && <div className="kv"><span>{tx("Delivery method")}</span><b>{invoice.deliveryMethod}</b></div>}
          {invoice.publicUrl && (
            <a className="btn" href={invoice.publicUrl} target="_blank" rel="noreferrer" style={{ display: "inline-flex", marginTop: 8 }}>
              {tx("Open Square invoice page")}
            </a>
          )}
        </div>
      ))}
      {error && <div className="err">{tx(error)}</div>}
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <button type="button" className="btn" disabled={busy} onClick={() => { setLoaded(false); setInvoices([]); setCursor(null); void load(null, false) }}>
          {tx("Refresh invoices")}
        </button>
        {cursor && (
          <button type="button" className="btn" disabled={busy} onClick={() => void load(cursor, true)}>
            {tx("Load more")}
          </button>
        )}
      </div>
      <div className="muted" style={{ marginTop: 8 }}>{tx("Read-only Sandbox view. Opening an invoice page does not send a message from Claris.")}</div>
    </div>
  )
}
