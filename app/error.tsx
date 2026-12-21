"use client"
/* §198 (Miguel, 2026-12-11 19:51 EST, foto Samsung procesando cash):
   la app NO tenía frontera de error: cualquier excepción de render
   (o chunk viejo tras un deploy con la pestaña abierta) tumbaba la
   página entera a la pantalla blanca del navegador «This page
   couldn't load», sin salida y perdiendo lo digitado. Ahora el
   error se pinta dentro de Copiloto, en oscuro, con Retry y Back,
   y avisa que nada se envió ni se cobró dos veces.

   §288B (Miguel, 2026-12-21 10:28–10:30 EST, foto Samsung al
   completar el regreso de Mr. Shah): BACK no hacía nada
   (history.back sin historial en la SPA) y RETRY lo botaba a
   TODAY perdiendo el viaje. Ahora el viaje abierto se recuerda
   (lib/crm/open-trip.ts) y BACK y RETRY vuelven A ESE VIAJE
   (/?trip=<id> lo reabre en crm-screen), nunca a TODAY pelado. */
import { useEffect, useState } from "react"
import { readOpenTrip, tripRecoveryUrl } from "@/lib/crm/open-trip"

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const chunk = /chunk|loading.*failed|dynamically imported/i.test(error?.message || "")
  const [tripId, setTripId] = useState("")
  useEffect(() => { setTripId(readOpenTrip()) }, [])
  const backToTrip = () => {
    const id = tripId || readOpenTrip()
    if (id) window.location.assign(tripRecoveryUrl(id))
    else if (window.history.length > 1) window.history.back()
    else window.location.assign("/")
  }
  const retry = () => {
    const id = tripId || readOpenTrip()
    if (id) window.location.assign(tripRecoveryUrl(id))
    else if (chunk) window.location.reload()
    else reset()
  }
  return (
    <div style={{ minHeight: "100dvh", background: "#0A1628", color: "#E6EDF7", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, fontFamily: "system-ui, sans-serif" }}>
      <div style={{ maxWidth: 420, width: "100%", background: "#13233D", border: "1px solid #2A3A52", borderRadius: 18, padding: 22 }}>
        <div style={{ fontSize: 24, fontWeight: 900, marginBottom: 8 }}>Something interrupted this screen</div>
        <p style={{ fontSize: 16, lineHeight: 1.45, opacity: .9 }}>
          {chunk
            ? "Copiloto was updated while this tab was open. Reload to continue — what you typed in the cash screen is kept."
            : tripId
              ? "Nothing was sent and nothing was charged twice. Retry reopens this same trip."
              : "Nothing was sent and nothing was charged twice. Retry, or go back and reopen the trip."}
        </p>
        <button type="button" onClick={retry} style={{ width: "100%", minHeight: 56, borderRadius: 12, border: 0, background: "#F5C518", color: "#0B1A30", fontSize: 18, fontWeight: 900, marginTop: 14 }}>RETRY</button>
        <button type="button" onClick={backToTrip} style={{ width: "100%", minHeight: 52, borderRadius: 12, border: "1px solid #2A3A52", background: "transparent", color: "#E6EDF7", fontSize: 16, fontWeight: 800, marginTop: 10 }}>{tripId ? "BACK TO TRIP" : "BACK"}</button>
      </div>
    </div>
  )
}
