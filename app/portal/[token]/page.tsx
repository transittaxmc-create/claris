"use client"
import { useState } from "react"
import { useParams } from "next/navigation"

/** §179 portal cliente: foto/escaneo/PDF desde el teléfono.
 *  Link único, vence 24h. Nada se archiva hasta verificado safe. */
export default function PortalPage() {
  const { token } = useParams<{ token: string }>()
  const [msg, setMsg] = useState("")
  return (
    <main style={{ maxWidth: 520, margin: "40px auto", padding: 20, fontFamily: "system-ui" }}>
      <h1>Secure document upload</h1>
      <p>Brakha Group Tax Services — send your document here, not by WhatsApp. This link expires 24 hours after it was created.</p>
      <input type="file" accept="application/pdf,image/*" capture="environment" onChange={async (e) => {
        const f = e.target.files?.[0]; if (!f) return
        setMsg("Sending…")
        const r = await fetch("/api/crm/portal", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token, filename: f.name, mime: f.type, size: f.size }) })
        const d = await r.json().catch(() => ({}))
        setMsg(r.ok ? "Received for secure review. Thank you." : d.error === "link_expired" ? "This link has expired. Ask Miguel for a new one." : "Could not receive that file type/size.")
      }} />
      {msg && <p role="status">{msg}</p>}
    </main>
  )
}
