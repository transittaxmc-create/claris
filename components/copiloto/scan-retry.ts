/**
 * §267 (Miguel, 2026-12-15 08:33 EST): voucher con Gemini → banner
 * genérico «Could not analyze document» y formulario en blanco.
 *
 * Causa raíz: el presupuesto de reintentos del servidor no tenía
 * techo. Tres intentos con abort a los 25 s, y el corte de 50 s se
 * revisaba DESPUÉS de cada intento: 25 + 25 + 25 = 75 s contra los
 * 60 s de maxDuration de la función. Vercel mataba la respuesta SIN
 * JSON (504 de plataforma) y el cliente, sin json.error que enseñar,
 * caía al mensaje genérico — la causa exacta se perdía, contra la
 * ley §260. Gemini además devuelve 503 intermitente en imagen
 * (probado en vivo 2026-12-15 con voucher sintético redactado:
 * 503, 503, luego lectura correcta en ~8 s) y los reintentos iban
 * pegados, sin espera.
 *
 * Regla general (cualquier lector, cualquier documento): ningún
 * intento arranca si no cabe entero dentro del deadline; entre
 * intentos transitorios se espera con backoff; y el banner de fallo
 * siempre nombra lector + causa exacta, nunca el genérico solo.
 */

/** Techo total de lectura en el servidor, con margen bajo maxDuration=60. */
export const SCAN_DEADLINE_MS = 45000
/** Abort por intento: una lectura sana tarda ~4–9 s; 20 s ya es cuelgue. */
export const SCAN_ATTEMPT_TIMEOUT_MS = 20000
/** Mínimo que debe quedar para que valga la pena arrancar otro intento. */
export const SCAN_MIN_ATTEMPT_MS = 5000

/**
 * Timeout del próximo intento según el tiempo ya gastado, o null si
 * ya no cabe: en ese caso la ruta devuelve SU error JSON con la
 * causa, en vez de morir sin JSON en la puerta de la plataforma.
 */
export function scanAttemptTimeoutMs(elapsedMs: number): number | null {
  const remaining = SCAN_DEADLINE_MS - Math.max(0, elapsedMs)
  if (remaining < SCAN_MIN_ATTEMPT_MS) return null
  return Math.min(SCAN_ATTEMPT_TIMEOUT_MS, remaining)
}

/** Espera entre intentos transitorios (5xx / caída): 1 s, 2 s, 4 s máx. */
export function scanBackoffMs(attemptIndex: number): number {
  const n = Math.max(1, Math.floor(attemptIndex) || 1)
  return Math.min(4000, 1000 * 2 ** (n - 1))
}

/**
 * Texto exacto del banner cuando la lectura no llegó: lector +
 * causa (error del servidor tal cual, HTTP sin JSON, o conexión
 * caída). Nunca «Could not analyze document» a secas (§260).
 */
export function scanFailureMessage(input: {
  readerName: string
  status?: number | null
  serverError?: string | null
  fetchFailed?: boolean
}): string {
  const reader = input.readerName || "The AI reader"
  const serverError = typeof input.serverError === "string" ? input.serverError.trim() : ""
  if (serverError) return serverError
  if (input.fetchFailed || !input.status) {
    return `${reader} could not be reached — the connection dropped before the photo was read. Check the connection and try again, or choose another AI reader.`
  }
  return `${reader} could not read the photo — the server answered HTTP ${input.status} without a readable result (the reading may have timed out). Try again or choose another AI reader.`
}
