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
  g.fillText("RECIBO", M, y)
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
  meta("Cliente", d.clientName || "—")
  meta("Fecha", d.dateLine || "—")
  meta("Ruta", d.routeLine || "—")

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
  g.fillText("Pago", M, y)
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
    g.fillText("✓ Pago seguro con Stripe", M, y)
  }

  y += 62
  g.font = "600 27px Arial, sans-serif"
  g.fillStyle = "#5A6B84"
  g.textAlign = "center"
  g.fillText("Gracias por viajar", W / 2, y)

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("receipt_png_failed"))), "image/png")
  })
}

/** Comparte la imagen por la hoja de compartir del sistema (WhatsApp,
 *  SMS, etc.) cuando el navegador lo soporta; si no, la descarga. */
export async function shareOrDownloadReceiptPng(blob: Blob, filename: string): Promise<"shared" | "downloaded"> {
  const file = new File([blob], filename, { type: "image/png" })
  const nav = navigator as Navigator & { canShare?: (data: { files: File[] }) => boolean }
  if (typeof nav.share === "function" && nav.canShare && nav.canShare({ files: [file] })) {
    await nav.share({ files: [file], title: "Recibo" })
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

/** §194 (Miguel, 2026-12-11): el recibo que viaja al cliente es la
 *  MISMA pantalla oscura de su foto (fondo oscuro, total verde,
 *  pastilla PAID · método), como IMAGEN — el cliente lo ve como un
 *  recibo de verdad en su pantalla, no líneas de texto sueltas. */
export interface DarkReceiptData {
  code: string
  clientName: string
  dateLine: string
  pickup: string
  destination: string
  lines: Array<[string, string]>
  total: string
  paidLabel: string
  driverName?: string
}
export async function buildDarkReceiptPng(d: DarkReceiptData): Promise<Blob> {
  const W = 824, M = 48
  const H = 300 + d.lines.length * 54 + 320
  const canvas = document.createElement("canvas")
  canvas.width = W; canvas.height = H
  const g = canvas.getContext("2d")
  if (!g) throw new Error("receipt_canvas_unavailable")
  g.fillStyle = "#0A1628"; g.fillRect(0, 0, W, H)
  g.fillStyle = "#FFFFFF"
  const rr = (x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill() }
  rr(24, 24, W - 48, H - 48, 28)
  g.textAlign = "center"; g.fillStyle = "#0B1526"
  g.font = "800 44px Arial, sans-serif"; g.fillText("Island City Transit", W / 2, 104)
  g.font = "700 30px Arial, sans-serif"; g.fillStyle = "#334155"; g.fillText("Driver: " + (d.driverName || "Miguel"), W / 2, 146)
  g.font = "600 24px Arial, sans-serif"; g.fillStyle = "#64748B"; g.fillText("TRIP RECEIPT · " + d.code, W / 2, 186)
  // pastilla PAID
  g.font = "800 32px Arial, sans-serif"
  const pw = g.measureText(d.paidLabel).width + 56
  g.fillStyle = "#1E9E57"; rr((W - pw) / 2, 214, pw, 62, 14)
  g.fillStyle = "#FFFFFF"; g.fillText(d.paidLabel, W / 2, 256)
  let y = 340
  const meta = (label: string, value: string) => {
    g.textAlign = "left"; g.font = "600 25px Arial, sans-serif"; g.fillStyle = "#64748B"; g.fillText(label, M + 16, y)
    g.textAlign = "right"; g.font = "700 27px Arial, sans-serif"; g.fillStyle = "#0B1526"
    const v = value.length > 34 ? value.slice(0, 33) + "…" : value
    g.fillText(v, W - M - 16, y); y += 52
  }
  meta("Passenger", d.clientName || "—")
  meta("Date", d.dateLine || "—")
  meta("Pickup", d.pickup || "—")
  meta("Destination", d.destination || "—")
  y += 8; g.strokeStyle = "#D7DEE9"; g.lineWidth = 2
  g.beginPath(); g.moveTo(M + 16, y); g.lineTo(W - M - 16, y); g.stroke(); y += 48
  for (const [label, value] of d.lines) meta(label, value)
  y += 6; g.beginPath(); g.moveTo(M + 16, y); g.lineTo(W - M - 16, y); g.stroke(); y += 66
  g.textAlign = "left"; g.font = "800 38px Arial, sans-serif"; g.fillStyle = "#0B1526"; g.fillText("Total", M + 16, y)
  g.textAlign = "right"; g.font = "800 52px Arial, sans-serif"; g.fillStyle = "#2FBF4B"; g.fillText(d.total, W - M - 16, y)
  y += 64; g.textAlign = "center"; g.font = "600 26px Arial, sans-serif"; g.fillStyle = "#334155"
  g.fillText("Thank you for riding with us", W / 2, y)
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("receipt_png_failed"))), "image/png")
  })
}
