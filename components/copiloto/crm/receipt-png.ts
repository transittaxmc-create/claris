/**
 * Recibo blanco como IMAGEN PNG (especificación escrita de Miguel,
 * 2026-12-05, punto 7): el recibo se genera como imagen — no como
 * texto — para que no pierda su diseño al mandarlo por WhatsApp o SMS.
 * Se dibuja en un canvas 2D con EXACTAMENTE la misma información que la
 * tarjeta blanca de la pantalla de PAGADO: Cliente, fecha, ruta, Fare,
 * Tolls, Waiting, Tip, Total, pago, "Pago seguro con Stripe" (cuando el
 * pago es con tarjeta/Stripe) y "Gracias por viajar".
 * Los montos llegan ya formateados desde la hoja (money()).
 */
export interface ReceiptPngData {
  clientName: string
  dateLine: string
  routeLine: string
  fare: string
  tolls: string
  waiting: string
  tip: string
  total: string
  paymentLabel: string
  /** true cuando el pago es con tarjeta (tile Stripe): dibuja el logo
   *  oficial de Stripe y la línea "Pago seguro con Stripe". */
  card: boolean
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

export async function buildReceiptPng(d: ReceiptPngData): Promise<Blob> {
  const W = 780
  const M = 56 // margen lateral
  const stripeImg = d.card ? await loadImage("/pay/stripe.svg") : null
  // Altura: encabezado + filas; se calcula antes de dibujar.
  let H = 96 + 3 * 52 + 30 + 4 * 56 + 66 + 52
  if (d.card) H += 54 + (stripeImg ? 56 : 0)
  H += 78
  const canvas = document.createElement("canvas")
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext("2d")
  if (!g) throw new Error("receipt_canvas_unavailable")
  g.fillStyle = "#ffffff"
  g.fillRect(0, 0, W, H)
  g.fillStyle = "#0D1B2E"
  g.textBaseline = "alphabetic"

  let y = 84
  g.font = "700 38px Arial, sans-serif"
  g.textAlign = "left"
  g.fillText("RECEIPT", M, y)
  y += 26

  const meta = (label: string, value: string) => {
    y += 52
    g.font = "600 27px Arial, sans-serif"
    g.fillStyle = "#5A6B84"
    g.textAlign = "left"
    g.fillText(label, M, y)
    g.font = "600 27px Arial, sans-serif"
    g.fillStyle = "#0D1B2E"
    g.textAlign = "right"
    g.fillText(value, W - M, y)
  }
  meta("Client", d.clientName || "—")
  meta("Date", d.dateLine || "—")
  meta("Route", d.routeLine || "—")

  y += 30
  g.strokeStyle = "#E3E9F2"
  g.lineWidth = 2
  g.beginPath(); g.moveTo(M, y); g.lineTo(W - M, y); g.stroke()

  const row = (label: string, value: string) => {
    y += 56
    g.font = "400 29px Arial, sans-serif"
    g.fillStyle = "#0D1B2E"
    g.textAlign = "left"
    g.fillText(label, M, y)
    g.textAlign = "right"
    g.fillText(value, W - M, y)
    g.strokeStyle = "#EDF1F7"
    g.beginPath(); g.moveTo(M, y + 16); g.lineTo(W - M, y + 16); g.stroke()
  }
  row("Fare", d.fare)
  row("Tolls", d.tolls)
  row("Waiting", d.waiting)
  row("Tip", d.tip)

  y += 66
  g.font = "700 34px Arial, sans-serif"
  g.fillStyle = "#0D1B2E"
  g.textAlign = "left"
  g.fillText("Total", M, y)
  g.textAlign = "right"
  g.fillText(d.total, W - M, y)

  y += 52
  g.font = "600 27px Arial, sans-serif"
  g.fillStyle = "#5A6B84"
  g.textAlign = "left"
  g.fillText("Payment", M, y)
  g.font = "600 27px Arial, sans-serif"
  g.fillStyle = "#0D1B2E"
  g.textAlign = "right"
  g.fillText(d.paymentLabel, W - M, y)

  if (d.card) {
    if (stripeImg) {
      const h = 48
      const w = (stripeImg.naturalWidth / stripeImg.naturalHeight) * h
      y += 22
      g.drawImage(stripeImg, M, y, w, h)
      y += h
    }
    y += 50
    g.font = "700 28px Arial, sans-serif"
    g.fillStyle = "#1E9E57"
    g.textAlign = "left"
    g.fillText("✓ Secure payment with Stripe", M, y)
  }

  y += 62
  g.font = "600 27px Arial, sans-serif"
  g.fillStyle = "#5A6B84"
  g.textAlign = "center"
  g.fillText("Thank you for your business.", W / 2, y)

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("receipt_png_failed"))), "image/png")
  })
}

