/**
 * Versioned, platform-specific income scan contract.
 *
 * Keep this separate from Expense / ReceiptMeta: platform earnings are
 * income records, not expenses, and their line-item semantics must survive
 * the trip from AI extraction to the ledger.
 */
import type { Platform, Trip } from "./types"

export type IncomePlatform = "uber" | "lyft" | "doordash" | "instacart" | "other" | "unknown"
export type IncomeDocumentType =
  | "trip_receipt"
  | "trip_summary"
  | "earnings_summary"
  | "weekly_statement"
  | "adjustment"
  | "voucher"
  | "unknown"

export const INCOME_CATEGORIES = [
  "Rideshare Earnings",
  "Delivery Earnings",
  "Medical Transportation Revenue",
  "Platform Earnings",
  "Toll Reimbursement",
  "Adjustments",
  "Other Income",
] as const

export type IncomeCategory = (typeof INCOME_CATEGORIES)[number] | (string & {})

export function suggestIncomeCategory(input: { platform?: IncomePlatform; documentType?: IncomeDocumentType; lineItems?: PlatformIncomeLine[] }): IncomeCategory {
  if (input.documentType === "voucher") return "Medical Transportation Revenue"
  if (input.documentType === "adjustment") return "Adjustments"
  if (input.lineItems?.length && input.lineItems.every((line) => line.kind === "toll")) return "Toll Reimbursement"
  if (input.platform === "uber" || input.platform === "lyft") return "Rideshare Earnings"
  if (input.platform === "doordash" || input.platform === "instacart") return "Delivery Earnings"
  if (input.documentType === "earnings_summary" || input.documentType === "weekly_statement") return "Platform Earnings"
  return "Other Income"
}

export type IncomeLineKind =
  | "base_fare"
  | "tip"
  | "bonus"
  | "incentive"
  | "surge"
  | "toll"
  | "fee"
  | "deduction"
  | "adjustment"
  | "tax"
  | "other"
  | "unknown"

export interface PlatformIncomeLine {
  id: string
  label: string
  kind: IncomeLineKind
  /** Signed amount in the source currency; never silently reclassified. */
  amount: number
  currency?: string
  note?: string
  confidence?: number
}

export interface PlatformIncomeDraft {
  duplicateKey?: string
  detectedPlatform?: IncomePlatform
  userCorrectedPlatform?: IncomePlatform
  reviewedByUser?: boolean
  reviewedAt?: string
  reviewNote?: string
  evidence?: {
    bucket: "crm-client-photos"
    path: string
    sha256: string
    mimeType: string
    byteSize: number
    savedAt: string
  }
  /**
   * §130 (Miguel, 2026-12-08): la captura ORIGINAL vive primero en ESTE
   * teléfono (income-evidence-store.ts) — el registro nunca depende de
   * la subida para existir. onDevice dice que el original quedó en el
   * aparato; cloudUploaded dice que la copia de la nube (la legible más
   * grande que cabe por la puerta, §129) ya subió — al guardar o en la
   * subida diferida de fin del día. El indicador del REGISTER sale de
   * aquí y de `evidence`.
   */
  localEvidence?: {
    onDevice: boolean
    cloudUploaded: boolean
    originalMimeType?: string
    originalByteSize?: number
  }
  schemaVersion: 1
  platform: IncomePlatform
  incomeCategory?: IncomeCategory
  platformIdentified: boolean
  platformEvidence?: string
  documentType: IncomeDocumentType
  date?: string
  time?: string
  requestTime?: string
  timeToPickup?: string
  pickupTime?: string
  dropoffTime?: string
  startTime?: string
  endTime?: string
  voucherNo?: string
  confirmationNo?: string
  referenceId?: string
  amountDerivedFromLineItems?: boolean
  pickup?: string
  dropoff?: string
  durationMinutes?: number
  distance?: number
  distanceUnit?: "mi" | "km" | "unknown"
  tripId?: string
  lineItems: PlatformIncomeLine[]
  grossAmount?: number
  deductionsTotal?: number
  netAmount?: number
  displayedTotal?: number
  currency?: string
  /** Only reconcile when the source explicitly says what the line items total. */
  reconcileBasis?: "gross" | "net" | "displayed" | null
  unrecognizedFields: string[]
  uncertainFields: string[]
  confidence?: number
  sourceText?: string
}

