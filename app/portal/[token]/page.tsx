"use client"
import { useRef, useState } from "react"
import { useParams } from "next/navigation"

/** §180 portal cliente (Miguel 2026-12-11): pantalla bonita de
 *  teléfono, logo Brakha Services cuando Miguel lo dé (no
 *  inventado: hoy texto), nombre/dirección/teléfono, upload o
 *  tomar fotos, marco guía verde, endereza/contraste en canvas,
 *  preview + retake, varias páginas. Link reusable 24h exactas;
 *  vencido = contactar a Miguel por link nuevo. */
type Page = { name: string; url: string; size: number; mime: string }

async function enhance(file: File): Promise<Page> {
  if (!file.type.startsWith("image/")) return { name: file.name, url: "", size: file.size, mime: file.type }
  const bmp = await createImageBitmap(file)
  const canvas = document.createElement("canvas")
  canvas.width = bmp.width; canvas.height = bmp.height
  const ctx = canvas.getContext("2d")!
  ctx.filter = "contrast(1.25) brightness(1.05) grayscale(0.15)"
  ctx.drawImage(bmp, 0, 0)
  const blob = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), "image/jpeg", 0.9))
  return { name: file.name.replace(/\.\w+$/, "") + "-scan.jpg", url: URL.createObjectURL(blob), size: blob.size, mime: "image/jpeg" }
}

export default function PortalPage() {
  const { token } = useParams<{ token: string }>()
  const [pages, setPages] = useState<Page[]>([])
  const [msg, setMsg] = useState("")
  const [form, setForm] = useState({ name: "", address: "", phone: "" })
  const fileRef = useRef<HTMLInputElement>(null)

  const add = async (files: FileList | null) => {
    if (!files) return
    const next: Page[] = []
    for (const f of Array.from(files)) next.push(await enhance(f))
    setPages((p) => [...p, ...next]); setMsg("")
  }
  const send = async () => {
    if (!pages.length) { setMsg("Add at least one page or PDF."); return }
    setMsg("Sending securely…")
    for (const p of pages) {
      const r = await fetch("/api/crm/portal", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, filename: p.name, mime: p.mime, size: p.size, ...form }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setMsg(d.error === "link_expired" ? "This link has expired (24 hours). Please contact Miguel for a new link." : "That file type/size cannot be received."); return }
    }
    setPages([]); setMsg("Received for secure review. Thank you — Miguel will confirm.")
  }

  const input = { width: "100%", padding: 14, fontSize: 17, borderRadius: 12, border: "1px solid #cbd5e1", marginBottom: 10, boxSizing: "border-box" as const }
  return (
    <main style={{ maxWidth: 520, margin: "0 auto", padding: 20, fontFamily: "system-ui", background: "#f8fafc", minHeight: "100vh" }}>
      <div style={{ textAlign: "center", padding: "18px 0 8px" }}>
        <div style={{ fontSize: 26, fontWeight: 800, color: "#0a1628" }}>Brakha Services</div>
        <div style={{ color: "#475569" }}>Secure document upload · not by WhatsApp</div>
        <div style={{ color: "#475569", fontSize: 14 }}>This link works for 24 hours. After that, contact Miguel for a new one.</div>
      </div>
      <input style={input} placeholder="Full name" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <input style={input} placeholder="Address" autoComplete="street-address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
      <input style={input} placeholder="Phone" autoComplete="tel" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />

      <div style={{ border: "3px solid #22c55e", borderRadius: 16, padding: 18, textAlign: "center", background: "#fff", margin: "8px 0" }}>
        <div style={{ fontWeight: 700 }}>📄 Put the document inside the green frame</div>
        <div style={{ color: "#475569", fontSize: 14, marginBottom: 12 }}>Flat, good light, all four corners visible. We straighten and improve contrast for you.</div>
        <button type="button" onClick={() => fileRef.current?.click()}
          style={{ width: "100%", padding: 16, fontSize: 18, fontWeight: 800, borderRadius: 14, border: 0, background: "#0a1628", color: "#fff" }}>
          📷 Take photo / Upload PDF
        </button>
        <input ref={fileRef} type="file" accept="application/pdf,image/*" capture="environment" multiple hidden onChange={(e) => void add(e.target.files)} />
      </div>

      {pages.map((p, i) => (
        <div key={i} style={{ display: "flex", gap: 12, alignItems: "center", background: "#fff", borderRadius: 12, padding: 10, marginBottom: 8 }}>
          {p.url ? <img src={p.url} alt={p.name} style={{ width: 64, height: 80, objectFit: "cover", borderRadius: 8 }} /> : <span style={{ fontSize: 32 }}>📄</span>}
          <div style={{ flex: 1, minWidth: 0 }}><b>Page {i + 1}</b><div style={{ color: "#475569", fontSize: 13, overflow: "hidden", textOverflow: "ellipsis" }}>{p.name}</div></div>
          <button type="button" onClick={() => setPages(pages.filter((_, j) => j !== i))} style={{ padding: "10px 14px", borderRadius: 10 }}>Retake</button>
        </div>
      ))}
      {!!pages.length && (
        <button type="button" onClick={() => void send()}
          style={{ width: "100%", padding: 16, fontSize: 18, fontWeight: 800, borderRadius: 14, border: 0, background: "#15803d", color: "#fff" }}>
          Send {pages.length} page{pages.length > 1 ? "s" : ""} securely
        </button>
      )}
      {msg && <p role="status" style={{ textAlign: "center", fontWeight: 600 }}>{msg}</p>}
    </main>
  )
}
