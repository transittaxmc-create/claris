/**
 * Barcode del recibo — Code 39 del número real del recibo, con el
 * valor legible bajo las barras (diseño de ChatGPT escogido por
 * Miguel, 2026-12-01 ~19:58 EST). Solo estilos en línea: el bloque
 * viaja intacto cuando el documento del recibo se copia a la
 * ventana de impresión (trip-receipt-print) y cuando la hoja
 * térmica se imprime (trip-receipt). Fondo blanco y barras negras
 * siempre: un barcode se lee por contraste, no sigue el tema.
 */
import { CODE39_HEIGHT, code39SvgPath } from "@/lib/crm/barcode"

export function ReceiptBarcode({
  value,
  width = "52mm",
  height = "12mm",
}: {
  value: string
  width?: string
  height?: string
}) {
  const bc = code39SvgPath(value)
  if (!bc) return null
  return (
    <span style={{ display: "inline-block", background: "#fff", padding: "1.5mm 2mm 1mm", lineHeight: 1 }}>
      <svg
        viewBox={`0 0 ${bc.total} ${CODE39_HEIGHT}`}
        width={width}
        height={height}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Barcode ${bc.text}`}
        style={{ display: "block" }}
      >
        <rect x="0" y="0" width={bc.total} height={CODE39_HEIGHT} fill="#fff" />
        <path d={bc.d} fill="#000" />
      </svg>
      <span
        style={{
          display: "block",
          textAlign: "center",
          fontFamily: "ui-monospace, Menlo, monospace",
          fontSize: 9,
          letterSpacing: 2,
          marginTop: 1,
          color: "#000",
        }}
      >
        {bc.text}
      </span>
    </span>
  )
}