export interface IncomeReconciliation {
  status: "not_comparable" | "balanced" | "discrepancy"
  lineItemsCents: number
  expectedCents: number | null
  differenceCents: number | null
  requiresReview: boolean
}

export function toCents(value: unknown): number | null {
  const n = Number(value)
  if (!Number.isFinite(n)) return null
  return Math.round((n + Number.EPSILON) * 100)
}

export function reconcilePlatformIncome(draft: PlatformIncomeDraft): IncomeReconciliation {
  const lineItemsCents = draft.lineItems.reduce((sum, item) => {
    if (draft.reconcileBasis === "gross" && ["deduction", "fee", "tax"].includes(item.kind)) return sum
    return sum + (toCents(item.amount) ?? 0)
  }, 0)
  const expected =
    draft.reconcileBasis === "gross"
      ? draft.grossAmount
      : draft.reconcileBasis === "net"
        ? draft.netAmount
        : draft.reconcileBasis === "displayed"
          ? draft.displayedTotal
          : undefined
  const expectedCents = expected == null ? null : toCents(expected)
  if (expectedCents == null) {
    return { status: "not_comparable", lineItemsCents, expectedCents: null, differenceCents: null, requiresReview: draft.uncertainFields.length > 0 || draft.lineItems.length > 0 }
  }
  const differenceCents = lineItemsCents - expectedCents
  return {
    status: differenceCents === 0 ? "balanced" : "discrepancy",
    lineItemsCents,
    expectedCents,
    differenceCents,
    requiresReview: differenceCents !== 0 || draft.uncertainFields.length > 0,
  }
}

export function platformIncomeDuplicateKey(input: {
  platform: IncomePlatform
  documentType: IncomeDocumentType
  date?: string
  tripId?: string
  displayedTotal?: number
  imageHash?: string
}): string {
  const platform = input.platform || "unknown"
  const imageHash = String(input.imageHash || "").trim().toLowerCase()
  if (imageHash) return `image:${imageHash}`
  const tripId = String(input.tripId || "").trim().toLowerCase()
  if (tripId) return `trip:${platform}:${tripId}`
  const cents = toCents(input.displayedTotal)
  return [
    "semantic",
    platform,
    input.documentType || "unknown",
    String(input.date || "").slice(0, 10),
    cents == null ? "no-total" : String(cents),
  ].join(":")
}

export function isPlatformIncomeDuplicate(
  existing: Array<{ duplicateKey?: string }>,
  candidate: Parameters<typeof platformIncomeDuplicateKey>[0],
): boolean {
  const key = platformIncomeDuplicateKey(candidate)
  return existing.some((item) => item?.duplicateKey === key)
}

// ---------------------------------------------------------------------------
// §126 (Miguel, 2026-12-08): un escaneo de ingreso que ES un viaje también
// nace como Trip del REGISTER. Hasta hoy el escaneo solo caía en el inbox
// de revisión y NO sumaba en ningún total — el header del día y la tarjeta
// de la plataforma salen SOLO de los viajes. Ahora el viaje nace en el
// mismo guardado, con el monto y su desglose poblados en los campos del
// registro (FARE / TIPS / TOLL / PLATFORM FEE), enlazado al ítem del inbox
// por raw.platformIncomeId. El inbox sigue siendo la evidencia en revisión;
// el viaje es la única fuente de los totales (el ingreso se cuenta UNA vez,
// en su origen). Los documentos de PERÍODO (resumen de ganancias, estado
// semanal, ajustes) NO son un viaje: quedan solo en el inbox, porque su
// dinero llega viaje a viaje — crearles un viaje contaría dos veces.
// ---------------------------------------------------------------------------

const round2cents = (n: number): number => {
  const value = Number(n)
  if (!Number.isFinite(value)) return 0
  const abs = Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100
  return value < 0 ? -abs : abs
}

/** Plataforma del REGISTER (con su logo y su grupo) de una plataforma de ingreso. */
export function registerPlatformForIncome(platform: IncomePlatform): Platform {
  switch (platform) {
    case "uber":
      return "Uber"
    case "lyft":
      return "Lyft"
    case "doordash":
      return "Dasher"
    case "instacart":
      return "Spark Driver"
    default:
      return "Other"
  }
}

