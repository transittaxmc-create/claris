"use client"

import { useEffect, useRef, useState } from "react"

type VenmoPaymentResult = { captureId: string; paidAt: string }
type VenmoButtonProps = {
  reservationId: string
  onPaid: (result: VenmoPaymentResult) => void
}

type PayPalVenmoSession = {
  start: (options: { presentationMode: "auto" }, order: Promise<{ orderId: string }>) => Promise<unknown>
}
type PayPalVenmoSdk = {
  createVenmoOneTimePaymentSession: (options: {
    onApprove: (data: { orderId?: string }) => Promise<void>
    onCancel: () => void
    onError: (error: unknown) => void
  }) => PayPalVenmoSession
}
type PayPalSdkInstance = {
  findEligibleMethods: (options: { currencyCode: "USD" }) => Promise<{ isEligible: (method: "venmo") => boolean }>
}
declare global {
  interface Window {
    paypal?: {
      createInstance: (options: { clientId: string; components: string[]; pageType: "checkout" }) => Promise<PayPalSdkInstance & {
        createVenmoOneTimePaymentSession: PayPalVenmoSdk["createVenmoOneTimePaymentSession"]
      }>
    }
  }
}

export function VenmoPayButton({ reservationId, onPaid }: VenmoButtonProps) {
  const clientId = process.env.NEXT_PUBLIC_PAYPAL_SANDBOX_CLIENT_ID || ""
  const containerRef = useRef<HTMLDivElement>(null)
  const idempotencyKey = useRef<string | null>(null)
  const busyRef = useRef(false)
  const onPaidRef = useRef(onPaid)
  onPaidRef.current = onPaid
  const [status, setStatus] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!clientId || !containerRef.current) return
    let disposed = false
    let button: HTMLElement | null = null
    let clickHandler: (() => void) | null = null

    const initialize = async () => {
      if (disposed || !window.paypal || !containerRef.current) return
      try {
        const sdk = await window.paypal.createInstance({
          clientId,
          components: ["venmo-payments"],
          pageType: "checkout",
        })
        const methods = await sdk.findEligibleMethods({ currencyCode: "USD" })
        if (disposed) return
        if (!methods.isEligible("venmo")) {
          setStatus("Venmo checkout is not eligible on this device or account. Manual transfer remains available.")
          return
        }

        const session = sdk.createVenmoOneTimePaymentSession({
          async onApprove(data) {
            const orderId = data.orderId || ""
            if (!orderId) {
              busyRef.current = false
              setBusy(false)
              setStatus("Venmo approval did not include an order reference. No payment was recorded.")
              return
            }
            try {
              const response = await fetch("/api/crm/venmo/capture-order", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ reservationId, orderId }),
              })
              const result = await response.json()
              if (!response.ok || !result.captureId || !result.paidAt) {
                throw new Error("venmo_capture_not_confirmed")
              }
              idempotencyKey.current = null
              busyRef.current = false
              setStatus("Payment confirmed by PayPal Venmo Sandbox.")
              setBusy(false)
              onPaidRef.current({ captureId: result.captureId, paidAt: result.paidAt })
            } catch {
              busyRef.current = false
              setBusy(false)
              setStatus("Venmo capture could not be confirmed. Check the payment audit before retrying.")
            }
          },
          onCancel() {
            busyRef.current = false
            setBusy(false)
            setStatus("Venmo checkout was cancelled. No payment was recorded.")
          },
          onError() {
            busyRef.current = false
            setBusy(false)
            setStatus("Venmo checkout failed. No payment was recorded.")
          },
        })

        button = document.createElement("venmo-button")
        button.setAttribute("type", "pay")
        button.setAttribute("aria-label", "Pay with Venmo")
        clickHandler = () => {
          if (busyRef.current || disposed) return
          busyRef.current = true
          setBusy(true)
          setStatus("Opening secure Venmo Sandbox checkout…")
          const createOrder = (async () => {
            const response = await fetch("/api/crm/venmo/create-order", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ reservationId, idempotencyKey: idempotencyKey.current || (idempotencyKey.current = crypto.randomUUID()) }),
            })
            const result = await response.json()
            if (!response.ok || !result.orderId) {
              if (response.status === 409) {
                idempotencyKey.current = null
                throw new Error("Trip details or amount changed. Refresh the payment sheet and start a new Venmo order.")
              }
              throw new Error(result.error || "venmo_order_creation_failed")
            }
            return { orderId: result.orderId as string }
          })()
          void session.start({ presentationMode: "auto" }, createOrder).catch(cause => {
            busyRef.current = false
            setBusy(false)
            setStatus(cause instanceof Error ? cause.message : "Venmo checkout could not start. No payment was recorded.")
          })
        }
        button.addEventListener("click", clickHandler)
        containerRef.current.appendChild(button)
      } catch {
        if (!disposed) setStatus("Venmo Sandbox checkout could not initialize. Manual transfer remains available.")
      }
    }

    const scriptSelector = 'script[data-paypal-venmo-v6="true"]'
    const existingScript = document.querySelector<HTMLScriptElement>(scriptSelector)
    if (window.paypal) {
      void initialize()
    } else if (existingScript) {
      existingScript.addEventListener("load", initialize, { once: true })
      existingScript.addEventListener("error", () => setStatus("Venmo Sandbox SDK failed to load."), { once: true })
    } else {
      const script = document.createElement("script")
      script.src = "https://www.sandbox.paypal.com/web-sdk/v6/core?buyer-country=US"
      script.async = true
      script.dataset.paypalVenmoV6 = "true"
      script.onload = () => void initialize()
      script.onerror = () => setStatus("Venmo Sandbox SDK failed to load.")
      document.head.appendChild(script)
    }

    return () => {
      disposed = true
      if (button && clickHandler) button.removeEventListener("click", clickHandler)
      button?.remove()
    }
  }, [clientId, reservationId])

  if (!clientId) return null
  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-3">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-300">Venmo secure checkout · Sandbox only</div>
      <div ref={containerRef} />
      {busy && <div className="mt-2 text-xs text-slate-300">Waiting for Venmo approval…</div>}
      {status && <div className="mt-2 text-xs text-slate-300" role="status">{status}</div>}
    </div>
  )
}
