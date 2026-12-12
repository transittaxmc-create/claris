"use client"
import { useState } from "react"
import { tx } from "./i18n"

/** §184 Pedir documentos: genera link 24h, Miguel escoge canal,
 *  ve el mensaje EXACTO en popup y confirma; nada se envía solo.
 *  El envío abre WhatsApp/SMS/email con el texto listo y queda
 *  record en la ficha (nota con hora y vencimiento). */
export function RequestDocsButton({ clientId, clientName, phone, email, onRecord }: {
  clientId?: string; clientName: string; phone: string; email?: string
  onRecord?: (note: string) => void
}) {
  const [state, setState] = useState<{ url: string; expiresAt: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const first = (clientName || "").split(" ")[0] || ""
  const message = state
    ? `Hola${first ? " " + first : ""}, soy Miguel de Brakha Services. Para enviarme sus documentos de forma segura (no por WhatsApp), use este link — vence en 24 horas: ${state.url} — Ahí puede tomar fotos o subir el PDF. Gracias. — Miguel`
    : ""
  const digits = phone.replace(/\D/g, "")
  const channels = state ? [
    { label: "WhatsApp", href: "https://wa.me/" + digits + "?text=" + encodeURIComponent(message) },
    { label: "Text (SMS)", href: "sms:" + phone + "?&body=" + encodeURIComponent(message) },
    ...(email ? [{ label: "Email", href: "mailto:" + email + "?subject=" + encodeURIComponent("Secure document upload — Brakha Services") + "&body=" + encodeURIComponent(message) }] : []),
  ] : []
  return (
    <>
      {/* Auditoría integral 2026-12-12: portal cerrado hasta que
          suba el archivo de verdad y Miguel elija bóveda. */}
      <button type="button" className="btn" disabled title={tx("Not available yet — secure upload is not ready")} onClick={async () => {
        setBusy(true)
        try {
          const r = await fetch("/api/crm/portal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clientId }) })
          const d = await r.json().catch(() => ({}))
          if (r.ok && d.url) setState({ url: d.url, expiresAt: d.expiresAt })
          else alert(tx("Could not create the link yet — the portal table migration is pending in Supabase."))
        } finally { setBusy(false) }
      }}>📎 {tx("Request documents")} — {tx("Not available yet")}</button>
      {state && (
        <div className="sheetwrap" role="dialog" aria-modal="true">
          <div className="sheet" style={{ maxWidth: 520 }}>
            <b>{tx("Exact message — confirm before sending")}</b>
            <p style={{ whiteSpace: "pre-wrap", fontSize: 16 }}>{message}</p>
            <p style={{ color: "var(--muted)" }}>{tx("Expires")}: {new Date(state.expiresAt).toLocaleString()} · {tx("Status: link created, not sent yet")}</p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {channels.map((c) => (
                <a key={c.label} className="btn primary" href={c.href} target="_blank" rel="noreferrer"
                  onClick={() => { onRecord?.(`Document link sent via ${c.label} ${new Date().toISOString()} expires ${state.expiresAt}`); setState(null) }}>
                  {tx("Send via")} {c.label}
                </a>
              ))}
              <button type="button" className="btn" onClick={() => setState(null)}>{tx("Cancel — send nothing")}</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