/**
 * ¿El documento escaneado ES un solo viaje? Solo esos nacen como Trip.
 * Un "unknown" con evidencia de viaje (recogida / dejada / id de viaje /
 * voucher) también cuenta: la foto es de un viaje aunque la IA no haya
 * sabido clasificar el documento.
 */
export function isTripLikeIncomeDraft(draft: PlatformIncomeDraft): boolean {
  if (!draft) return false
  if (draft.documentType === "trip_receipt" || draft.documentType === "trip_summary" || draft.documentType === "voucher") return true
  if (draft.documentType === "unknown") return Boolean(draft.pickup || draft.dropoff || draft.tripId || draft.voucherNo)
  return false
}

export type IncomeTripAmounts = {
  /** FARE del registro: la base del bruto, sin tips ni peaje. */
  earnings: number
  tips: number
  toll: number
  /** Lo retenido por la plataforma (fees / deducciones / impuestos), positivo. */
  platformFee: number
}

/**
 * Reparte el dinero del documento en los campos del viaje de modo que las
 * fórmulas del REGISTER reproduzcan el documento: grossOf = earnings +
 * extraCash(0) + tips + toll (el peaje NO suma en Uber/Lyft, regla de
 * Miguel 2026-10-19) y netOf = bruto − platformFee.
 *
 * Prioridad de fuentes, sin inventar: bruto = grossAmount del documento o
 * la suma de las líneas positivas; retención = deductionsTotal o la suma
 * de las líneas negativas. Si falta una de las dos, se deriva de la otra
 * con el monto que Miguel revisó y guardó (fallbackAmount = el total del
 * ítem del inbox). Si no hay ninguna, todo el monto es FARE.
 */
export function incomeTripAmounts(draft: PlatformIncomeDraft, fallbackAmount: number): IncomeTripAmounts {
  const lines = Array.isArray(draft?.lineItems) ? draft.lineItems : []
  const sumKind = (kind: IncomeLineKind) =>
    round2cents(lines.filter((l) => l.kind === kind).reduce((s, l) => s + (Number(l.amount) || 0), 0))
  const tips = Math.max(0, sumKind("tip"))
  const toll = Math.max(0, sumKind("toll"))
  const positive = round2cents(lines.filter((l) => (Number(l.amount) || 0) > 0).reduce((s, l) => s + (Number(l.amount) || 0), 0))
  const negativeAbs = round2cents(Math.abs(lines.filter((l) => (Number(l.amount) || 0) < 0).reduce((s, l) => s + (Number(l.amount) || 0), 0)))
  const netTarget = round2cents(Number(fallbackAmount) || 0)

  let gross: number | null = null
  let fee: number | null = null
  if (draft.grossAmount != null && Number.isFinite(Number(draft.grossAmount))) gross = round2cents(Number(draft.grossAmount))
  else if (lines.length) gross = positive
  if (draft.deductionsTotal != null && Number.isFinite(Number(draft.deductionsTotal))) fee = round2cents(Math.abs(Number(draft.deductionsTotal)))
  else if (lines.length) fee = negativeAbs
  if (gross == null && fee == null) {
    gross = netTarget
    fee = 0
  } else if (gross == null) {
    gross = round2cents(netTarget + (fee ?? 0))
  } else if (fee == null) {
    fee = round2cents(Math.max(0, gross - netTarget))
  }

  const grossFinal: number = gross ?? netTarget
  const feeFinal: number = fee ?? 0
  const platform = registerPlatformForIncome(draft.platform)
  const tollCounts = platform !== "Uber" && platform !== "Lyft"
  const earnings = round2cents(grossFinal - tips - (tollCounts ? toll : 0))
  return { earnings, tips, toll, platformFee: feeFinal }
}

/**
 * §129 (Miguel, 2026-12-08, en vivo ~14:36 EST): CIERRE DEL DESGLOSE.
 * El lector de IA a veces devuelve solo el total exhibido y deja
 * grossAmount / deductionsTotal / netAmount en null AUNQUE el documento
 * trae cada línea visible (caso real: Trip Details de Uber — Fare $18.80
 * + Toll $14.79 = Trip balance $33.59 — y el formulario abrió con Gross,
 * Deductions y Net VACÍOS). Esta función completa el desglose con la
 * MISMA aritmética que incomeTripAmounts usa al nacer el viaje, sin
 * inventar ni una línea: bruto = suma de las líneas positivas;
 * deducciones = suma de las retenciones (líneas negativas, 0 si el
 * documento no muestra ninguna); neto = bruto − deducciones. Y fija la
 * base de reconciliación cuando la suma firmada de las líneas ES
 * exactamente un total que el documento exhibe (centavo a centavo) —
 * eso es verificación, no adivinanza. Nunca pisa un valor que el lector
 * sí trajo. Sin líneas visibles no hay nada que derivar: se devuelve el
 * borrador intacto y manda el camino de siempre (el total exhibido).
 */
