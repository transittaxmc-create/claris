/**
 * Perfiles de fee por plataforma (puerta única, fase 1 — Miguel,
 * 2026-11-25): lo que cada plataforma cobra por trabajo, VERIFICADO
 * contra documentos reales de la plataforma. Es la ficha contra la que
 * se cruza el fee que trae un resumen de pago leído por la cámara: si
 * cuadra, el fee se llena solo; si no cuadra, NADA se fuerza — el
 * borrador queda marcado POR CONFIRMAR.
 *
 * Hoy solo Classic Ryde tiene perfil de comisión por trabajo:
 * "Owed to Base" = 5% EXACTO de la tarifa base, verificado trabajo por
 * trabajo el 2026-11-25 (62.00→3.10 · 47.00→2.35 · 49.00→2.45 ·
 * 19.00→0.95 · 59.00→2.95). Los tolls NUNCA se descuentan: la comisión
 * es solo sobre la base (fare).
 *
 * CO-OP Drive queda SIN perfil a propósito: su cálculo de pago está en
 * PAUSA por orden de Miguel (2026-11-22) — no se inventa ni se aplica
 * nada suyo hasta que él lo levante. Las demás plataformas tampoco
 * tienen perfil por trabajo aquí (Uber/Lyft ya pagan neto de su
 * comisión; sus fees registrables son los de transferencia, otro tema).
 */
import type { Platform } from "./types"

export type PlatformFeeProfile = {
  platform: Platform
  /** Comisión como fracción de la tarifa base (fare). */
  commissionRate: number
}

export const FEE_PROFILES: Partial<Record<Platform, PlatformFeeProfile>> = {
  "Classic Ryde": { platform: "Classic Ryde", commissionRate: 0.05 },
}

/**
 * Fee de Early Pay de Classic Ryde: $10.00 POR PAGO (cuando cobra por
 * adelantado con "Get Paid Now"), verificado con el invoice 539300 del
 * 2026-11-19 ($44.03 − $10.00 = $34.03 recibidos). Es SOLO una
 * referencia para comparar cuando llega el dinero al banco: es por
 * pago, no por trabajo — NUNCA se aplica a un viaje ni se reparte
 * entre los trabajos de un pago.
 */
export const CLASSIC_EARLY_PAY_FEE = 10.0

export type FeeCheck =
  | { status: "none" }
  | { status: "ok"; expectedFee: number }
  | { status: "mismatch"; expectedFee: number }

const round2 = (n: number) => Math.round(n * 100) / 100

/** Fee que la plataforma debería cobrar por un trabajo con esta base. */
export function expectedPlatformFee(platform: Platform, fare: number): number | null {
  const profile = FEE_PROFILES[platform]
  if (!profile || !(fare > 0)) return null
  return round2(fare * profile.commissionRate)
}

/**
 * Cruza el fee que trae el documento contra el perfil de la plataforma.
 * Tolerancia de 1 centavo (redondeos de la plataforma). Sin perfil o
 * sin base no hay cruce posible: "none" y el fee del documento NO se
 * aplica (no se inventa nada).
 */
export function checkFeeAgainstProfile(platform: Platform, fare: number, docFee: number): FeeCheck {
  const expected = expectedPlatformFee(platform, fare)
  if (expected == null) return { status: "none" }
  return Math.abs(docFee - expected) <= 0.01
    ? { status: "ok", expectedFee: expected }
    : { status: "mismatch", expectedFee: expected }
}
