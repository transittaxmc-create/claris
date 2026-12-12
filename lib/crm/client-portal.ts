// §179 portal seguro cliente (Miguel 2026-12-11 12:22 EST):
// suspender documentos por WhatsApp; link único por cliente,
// vence en 24 HORAS EXACTAS desde creado, tras vencimiento no
// abre ni sube, renovar = link nuevo solo por orden de Miguel.
// Filtro: tipo/tamaño, escaneo, cuarentena si falla o es disparate;
// solo verificado safe entra a la bóveda elegida (pendiente:
// Proton/Microsoft/local — hasta elegir, ningún documento delicado
// se guarda en servidor; queda en cuarentena de metadatos y aviso).
export const PORTAL_TTL_MS = 24 * 60 * 60 * 1000
export const portalExpiresAt = (createdAtMs: number) => new Date(createdAtMs + PORTAL_TTL_MS).toISOString()
export const portalLinkLive = (expiresAtIso: string, nowMs = Date.now()) =>
  Number.isFinite(Date.parse(expiresAtIso)) && nowMs < Date.parse(expiresAtIso)

const ALLOWED = new Set(["application/pdf", "image/jpeg", "image/png", "image/heic", "image/webp"])
export function portalFileVerdict(mime: string, size: number): { verdict: "quarantine" | "reject"; reason: string } {
  if (!ALLOWED.has(mime)) return { verdict: "reject", reason: "type_not_allowed" }
  if (!size || size > 25 * 1024 * 1024) return { verdict: "reject", reason: "size_not_allowed" }
  // Sin escáner antivirus conectado todavía: todo entra a
  // cuarentena, nunca directo a la bóveda. Safe = escaneo limpio
  // + OCR/clasificación + bóveda elegida por Miguel.
  return { verdict: "quarantine", reason: "awaiting_scan_and_vault_choice" }
}

// Auditoría integral 2026-12-12 (Vera): el portal NO sube el
// archivo todavía (solo metadatos) — cerrado a clientes hasta que
// Miguel elija bóveda y exista upload real. Nada de «Received»
// falso: botón bloqueado y servidor responde portal_not_available.
export const PORTAL_UPLOAD_ENABLED = false

// OTP: máximo 5 intentos FALLIDOS por link+IP en una hora. Antes
// se contaban subidas exitosas (20) y adivinar era ilimitado.
export const PORTAL_OTP_MAX_FAILED_PER_HOUR = 5
export const portalOtpBlocked = (failedLastHour: number) =>
  failedLastHour >= PORTAL_OTP_MAX_FAILED_PER_HOUR

// Dueño: un clientId solo vale si la ficha es del mismo user_id
// de la sesión/link. Cliente de otro dueño = rechazo.
export function portalClientBelongsToOwner(
  client: { user_id?: string | null } | null | undefined,
  ownerId: string,
): boolean {
  return !!client && !!ownerId && client.user_id === ownerId
}