export function completeIncomeTotals(draft: PlatformIncomeDraft): PlatformIncomeDraft {
  const lines = Array.isArray(draft?.lineItems) ? draft.lineItems : []
  if (!lines.length) return draft
  const positive = round2cents(lines.filter((l) => (Number(l.amount) || 0) > 0).reduce((s, l) => s + (Number(l.amount) || 0), 0))
  const negativeAbs = round2cents(Math.abs(lines.filter((l) => (Number(l.amount) || 0) < 0).reduce((s, l) => s + (Number(l.amount) || 0), 0)))
  let grossAmount = draft.grossAmount
  let deductionsTotal = draft.deductionsTotal
  let netAmount = draft.netAmount
  let reconcileBasis = draft.reconcileBasis
  let changed = false
  if (grossAmount == null && positive > 0) {
    grossAmount = positive
    changed = true
  }
  if (deductionsTotal == null) {
    deductionsTotal = negativeAbs
    changed = true
  }
  if (netAmount == null && grossAmount != null) {
    netAmount = round2cents(grossAmount - (deductionsTotal ?? 0))
    changed = true
  }
  if (reconcileBasis == null) {
    const signed = round2cents(positive - negativeAbs)
    if (draft.displayedTotal != null && signed === round2cents(draft.displayedTotal)) reconcileBasis = "displayed"
    else if (netAmount != null && signed === round2cents(netAmount)) reconcileBasis = "net"
    else if (grossAmount != null && positive === round2cents(grossAmount)) reconcileBasis = "gross"
    if (reconcileBasis != null) changed = true
  }
  if (!changed) return draft
  return { ...draft, grossAmount, deductionsTotal, netAmount, reconcileBasis }
}

/**
 * §129 — LA PUERTA DE LA PLATAFORMA PARA EL ARCHIVO DE EVIDENCIA.
 * La ruta /api/crm/platform-income/evidence corre como función de
 * Vercel, y Vercel rechaza en la puerta cualquier cuerpo de petición
 * mayor de ~4.5 MB — con una respuesta SIN JSON, antes de que la ruta
 * se ejecute. El escáner enviaba la foto ORIGINAL como data URL en el
 * JSON: una foto de iPhone a resolución completa (3–6 MB → 4–9 MB en
 * base64) moría en esa puerta y el cliente solo podía enseñar el
 * mensaje genérico «Private screenshot archive failed» (la respuesta
 * no traía el error de la ruta porque la ruta nunca corrió). Por eso
 * el MISMO fallo del 2026-12-07: no era el bucket — las demás subidas
 * al mismo bucket (fotos del CRM reducidas a 1024px) siempre cupieron.
 * Regla: el original se archiva tal cual SOLO si cabe con margen; si
 * no, se archiva la copia legible más grande que sí cabe — la captura
 * queda guardada siempre, nunca se pierde en la puerta.
 */
export const EVIDENCE_ARCHIVE_MAX_DATA_URL = 4_000_000

export function evidenceArchiveTooLarge(dataUrl: unknown): boolean {
  return typeof dataUrl === "string" && dataUrl.length > EVIDENCE_ARCHIVE_MAX_DATA_URL
}

/**
 * §128 (Miguel, 2026-12-08, llamada 13:39–13:42 EST): el escaneo hecho al
 * TERMINAR el viaje de TODAY se añade a ESE MISMO viaje — el que ya tiene
 * las capturas de pickup y dropoff — en vez de crear otra transacción.
 * Esta función funde el recibo en el viaje abierto: los montos del
 * documento (FARE / TIPS / TOLL / PLATFORM FEE, con el mismo reparto de
 * incomeTripAmounts) entran en los campos del viaje abierto; pickup y
 * dropoff del viaje abierto MANDAN (solo se rellenan desde el recibo si
 * están vacíos); la plataforma del recibo se aplica SOLO si el documento
 * la evidencia (la misma puerta única del flujo de despacho, 2026-11-25:
 * sin evidencia, el borrador conserva la plataforma que Miguel tocó).
 * El viaje queda enlazado al ítem del inbox por raw.platformIncomeId —
 * el mismo enlace de §126 — así el ingreso se cuenta UNA vez y re-escanear
 * el mismo recibo nunca lo duplica: si el viaje ya lleva un enlace, la
 * función no toca nada.
 */
