import "server-only"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"

/**
 * LA LLAVE DE TOMTOM — lectura SOLO server-side (manual §66/§67).
 * Orden de fuentes:
 *  1. La variable de entorno TOMTOM_API_KEY (si el despliegue la
 *     define, manda ella).
 *  2. La llave que Miguel guardó en Settings → TomTom: vive en su
 *     fila de crm_settings (dentro del jsonb del vehículo, campo
 *     reservado tomtomApiKey) y SOLO se lee aquí, en el servidor,
 *     con SU sesión verificada. La ruta de estado la quita de la
 *     bajada al cliente y la preserva al guardar el vehículo, así
 *     que el navegador nunca la recibe de vuelta.
 * Nunca se devuelve la llave en ninguna respuesta: quien llama
 * recibe la ruta/las teselas ya hechas, o { configured }.
 */
export async function getTomTomKey(): Promise<string> {
  const env = (process.env.TOMTOM_API_KEY ?? "").trim()
  if (env) return env
  try {
    const supabase = await crmSupabaseServer()
    if (!supabase) return ""
    const { data, error } = await supabase.auth.getClaims()
    const userId = (data?.claims as { sub?: string } | undefined)?.sub
    if (error || !userId) return ""
    const { data: row } = await supabase
      .from("crm_settings")
      .select("vehicle")
      .eq("user_id", userId)
      .maybeSingle()
    const vehicle = (row as { vehicle?: Record<string, unknown> } | null)?.vehicle
    const key = vehicle?.tomtomApiKey
    return typeof key === "string" ? key.trim() : ""
  } catch {
    return ""
  }
}
