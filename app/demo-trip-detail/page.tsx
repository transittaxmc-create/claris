import type { Metadata } from "next"
import { DemoTripDetail } from "./demo"

/* Pantalla de PRUEBA del Trip Detail con una reservación de ejemplo.
   Vive solo en la rama de vista previa: no lee ni escribe la nube, no
   guarda nada y no envía mensajes. */
export const metadata: Metadata = { title: "Trip Detail — demo", robots: { index: false, follow: false } }

export default function Page() {
  return <DemoTripDetail />
}