export function applyIncomeScanToOpenTrip(
  openTrip: Trip,
  input: { entryId: string; amount: number; draft: PlatformIncomeDraft },
): Trip {
  const existingRaw = (openTrip.raw ?? {}) as { platformIncomeId?: unknown }
  if (existingRaw.platformIncomeId) return openTrip
  const draft = input.draft
  const amounts = incomeTripAmounts(draft, input.amount)
  const identified = draft.platformIdentified && draft.platform !== "unknown"
  const next: Trip = {
    ...openTrip,
    earnings: amounts.earnings,
    tips: amounts.tips,
    toll: amounts.toll,
    platformFee: amounts.platformFee,
    isVoucher: openTrip.isVoucher || draft.documentType === "voucher",
  }
  if (identified) next.platform = registerPlatformForIncome(draft.platform)
  if (!next.pickup && draft.pickup) next.pickup = draft.pickup
  if (!next.dropoff && draft.dropoff) next.dropoff = draft.dropoff
  if (!next.ref) next.ref = draft.tripId || draft.voucherNo || draft.confirmationNo || draft.referenceId || ""
  next.raw = {
    ...(openTrip.raw ?? {}),
    source: "today-open-trip+platform-income-scan",
    platformIncomeId: input.entryId,
    ...(draft.duplicateKey ? { incomeDuplicateKey: draft.duplicateKey } : {}),
  }
  return next
}

// ---------------------------------------------------------------------------
// §128 — APRENDIZAJE DE HUELLAS (regla permanente de Miguel para el
// escáner): cada escaneo de ingreso que Miguel guarda con su plataforma
// confirmada enseña la huella de esa plataforma — las palabras distintivas
// de su evidencia y de su texto fuente. Cuando un escaneo nuevo llega sin
// plataforma identificada, la huella aprendida la reconoce y el formulario
// abre ya poblado con esa plataforma (y su logo), con más certeza en cada
// escaneo. La huella vive SOLO en este aparato (localStorage), igual que
// lo aprendido de la autocategorización (auto-categorize.ts). El acierto
// exige al menos 2 palabras distintivas compartidas y un ganador único:
// ante la duda, no se adivina ninguna plataforma.
// ---------------------------------------------------------------------------

export interface LearnedIncomeFingerprint {
  platform: IncomePlatform
  tokens: string[]
  /** §128 — el FORMATO aprendido: etiqueta normalizada → campo del formulario. */
  labels: Record<string, IncomeLineKind>
  /** Escaneos confirmados/guardados que alimentan esta huella. */
  scans: number
  savedAt: string
}

export const LEARNED_INCOME_FINGERPRINTS_KEY = "claris_income_fingerprints_v1"

const FINGERPRINT_STOPWORDS = new Set([
  "trip", "fare", "total", "amount", "receipt", "earnings", "payment", "driver",
  "with", "from", "your", "this", "that", "have", "been", "will", "just",
  "completed", "pickup", "dropoff", "airport", "street", "avenue", "minutes",
  "miles", "time", "date", "card", "cash", "paid", "price", "charge",
  "charges", "service", "services", "the", "and", "for", "you", "are",
  "per", "via", "inc", "llc", "help", "support", "rider", "rides",
])

/** Palabras distintivas de la evidencia/texto de un documento escaneado. */
export function incomeFingerprintTokens(draft: PlatformIncomeDraft): string[] {
  const text = `${draft?.platformEvidence || ""} ${draft?.sourceText || ""}`.toLowerCase()
  const seen = new Set<string>()
  const tokens: string[] = []
  for (const raw of text.split(/[^a-z0-9]+/)) {
    if (raw.length < 4 || FINGERPRINT_STOPWORDS.has(raw) || seen.has(raw)) continue
    seen.add(raw)
    tokens.push(raw)
    if (tokens.length >= 24) break
  }
  return tokens
}