/** Comparte la imagen por la hoja de compartir del sistema (WhatsApp,
 *  SMS, etc.) cuando el navegador lo soporta; si no, la descarga. */
export async function shareOrDownloadReceiptPng(blob: Blob, filename: string, opts?: { title?: string; text?: string }): Promise<"shared" | "downloaded"> {
  const file = new File([blob], filename, { type: "image/png" })
  const nav = navigator as Navigator & { canShare?: (data: { files: File[] }) => boolean }
  if (typeof nav.share === "function" && nav.canShare && nav.canShare({ files: [file] })) {
    /* §207: imagen sola — sin text/caption acompañante; title solo si es asunto de email. */
    await nav.share({ files: [file], ...(opts?.title ? { title: opts.title } : {}), ...(opts?.text ? { text: opts.text } : {}) })
    return "shared"
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
  return "downloaded"
}

/** §205 (Miguel, 2026-12-11 21:27-21:29 EST): el recibo que LLEGA
 *  al cliente (Text/Email/Share) es SOLO la tarjeta blanca: sin
 *  fondo azul/oscuro, sin screenshot, sin botones arriba ni abajo.
 *  Dentro de la tarjeta: Pickup / Drop-off, cada fee en su línea,
 *  total que suma, método PAID, TripProof si existe y la nota de
 *  cortesía "Thank you for your business." */
export interface WhiteReceiptData {
  code: string
  clientName: string
  dateLine: string
  pickup: string
  destination: string
  stop?: string
  pickupDetail?: string
  dropDetail?: string
  paxLine?: string
  flightLine?: string
  proofs?: string[]
  lines: Array<[string, string]>
  total: string
  paidLabel: string
  driverName?: string
}
export async function buildWhiteReceiptPng(d: WhiteReceiptData): Promise<Blob> {
  const W = 824, M = 64, CW = W - M * 2
  const meas = document.createElement("canvas").getContext("2d")
  if (!meas) throw new Error("receipt_canvas_unavailable")
  const wrap = (text: string, font: string, maxW: number): string[] => {
    meas.font = font
    const words = String(text || "—").split(/\s+/)
    const out: string[] = []; let cur = ""
    for (const w of words) {
      const t = cur ? cur + " " + w : w
      if (meas.measureText(t).width > maxW && cur) { out.push(cur); cur = w } else cur = t
    }
    if (cur) out.push(cur)
    return out.length ? out : ["—"]
  }
  const addrFont = "700 29px Arial, sans-serif"
  const pickupLines = wrap(d.pickup, addrFont, CW)
  const pickupDetailLines = d.pickupDetail ? wrap(d.pickupDetail, "600 25px Arial, sans-serif", CW) : []
  const dropDetailLines = d.dropDetail ? wrap(d.dropDetail, "600 25px Arial, sans-serif", CW) : []
  const stopLines = d.stop ? wrap(d.stop, addrFont, CW) : []
  const dropLines = wrap(d.destination, addrFont, CW)
  const proofs = d.proofs || []
  const H = 250 + 58 + (d.paxLine ? 42 : 0) + (d.flightLine ? 42 : 0)
    + 40 + pickupLines.length * 38 + (stopLines.length ? 40 + stopLines.length * 38 : 0)
    + pickupDetailLines.length * 34 + 40 + dropLines.length * 38 + dropDetailLines.length * 34 + 34 + d.lines.length * 52 + 96 + 84
    + (proofs.length ? 34 + proofs.length * 36 : 0) + 156
  const canvas = document.createElement("canvas")
  canvas.width = W; canvas.height = H
  const g = canvas.getContext("2d")
  if (!g) throw new Error("receipt_canvas_unavailable")
  g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, W, H)
  g.textAlign = "center"; g.fillStyle = "#0B1526"
  g.font = "800 46px Arial, sans-serif"; g.fillText("Island City Transit", W / 2, 84)
  g.font = "700 31px Arial, sans-serif"; g.fillStyle = "#334155"
  g.fillText("Driver: " + (d.driverName || "Miguel"), W / 2, 128)
  g.font = "600 25px Arial, sans-serif"; g.fillStyle = "#64748B"
  g.fillText("TRIP RECEIPT" + (d.code ? " · " + d.code : ""), W / 2, 168)
  g.font = "800 30px Arial, sans-serif"
  const pw = g.measureText(d.paidLabel).width + 52
  g.strokeStyle = "#0B1526"; g.lineWidth = 2.5
  g.beginPath(); g.roundRect((W - pw) / 2, 192, pw, 58, 12); g.stroke()
  g.fillStyle = "#0B1526"; g.fillText(d.paidLabel, W / 2, 231)
  let y = 250
  const row = (label: string, value: string, bold = false) => {
    y += 52
    g.textAlign = "left"; g.font = "600 26px Arial, sans-serif"; g.fillStyle = "#64748B"; g.fillText(label, M, y)
    g.textAlign = "right"; g.font = (bold ? "800" : "700") + " 28px Arial, sans-serif"; g.fillStyle = "#0B1526"; g.fillText(value, W - M, y)
  }
  const addr = (label: string, lines: string[], detail: string[] = []) => {
    y += 40
    g.textAlign = "left"; g.font = "800 24px Arial, sans-serif"; g.fillStyle = "#64748B"; g.fillText(label.toUpperCase(), M, y)
    g.font = addrFont; g.fillStyle = "#0B1526"
    for (const ln of lines) { y += 38; g.fillText(ln, M, y) }
    g.font = "600 25px Arial, sans-serif"; g.fillStyle = "#475569"
    for (const ln of detail) { y += 34; g.fillText(ln, M, y) }
  }
  const hr = () => { y += 34; g.strokeStyle = "#D7DEE9"; g.lineWidth = 2; g.beginPath(); g.moveTo(M, y); g.lineTo(W - M, y); g.stroke() }
  row("Passenger", d.clientName || "—")
  row("Date", d.dateLine || "—")
  if (d.paxLine) { y += 42; g.textAlign = "left"; g.font = "600 26px Arial, sans-serif"; g.fillStyle = "#64748B"; g.fillText(d.paxLine, M, y) }
  if (d.flightLine) { y += 42; g.textAlign = "left"; g.font = "600 26px Arial, sans-serif"; g.fillStyle = "#64748B"; g.fillText(d.flightLine, M, y) }
  addr("Pickup", pickupLines, pickupDetailLines)
  if (stopLines.length) addr("Stop", stopLines)
  addr("Drop-off", dropLines, dropDetailLines)
  hr()
  for (const [label, value] of d.lines) row(label, value)
  hr(); y += 62
  g.textAlign = "left"; g.font = "800 36px Arial, sans-serif"; g.fillStyle = "#0B1526"; g.fillText("Total", M, y)
  g.textAlign = "right"; g.font = "800 52px Arial, sans-serif"; g.fillText(d.total, W - M, y)
  y += 58; g.textAlign = "center"; g.font = "800 26px Arial, sans-serif"; g.fillStyle = "#334155"
  g.fillText("PAYMENT METHOD · " + d.paidLabel, W / 2, y)
  if (proofs.length) {
    hr(); y += 40
    g.textAlign = "left"; g.font = "800 23px Arial, sans-serif"; g.fillStyle = "#64748B"; g.fillText("TRIP PROOF", M, y)
    g.font = "600 24px Arial, sans-serif"; g.fillStyle = "#334155"
    for (const pf of proofs) { y += 36; g.fillText(pf, M, y) }
  }
  y += 62; g.textAlign = "center"; g.font = "700 29px Arial, sans-serif"; g.fillStyle = "#0B1526"
  g.fillText("Thank you for your business.", W / 2, y)
  y += 38; g.fillText("We appreciate you for riding with us.", W / 2, y)
  y += 40; g.font = "600 24px Arial, sans-serif"; g.fillStyle = "#64748B"
  g.fillText("Keep this receipt for your records.", W / 2, y)
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("receipt_png_failed"))), "image/png")
  })
}
