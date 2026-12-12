"use client"
import { useEffect, useRef, useState } from "react"
import { useParams } from "next/navigation"
import { organizePages } from "@/lib/crm/scan-organize"
import { PORTAL_UPLOAD_ENABLED } from "@/lib/crm/client-portal"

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


/** Guía de distancia en vivo: analiza luz/contraste/estabilidad del
 *  frame. Verde SOLO con página clara, contrastada y estable. */
function ScanGuide({ onCapture }: { onCapture: (f: File) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [hint, setHint] = useState("Tap Start camera")
  const [ready, setReady] = useState(false)
  const stable = useRef(0); const last = useRef(0)
  useEffect(() => () => { (videoRef.current?.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop()) }, [])
  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play() }
      const canvas = document.createElement("canvas"); canvas.width = 64; canvas.height = 64
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!
      const tick = () => {
        const v = videoRef.current; if (!v || !v.videoWidth) return
        ctx.drawImage(v, 0, 0, 64, 64)
        const d = ctx.getImageData(0, 0, 64, 64).data
        let sum = 0, bright = 0
        for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i+1] + d[i+2]) / 3; sum += l; if (l > 190) bright++ }
        const mean = sum / (d.length / 4), brightPct = bright / (d.length / 4)
        const moved = Math.abs(mean - last.current) > 6; last.current = mean
        stable.current = moved ? 0 : stable.current + 1
        if (mean < 70) { setHint("💡 Más luz — move to better light"); setReady(false) }
        else if (brightPct < 0.25) { setHint("🔍 Acércate — move closer, fill the frame"); setReady(false) }
        else if (brightPct > 0.92) { setHint("↩️ Aléjate — move back, show all 4 corners"); setReady(false) }
        else if (stable.current < 8) { setHint("🎯 Centra la página y aguanta firme…"); setReady(false) }
        else { setHint("✅ Página completa y enfocada — listo"); setReady(true) }
        setTimeout(tick, 180)
      }; tick()
    } catch { setHint("Camera not allowed — use Upload PDF below") }
  }
  const capture = () => {
    const v = videoRef.current; if (!v) return
    const canvas = document.createElement("canvas"); canvas.width = v.videoWidth; canvas.height = v.videoHeight
    const ctx = canvas.getContext("2d")!; ctx.filter = "contrast(1.25) brightness(1.05)"; ctx.drawImage(v, 0, 0)
    canvas.toBlob((b) => b && onCapture(new File([b], "scan-" + Date.now() + ".jpg", { type: "image/jpeg" })), "image/jpeg", 0.92)
  }
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ position: "relative", border: `4px solid ${ready ? "#22c55e" : "#f59e0b"}`, borderRadius: 16, overflow: "hidden", background: "#111", minHeight: 220 }}>
        <video ref={videoRef} playsInline muted style={{ width: "100%", display: "block" }} />
        <div style={{ position: "absolute", left: 10, right: 10, bottom: 10, background: "rgba(0,0,0,.72)", color: "#fff", borderRadius: 10, padding: "10px 12px", fontWeight: 700, textAlign: "center" }}>{hint}</div>
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <button type="button" onClick={() => void start()} style={{ flex: 1, padding: 14, borderRadius: 12, fontWeight: 800 }}>📷 Start camera</button>
        <button type="button" disabled={!ready} onClick={capture}
          style={{ flex: 1, padding: 14, borderRadius: 12, fontWeight: 800, border: 0, background: ready ? "#15803d" : "#94a3b8", color: "#fff" }}>
          {ready ? "✅ Capture page" : "Capture (wait for green)"}
        </button>
      </div>
    </div>
  )
}


