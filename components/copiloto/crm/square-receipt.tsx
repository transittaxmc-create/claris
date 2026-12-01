"use client"

import { useState } from "react"
import { tx } from "./i18n"

export function SquareReceiptButton({ paymentId }: { paymentId: string }) {
  const [busy, setBusy] = useState(false)
  const [receiptUrl, setReceiptUrl] = useState("")
  const [message, setMessage] = useState("")

  const loadReceipt = async () => {
    if (busy || !paymentId) return
    setBusy(true)
    setMessage("")
    try {
      const response = await fetch("/api/square/payments/receipt?paymentId=" + encodeURIComponent(paymentId), { cache: "no-store" })
      const result = await response.json() as { ok?: boolean; receiptUrl?: string | null; receiptStatus?: string; error?: string }
      if (!response.ok || !result.ok) throw new Error(result.error || "Receipt lookup failed.")
      if (!result.receiptUrl) {
        setReceiptUrl("")
        setMessage("No receipt available")
      } else {
        setReceiptUrl(result.receiptUrl)
      }
    } catch {
      setMessage("Receipt lookup failed")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
      <button type="button" className="btn" disabled={busy} onClick={() => void loadReceipt()}>
        {busy ? tx("Loading receipt…") : tx("Get receipt")}
      </button>
      {receiptUrl && <a className="row-s" href={receiptUrl} target="_blank" rel="noopener noreferrer">{tx("Open receipt")}</a>}
      {message && <span className="row-s">{tx(message)}</span>}
    </div>
  )
}
