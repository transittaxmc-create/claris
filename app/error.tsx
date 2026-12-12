"use client"
/* §198 (Miguel, 2026-12-11 19:51 EST, foto Samsung procesando cash):
   la app NO tenía frontera de error: cualquier excepción de render
   (o chunk viejo tras un deploy con la pestaña abierta) tumbaba la
   página entera a la pantalla blanca del navegador «This page
   couldn't load», sin salida y perdiendo lo digitado. Ahora el
   error se pinta dentro de Copiloto, en oscuro, con Retry y Back,
   y avisa que nada se envió ni se cobró dos veces. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const chunk = /chunk|loading.*failed|dynamically imported/i.test(error?.message || "")
  return (
    <div style={{ minHeight: "100dvh", background: "#0A1628", color: "#E6EDF7", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, fontFamily: "system-ui, sans-serif" }}>
      <div style={{ maxWidth: 420, width: "100%", background: "#13233D", border: "1px solid #2A3A52", borderRadius: 18, padding: 22 }}>
        <div style={{ fontSize: 24, fontWeight: 900, marginBottom: 8 }}>Something interrupted this screen</div>
        <p style={{ fontSize: 16, lineHeight: 1.45, opacity: .9 }}>
          {chunk ? "Copiloto was updated while this tab was open. Reload to continue — what you typed in the cash screen is kept." : "Nothing was sent and nothing was charged twice. Retry, or go back and reopen the trip."}
        </p>
        <button type="button" onClick={() => { if (chunk) window.location.reload(); else reset() }} style={{ width: "100%", minHeight: 56, borderRadius: 12, border: 0, background: "#F5C518", color: "#0B1A30", fontSize: 18, fontWeight: 900, marginTop: 14 }}>RETRY</button>
        <button type="button" onClick={() => window.history.back()} style={{ width: "100%", minHeight: 52, borderRadius: 12, border: "1px solid #2A3A52", background: "transparent", color: "#E6EDF7", fontSize: 16, fontWeight: 800, marginTop: 10 }}>BACK</button>
      </div>
    </div>
  )
}