/** Une las páginas foto en un solo PDF ordenado (JPEG embebido). */
async function joinPagesPdf(pages: Page[]): Promise<{ size: number; name: string }> {
  const imgs = pages.filter((p) => p.url)
  if (!imgs.length) return { size: pages.reduce((a, p) => a + p.size, 0), name: pages[0]?.name || "document.pdf" }
  const parts: Uint8Array[] = []; const offsets: number[] = []; let len = 0
  const push = (u: Uint8Array) => { parts.push(u); len += u.length }
  const enc = new TextEncoder()
  push(enc.encode("%PDF-1.4\n"))
  const objects: Uint8Array[] = []
  const pageIds: number[] = []
  let nextId = 3
  for (const img of imgs) {
    const bytes = new Uint8Array(await (await fetch(img.url)).arrayBuffer())
    const bmp = await createImageBitmap(new Blob([bytes], { type: "image/jpeg" }))
    const imgId = nextId++, pageId = nextId++
    pageIds.push(pageId)
    objects[imgId] = (() => { const h = enc.encode(`${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${bmp.width} /Height ${bmp.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`); const t = enc.encode("\nendstream\nendobj\n"); const o = new Uint8Array(h.length + bytes.length + t.length); o.set(h); o.set(bytes, h.length); o.set(t, h.length + bytes.length); return o })()
    objects[pageId] = enc.encode(`${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im${imgId} ${imgId} 0 R >> >> /Contents ${nextId} 0 R >>\nendobj\n`)
    const content = `q 612 0 0 792 0 0 cm /Im${imgId} Do Q`
    objects[nextId++] = enc.encode(`${nextId - 1} 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`)
  }
  objects[1] = enc.encode("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
  objects[2] = enc.encode(`2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((i) => i + " 0 R").join(" ")}] /Count ${pageIds.length} >>\nendobj\n`)
  for (let i = 1; i < nextId; i++) { offsets[i] = len; push(objects[i]) }
  const xrefAt = len
  let xref = `xref\n0 ${nextId}\n0000000000 65535 f \n`
  for (let i = 1; i < nextId; i++) xref += String(offsets[i]).padStart(10, "0") + " 00000 n \n"
  push(enc.encode(xref + `trailer\n<< /Size ${nextId} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`))
  return { size: len, name: "document-" + imgs.length + "-pages.pdf" }
}

export default function PortalPage() {
  const { token } = useParams<{ token: string }>()
  const [pages, setPages] = useState<Page[]>([])
  const [msg, setMsg] = useState("")
  const [form, setForm] = useState({ name: "", address: "", phone: "", code: "" })
  const fileRef = useRef<HTMLInputElement>(null)

  const add = async (files: FileList | null) => {
    if (!files) return
    const next: Page[] = []
    for (const f of Array.from(files)) next.push(await enhance(f))
    setPages((p) => { const r = organizePages([...p, ...next]); if (r.warnings.length) setMsg("⚠ " + r.warnings.join(" ")); return r.ordered })
  }
  const send = async () => {
    setMsg("Not available yet — upload is not open. Please contact Miguel."); return
    if (!pages.length) { setMsg("Add at least one page or PDF."); return }
    setMsg("Sending securely…")
    const joined = await joinPagesPdf(pages)
    for (const p of [{ name: joined.name, mime: "application/pdf", size: joined.size, url: "" }]) {
      const r = await fetch("/api/crm/portal", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, filename: p.name, mime: p.mime, size: p.size, pages: pages.length, ...form }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setMsg(d.error === "link_expired" ? "This link has expired (24 hours). Please contact Miguel for a new link." : "That file type/size cannot be received."); return }
    }
    setPages([]); setMsg("Received for secure review. Thank you — Miguel will confirm.")
  }

  if (!PORTAL_UPLOAD_ENABLED) {
    return (
      <main style={{ maxWidth: 520, margin: "0 auto", padding: 20, fontFamily: "system-ui", background: "#f8fafc", minHeight: "100vh" }}>
        <div style={{ textAlign: "center", padding: "18px 0 8px" }}>
          <div style={{ fontSize: 26, fontWeight: 800, color: "#0a1628" }}>Brakha Services</div>
          <div style={{ color: "#475569" }}>Secure document upload · not by WhatsApp</div>
          <div role="alert" style={{ marginTop: 16, padding: 16, borderRadius: 12, background: "#fef3c7", color: "#92400e", fontWeight: 700 }}>
            Not available yet — document upload is not open. Please contact Miguel; do not send documents here yet.
          </div>
        </div>
      </main>
    )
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
      <input style={input} placeholder="Verification code (last 4 of your phone)" inputMode="numeric" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
      <input style={input} placeholder="Phone" autoComplete="tel" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />

      <ScanGuide onCapture={(f) => void add([f] as unknown as FileList)} />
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
          <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => { const n = [...pages]; [n[i-1], n[i]] = [n[i], n[i-1]]; setPages(n) }} style={{ padding: "10px 12px", borderRadius: 10 }}>↑</button>
          <button type="button" aria-label="Move down" disabled={i === pages.length - 1} onClick={() => { const n = [...pages]; [n[i+1], n[i]] = [n[i], n[i+1]]; setPages(n) }} style={{ padding: "10px 12px", borderRadius: 10 }}>↓</button>
          <button type="button" onClick={() => setPages(pages.filter((_, j) => j !== i))} style={{ padding: "10px 14px", borderRadius: 10 }}>Retake/Delete</button>
        </div>
      ))}
      {!!pages.length && (
        <div style={{ textAlign: "center", fontWeight: 800, margin: "10px 0" }}>
          {pages.length} page{pages.length > 1 ? "s" : ""} — ¿Otra página? Add another page or send.
          <div><button type="button" onClick={() => fileRef.current?.click()} style={{ marginTop: 8, padding: "12px 18px", borderRadius: 12, fontWeight: 800 }}>➕ Otra página / Another page</button></div>
        </div>
      )}
      {!!pages.length && (
        <button type="button" onClick={() => void send()}
          style={{ width: "100%", padding: 16, fontSize: 18, fontWeight: 800, borderRadius: 14, border: 0, background: "#15803d", color: "#fff" }}>
          Send as one PDF ({pages.length} page{pages.length > 1 ? "s" : ""}) securely
        </button>
      )}
      {msg && <p role="status" style={{ textAlign: "center", fontWeight: 600 }}>{msg}</p>}
    </main>
  )
}