/** Clave comparable de una etiqueta de línea ("Trip fare:" → "trip fare"). */
export function incomeLabelKey(label: string): string {
  return (label || "").toLowerCase().replace(/\s+/g, " ").replace(/:$/, "").trim()
}

/**
 * Enseña (o refuerza) la huella de una plataforma con un documento
 * confirmado por Miguel: palabras distintivas (identidad) Y el mapa de
 * etiquetas del formato (qué etiqueta de ESA plataforma es el fare, el
 * tip, el toll, el fee). Cada guardado confirmado suma un escaneo a la
 * huella — la barra de Miguel: a la tercera vez el formulario se puebla
 * solo, sin corregir ni buscar campos.
 */
export function learnIncomeFingerprint(
  list: LearnedIncomeFingerprint[],
  draft: PlatformIncomeDraft,
  platform: IncomePlatform,
  nowIso: string,
): LearnedIncomeFingerprint[] {
  if (!platform || platform === "unknown") return list
  const tokens = incomeFingerprintTokens(draft)
  const labels: Record<string, IncomeLineKind> = {}
  for (const li of draft?.lineItems ?? []) {
    const key = incomeLabelKey(li?.label ?? "")
    if (key.length < 2 || !li?.kind || li.kind === "unknown" || li.kind === "other") continue
    labels[key] = li.kind
  }
  if (tokens.length === 0 && Object.keys(labels).length === 0) return list
  const existing = list.find((f) => f.platform === platform)
  const merged = Array.from(new Set([...(existing?.tokens ?? []), ...tokens])).slice(0, 40)
  const entry: LearnedIncomeFingerprint = {
    platform,
    tokens: merged,
    labels: { ...(existing?.labels ?? {}), ...labels },
    scans: (existing?.scans ?? 0) + 1,
    savedAt: nowIso,
  }
  return [...list.filter((f) => f.platform !== platform), entry]
}

/**
 * Reconoce la plataforma de un documento SIN identificar por su huella
 * aprendida. Devuelve null si ninguna huella acierta con claridad.
 */
export function matchLearnedIncomePlatform(
  list: LearnedIncomeFingerprint[],
  draft: PlatformIncomeDraft,
): IncomePlatform | null {
  if (!list.length) return null
  const tokens = new Set(incomeFingerprintTokens(draft))
  const labelKeys = new Set((draft?.lineItems ?? []).map((li) => incomeLabelKey(li?.label ?? "")).filter((k) => k.length >= 2))
  if (tokens.size === 0 && labelKeys.size === 0) return null
  let best: { platform: IncomePlatform; score: number; viaLabels: boolean } | null = null
  let second = 0
  for (const entry of list) {
    const tokenScore = entry.tokens.reduce((s, t) => s + (tokens.has(t) ? 1 : 0), 0)
    const labelScore = Object.keys(entry.labels ?? {}).reduce((s, k) => s + (labelKeys.has(k) ? 1 : 0), 0)
    const score = tokenScore + labelScore
    if (best && score > best.score) {
      second = best.score
      best = { platform: entry.platform, score, viaLabels: labelScore >= 2 }
    } else if (!best) {
      best = { platform: entry.platform, score, viaLabels: labelScore >= 2 }
    } else if (score > second) {
      second = score
    }
  }
  if (!best || best.score <= second) return null
  // Identidad por palabras: 2+ distintivas. Identidad por FORMATO (las
  // etiquetas aprendidas de esa plataforma): 2+ etiquetas y total 3+.
  if (best.score >= 2 && !best.viaLabels) return best.platform
  if (best.viaLabels && best.score >= 3) return best.platform
  return null
}

/**
 * §128 — Aplica lo aprendido a un escaneo nuevo ANTES de abrir el
 * formulario: (1) si la plataforma no vino identificada, la huella la
 * reconoce; (2) las líneas que el lector dejó sin campo (unknown/other)
 * se clasifican con el mapa de etiquetas aprendido de esa plataforma —
 * así el fare/tip/toll/fee caen en SU campo sin que Miguel los busque.
 * Nunca pisa una clasificación que el lector sí hizo.
 */
