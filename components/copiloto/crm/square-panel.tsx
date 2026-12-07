"use client"

import { useCallback, useEffect, useState } from "react"
import { tx } from "./i18n"

type SquareStatus = {
  ok?: boolean
  ready?: boolean
  connected?: boolean
  paymentsReady?: boolean
  reason?: string
  connection?: {
    merchantId: string
    environment: string
    status: string
    scopes: string[]
    accessTokenExpiresAt: string
    refreshTokenExpiresAt: string
    connectedAt: string
  } | null
}

export function SquareConnectionPanel({ signedIn }: { signedIn: boolean }) {
  const [status, setStatus] = useState<SquareStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [checkedAt, setCheckedAt] = useState("")

  const loadStatus = useCallback(async () => {
    if (!signedIn) {
      setStatus(null)
      return
    }
    setBusy(true)
    setError("")
    try {
      const response = await fetch("/api/square/status", { cache: "no-store" })
      const data = await response.json() as SquareStatus
      if (!response.ok || !data.ok) throw new Error("Square connection status is unavailable.")
      setStatus(data)
    } catch {
      setError("Could not load Square connection status.")
    } finally {
      setBusy(false)
      // Respuesta visible de cada Refresh (lote CRM 2026-12-05): si el
      // estado no cambia, la hora del chequeo sí — el botón nunca más
      // parece muerto. Configurar Square sigue siendo paso aparte.
      setCheckedAt(new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" }))
    }
  }, [signedIn])

  useEffect(() => { void loadStatus() }, [loadStatus])

  return (
    <div className="card" style={{ marginTop: 12 }}>
      <div className="lab" style={{ marginTop: 0 }}>▣ {tx("SQUARE CONNECTION")}</div>
      {!signedIn ? (
        <div className="notebox">{tx("Sign in to the CRM cloud before connecting Square.")}</div>
      ) : (
        <>
          {busy && <div className="notebox">{tx("Checking Square Sandbox connection…")}</div>}
          {!busy && status?.connected && status.connection && (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span className="gpsdot on" />
                <b>{tx("Square Sandbox connected")}</b>
              </div>
              <div className="kv"><span>{tx("Merchant ID")}</span><b>{status.connection.merchantId}</b></div>
              <div className="kv"><span>{tx("Access expires")}</span><b>{new Date(status.connection.accessTokenExpiresAt).toLocaleString()}</b></div>
              {!status.paymentsReady && <div className="notebox">{tx("Square is connected, but its Sandbox payment location ID is missing from the server configuration.")}</div>}
              <div className="notebox">{tx("Tokens are stored encrypted on the server. No card numbers or security codes are stored in Claris.")}</div>
              {(!status.connection.scopes.includes("INVOICES_READ")
                || !status.connection.scopes.includes("ORDERS_WRITE")
                || !status.connection.scopes.includes("INVOICES_WRITE")) && (
                <div className="notebox">
                  {tx("Reconnect Square Sandbox and approve invoice read, Orders write, and Invoices write permissions.")}
                  <button type="button" className="btn" style={{ marginTop: 8 }} onClick={() => window.location.assign("/api/square/connect")}>
                    {tx("Reconnect Square Sandbox")}
                  </button>
                </div>
              )}
            </>
          )}
          {!busy && status && !status.connected && status.ready && (
            <div className="notebox">{tx("Square Sandbox is ready. Connect the test seller account to continue.")}</div>
          )}
          {!busy && status && !status.ready && (
            <div className="notebox">{tx("Square Sandbox is not configured on the server yet. Required secrets must be added securely before connecting.")}</div>
          )}
          {error && <div className="err">{tx(error)}</div>}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
            {status?.ready && !status.connected && (
              <button type="button" className="btn primary" disabled={busy} onClick={() => window.location.assign("/api/square/connect")}>
                {tx("Connect Square Sandbox")}
              </button>
            )}
            <button type="button" className="btn" disabled={busy} onClick={() => void loadStatus()}>
              {busy ? tx("Refreshing…") : tx("Refresh status")}
            </button>
          </div>
          {!busy && checkedAt && (
            <div className="row-s" style={{ marginTop: 6 }}>
              {tx("Last checked")} {checkedAt} · {status?.connected ? tx("Square Sandbox connected") : status?.ready ? tx("Ready — not connected") : tx("Not configured on the server")}
            </div>
          )}
        </>
      )}
    </div>
  )
}
