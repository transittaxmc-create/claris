"use client"

import { useEffect, useId, useState } from "react"
import { tx } from "./i18n"

type SquareCardInstance = {
  attach: (selector: string) => Promise<void>
  tokenize: () => Promise<{ status: string; token?: string; errors?: unknown[] }>
  destroy: () => Promise<void> | void
}
type SquarePaymentsInstance = {
  card: () => Promise<SquareCardInstance>
  verifyBuyer: (token: string, details: {
    amount: string
    currencyCode: "USD"
    intent: "CHARGE"
    customerInitiated: true
    sellerKeyedIn: false
  }) => Promise<{ token?: string }>
}
declare global {
  interface Window {
    Square?: { payments: (applicationId: string, locationId: string) => SquarePaymentsInstance }
  }
}

export function SquareCardCheckout({
  amountMinor,
  reservationId,
  idempotencyKey,
  paymentUnconfirmed: paymentUnconfirmedProp,
  onPaid,
  onUnconfirmed,
  onDefiniteFailure,
  onClose,
}: {
  amountMinor: number
  reservationId: string
  idempotencyKey: string
  paymentUnconfirmed: boolean
  onPaid: (paymentId: string, reservationUpdated: boolean | null) => void
  onUnconfirmed: () => void
  onDefiniteFailure: () => void
  onClose: () => void
}) {
  const containerId = "square-card-" + useId().replace(/[^a-zA-Z0-9_-]/g, "")
  const [cardApi, setCardApi] = useState<{ payments: SquarePaymentsInstance; card: SquareCardInstance } | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [paymentUnconfirmed, setPaymentUnconfirmed] = useState(paymentUnconfirmedProp)

  useEffect(() => {
    let cancelled = false
    let mountedCard: SquareCardInstance | null = null

    const initialize = async () => {
      try {
        const statusResponse = await fetch("/api/square/status", { cache: "no-store" })
        const status = await statusResponse.json() as {
          connected?: boolean
          paymentsReady?: boolean
          applicationId?: string | null
          locationId?: string | null
        }
        if (!statusResponse.ok || !status.connected) throw new Error("Connect Square Sandbox in Settings first.")
        if (!status.paymentsReady || !status.applicationId || !status.locationId) {
          throw new Error("Square Sandbox payment location is not configured yet.")
        }

        if (!window.Square) {
          await new Promise<void>((resolve, reject) => {
            const current = document.querySelector<HTMLScriptElement>('script[data-square-web-payments="true"]')
            if (current) {
              current.addEventListener("load", () => resolve(), { once: true })
              current.addEventListener("error", () => reject(new Error("Square card form could not load.")), { once: true })
              return
            }
            const script = document.createElement("script")
            script.src = "https://sandbox.web.squarecdn.com/v1/square.js"
            script.async = true
            script.dataset.squareWebPayments = "true"
            script.onload = () => resolve()
            script.onerror = () => reject(new Error("Square card form could not load."))
            document.head.appendChild(script)
          })
        }
        if (!window.Square) throw new Error("Square card form is unavailable.")

        const payments = window.Square.payments(status.applicationId, status.locationId)
        const card = await payments.card()
        await card.attach("#" + containerId)
        mountedCard = card
        if (!cancelled) setCardApi({ payments, card })
      } catch (err) {
        if (!cancelled) setMessage(err instanceof Error ? err.message : "Square card form could not be initialized.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void initialize()
    return () => {
      cancelled = true
      if (mountedCard) void mountedCard.destroy()
    }
  }, [containerId])

  const submit = async () => {
    if (!cardApi || busy) return
    setBusy(true)
    setMessage("")
    try {
      const tokenized = await cardApi.card.tokenize()
      if (tokenized.status !== "OK" || !tokenized.token) {
        throw new Error("Card details could not be tokenized. Check the test card and try again.")
      }

      const verification = await cardApi.payments.verifyBuyer(tokenized.token, {
        amount: (amountMinor / 100).toFixed(2),
        currencyCode: "USD",
        intent: "CHARGE",
        customerInitiated: true,
        sellerKeyedIn: false,
      })

      const response = await fetch("/api/square/payments/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          reservationId,
          method: "card",
          sourceId: tokenized.token,
          ...(verification.token ? { verificationToken: verification.token } : {}),
          idempotencyKey,
          expectedAmountMinor: amountMinor,
          receiptChoice: "none",
        }),
      })
      const result = await response.json() as {
        ok?: boolean
        error?: string
        paymentId?: string
        status?: string
        reservationUpdated?: boolean | null
      }
      if (!response.ok || !result.ok || !result.paymentId) {
        if (result.error === "provider_unknown") {
          setPaymentUnconfirmed(true)
          onUnconfirmed()
          setMessage("Square may have received this payment, but its response is not confirmed. Do not retry or start another charge. Check the Square Sandbox payment record first.")
          return
        }
        if (result.error === "square_payment_failed") onDefiniteFailure()
        const friendlyError = result.error === "not_connected"
          ? "Connect Square Sandbox in Settings first."
          : result.error === "server_not_configured"
            ? "Square Sandbox payment settings are incomplete on the server."
            : result.error === "amount_mismatch"
              ? "The reservation amount changed. Refresh the CRM before charging."
              : "Square payment could not be completed."
        throw new Error(friendlyError)
      }
      if (result.status !== "completed") {
        setPaymentUnconfirmed(true)
        onUnconfirmed()
        setMessage("Square returned " + (result.status || "an unconfirmed status") + ". The reservation has not been marked paid. Do not retry until the payment status is checked.")
        return
      }
      onPaid(result.paymentId, result.reservationUpdated ?? null)
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Square payment failed.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="sheetwrap" style={{ zIndex: 80 }}>
      <div className="sheet pay">
        <div className="sheet-h">
          <b>{tx("Square Sandbox card payment")}</b>
          <button type="button" className="x" aria-label={tx("Close")} onClick={onClose}>✕</button>
        </div>
        <p className="digits" style={{ textAlign: "center" }}>{(amountMinor / 100).toLocaleString(undefined, { style: "currency", currency: "USD" })}</p>
        <div className="notebox">{tx("Sandbox only. Card details are tokenized by Square in your browser and are never sent to or stored by Claris.")}</div>
        {loading && <div className="notebox">{tx("Loading secure Square card form…")}</div>}
        <div id={containerId} style={{ minHeight: 90, marginTop: 12 }} />
        {message && <div className="err" style={{ marginTop: 10 }}>{tx(message)}</div>}
        <button type="button" className="btn green" disabled={!cardApi || busy || loading || paymentUnconfirmed} style={{ width: "100%", marginTop: 12, minHeight: 48 }} onClick={() => void submit()}>
          {paymentUnconfirmed ? tx("Awaiting Square confirmation — do not retry") : busy ? tx("Processing in Square Sandbox…") : tx("Pay with card")}
        </button>
        <button type="button" className="btn" style={{ width: "100%", marginTop: 8 }} onClick={onClose}>
          {tx("Cancel")}
        </button>
      </div>
    </div>
  )
}