export function applyLearnedIncomeFormat(
  list: LearnedIncomeFingerprint[],
  draft: PlatformIncomeDraft,
): PlatformIncomeDraft {
  let out = draft
  if (!out.platformIdentified || out.platform === "unknown") {
    const matched = matchLearnedIncomePlatform(list, out)
    if (matched) {
      out = {
        ...out,
        platform: matched,
        platformIdentified: true,
        platformEvidence: out.platformEvidence || "Recognized from this phone's learned scanner fingerprint.",
      }
    }
  }
  const entry = list.find((f) => f.platform === out.platform)
  if (entry && Object.keys(entry.labels ?? {}).length > 0) {
    let changed = false
    const lineItems = (out.lineItems ?? []).map((li) => {
      if (li.kind && li.kind !== "unknown" && li.kind !== "other") return li
      const learned = entry.labels[incomeLabelKey(li.label ?? "")]
      if (!learned) return li
      changed = true
      return { ...li, kind: learned }
    })
    if (changed) out = { ...out, lineItems }
  }
  return out
}

export function loadLearnedIncomeFingerprints(): LearnedIncomeFingerprint[] {
  try {
    if (typeof localStorage === "undefined") return []
    const raw = localStorage.getItem(LEARNED_INCOME_FINGERPRINTS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((f) => Boolean(f) && typeof f.platform === "string" && Array.isArray(f.tokens))
      .map((f) => ({
        platform: f.platform as IncomePlatform,
        tokens: f.tokens as string[],
        labels: f.labels && typeof f.labels === "object" ? (f.labels as Record<string, IncomeLineKind>) : {},
        scans: typeof f.scans === "number" && f.scans > 0 ? f.scans : 1,
        savedAt: typeof f.savedAt === "string" ? f.savedAt : "",
      }))
  } catch {
    return []
  }
}

export function saveLearnedIncomeFingerprints(list: LearnedIncomeFingerprint[]): void {
  try {
    if (typeof localStorage === "undefined") return
    localStorage.setItem(LEARNED_INCOME_FINGERPRINTS_KEY, JSON.stringify(list))
  } catch {}
}

/** "08:08 AM" / "8:08 pm" / "12:40" → "HH:MM" 24h; null si no se reconoce. */
function incomeTimeTo24h(value: string | undefined): string | null {
  const m = String(value || "").trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i)
  if (!m) return null
  let h = Number(m[1])
  const min = m[2]
  const ap = m[3]?.toUpperCase()
  if (ap === "PM" && h < 12) h += 12
  if (ap === "AM" && h === 12) h = 0
  if (h > 23) return null
  return `${String(h).padStart(2, "0")}:${min}`
}

/**
 * Construye el Trip del REGISTER para un escaneo de ingreso viaje-like.
 * Puro y determinista: el llamador aporta id, hora de respaldo y el sello
 * de creación. El viaje nace "pending" (PENDING en el REGISTER) y lleva en
 * raw el enlace al ítem del inbox y la duplicateKey del documento, para
 * que re-guardar el mismo escaneo nunca cree un segundo viaje.
 */
export function buildTripFromPlatformIncome(input: {
  id: string
  entryId: string
  amount: number
  date: string
  draft: PlatformIncomeDraft
  nowIso: string
  fallbackTime: string
}): Trip {
  const draft = input.draft
  const platform = registerPlatformForIncome(draft.platform)
  const amounts = incomeTripAmounts(draft, input.amount)
  const dateOk = (v: string | undefined): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)
  const date = dateOk(input.date) ? input.date : dateOk(draft.date) ? draft.date : null
  const time = incomeTimeTo24h(draft.pickupTime || draft.time || draft.startTime) || input.fallbackTime
  return {
    id: input.id,
    platform,
    isVoucher: draft.documentType === "voucher",
    earnings: amounts.earnings,
    extraCash: 0,
    tips: amounts.tips,
    toll: amounts.toll,
    platformFee: amounts.platformFee,
    pickup: draft.pickup || "",
    dropoff: draft.dropoff || "",
    time,
    ref: draft.tripId || draft.voucherNo || draft.confirmationNo || draft.referenceId || "",
    status: "pending",
    createdAt: input.nowIso,
    raw: {
      source: "platform-income-scan",
      platformIncomeId: input.entryId,
      ...(draft.duplicateKey ? { incomeDuplicateKey: draft.duplicateKey } : {}),
      ...(date ? { datetime: `${date}T${time}` } : {}),
    },
  }
}
