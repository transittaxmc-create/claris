/**
 * Tipos del CRM nuevo (diseño del prototipo dentro de Claris).
 *
 * La base de cada tipo es EXACTAMENTE la forma de producción
 * (lib/crm/crm-cloud.ts: CrmClientLike / CrmReservationLike /
 * CrmMessageLike) — las claves localStorage claris_crm_* guardan la
 * misma forma y entry-screen.tsx (HOY) sigue leyendo
 * claris_crm_messages_v1 como siempre.
 *
 * Los campos marcados EXTRA son los del prototipo (spec §2.3): viven
 * solo en el dispositivo por ahora — las tablas de la nube no los
 * tienen y los mapeos de crm-cloud.ts no los transportan. La fusión
 * segura (lib/crm/merge.ts → preserveExtras) los re-engancha tras cada
 * pull para que no se pierdan. La migración que les da casa en la nube
 * va en supabase/migrations/20261128143000_crm_lanes_and_payments.sql
 * (la pega Miguel en el SQL Editor; la app funciona sin ella).
 */
import type { AutoReplies } from "@/lib/crm/auto-replies"
import type { CrmPhoto } from "@/lib/crm/crm-cloud"
import { deriveLane } from "@/lib/crm/classify-inbound"
import { effectiveCategory, type PersonCategory } from "@/lib/crm/person-category"
export type { PersonCategory }
import type { StageProof } from "@/lib/crm/stage-proof"

export type { StageProof }

export type { CrmPhoto }

export type ClientStatus = "Lead" | "Active" | "Follow-up" | "Inactive"

export type Client = {
  id: string
  name: string
  company: string
  phone: string
  email: string
  status: ClientStatus
  source: string
  notes: string
  nextContact: string
  accountNumber: string
  photos: CrmPhoto[]
  createdAt: string
  /** §157: hora de la última edición de la ficha; viaja a la nube
   *  (updated_at) y la guarda anti-pisada la compara. Opcional por
   *  las copias viejas que aún no lo traen. */
  updatedAt?: string
  // EXTRA (prototipo, solo dispositivo)
  address: string
  specialFare: string
  fareReason: string
  vip: boolean
  laneLabel: "transport" | "taxes" | "both"
  referredBy: string
  /** Social (SSN) — el CAMPO existe en la ficha por orden expresa
   *  de Miguel (2026-12-08 12:48 EST), pero el DATO no se pone por
   *  ahora: nace y queda vacío, la importación §125 NUNCA lo extrae
   *  ni lo guarda aunque el documento lo trajera, y al ser EXTRA de
   *  dispositivo jamás viaja a la nube. */
  ssn: string
  /** Lista a la que pertenece el cliente, con las etiquetas
   *  EXACTAS que dictó Miguel (2026-12-08 12:51 EST) para el
   *  escáner §125: al subir una lista él elige el indicador y cada
   *  cliente importado queda en ese grupo. Es un eje DISTINTO del
   *  carril (laneLabel Transporte/Impuestos): esto dice de qué
   *  lista es el cliente, no qué servicio usa. */
  listTag: string
  /** §191 (Miguel 2026-12-11): clasificación editable de la persona
   *  — client/family/friends/siblings/business/unclassified.
   *  Viaja a la nube (columna person_category + marcador en notes);
   *  quien no es client no sale en CLIENTS ni cuenta como cliente. */
  personCategory: PersonCategory
}

export const CLIENT_EXTRA_FIELDS = ["address", "specialFare", "fareReason", "vip", "laneLabel", "referredBy", "ssn", "listTag", "personCategory"] as const

/** Los TRES indicadores del escáner, con las etiquetas exactas de
 *  Miguel (2026-12-08 12:51 EST) — reemplazan el juego anterior
 *  (…/Transportación/Island City). No renombrar ni fusionar. */
export const CLIENT_LIST_TAGS = ["Ground Transportation", "Island City Transportation", "Island City Transit"] as const

export type ReservationStatus = "Requested" | "Confirmed" | "Completed" | "Cancelled"
export type PickupKind = "standard" | "airport"

export type CRMReservation = {
  id: string
  clientId: string
  passengerName: string
  passengerPhone: string
  serviceDate: string
  pickupTime: string
  passengers: number
  status: ReservationStatus
  pickupKind: PickupKind
  pickupAddress: string
  stopAddress: string
  dropoffAddress: string
  airport: string
  airline: string
  flightNumber: string
  flightDate: string
  scheduledArrival: string
  terminal: string
  gate: string
  notes: string
  photos: CrmPhoto[]
  createdAt: string
  updatedAt: string
  // EXTRA (prototipo, solo dispositivo)
  stage: string // '' → enroute → arrived → onboard (flujo de viaje)
  tolls: number
  tollHits: string[]
  fare: number
  // Trip Detail / Receipt fieles a las fotos (Bruno, 2026-12-01): la
  // propina es línea APARTE del fare y SÍ entra al total a cobrar
  // (veredicto de Gemini: no sumarla era el error del $83 vs $98);
  // luggage alimenta el "2 Passengers • 1 Luggage" del recibo.
  tip: number
  luggage: number
  // P26 (inventario 2026-11-28): la reserva usa la tarifa preferencial
  // del cliente = PRECIO CERRADO TODO INCLUIDO. chargeTotal cobra SOLO
  // el fare; los tolls quedan registrados (tolls/tollHits y su línea en
  // las notas) pero NO se suman encima. Sin este marcador, la tarifa
  // estándar manda: fare + tolls + espera.
  fareAllIn: boolean
  tipAmount: number
  waitMinutes: string
  paymentMethod: string
  paid: boolean
  paidAt: string // fecha de COBRO (clave de fecha) — la usa la gráfica de 7 días de CHARGES
  payRef: string
  payVia: string
  receiptChoice: string
  cashTendered: number
  cashChange: number
  // Trip Detail cloud-persisted additions (nullable/optional for legacy rows).
  luggageCount?: number
  pickupLatitude?: number
  pickupLongitude?: number
  dropoffLatitude?: number
  dropoffLongitude?: number
  flightStatus?: string
  flightLandedAt?: string
  arrivedAt?: string
  // Prueba GPS de cada etapa (decisión de Miguel, 2026-12-01
  // ~20:29 EST): una estampa por etapa presionada — lugar y hora
  // sellados automáticamente al presionar (lib/crm/stage-proof.ts).
  // EXTRA de dispositivo, como la etapa misma.
  stageProofs: StageProof[]
  /** Lo que mostraban Uber, Lyft, Empower y throo al hacer la reserva.
   *  La app no puede leer esas tarifas. Cero = no se miró. */
  marketUber?: number
  marketLyft?: number
  marketEmpower?: number
  marketThroo?: number
  marketCheckedAt?: string
  // §174 round trip: una reserva, dos tramos. leg "return" = ida
  // terminada/pagada, regreso vivo sin hora fija (returnTime "").
  roundTrip?: boolean
  returnTime?: string
  leg?: string
  outboundDoneAt?: string
  outboundPickupAddress?: string
  outboundDropoffAddress?: string
  // §204 recibo con fees (Miguel 2026-12-11 21:21 EST): cualquier fee
  // cobrado al cliente (congestion, airport, waiting, extra stop…)
  // sale con su nombre en el recibo y suma al total; $0 no sale.
  fees?: Array<{ label: string; amount: number; includeInReceiptTotal?: boolean }>
  // §289: switch INCLUDE IN RECEIPT TOTAL por línea. undefined =
  // default histórico (fareAllIn → OFF, estándar → ON).
  tollsIncludeInReceiptTotal?: boolean
  waitIncludeInReceiptTotal?: boolean
  // §289: exceso cash decidido por Miguel: "tip" (no change back) o
  // "change" (cambio a devolver, nunca ingreso).
  cashOverageChoice?: string
  // §204: conductor de ESTE viaje para el recibo. Vacío = Miguel
  // (solo «Miguel», sin Cabrera). Otro conductor = su nombre.
  driverName?: string
}

export const RESERVATION_EXTRA_FIELDS = [
  "stage", "tolls", "tollHits", "fare", "tip", "tipAmount", "luggage", "fareAllIn", "waitMinutes", "paymentMethod",
  "paid", "paidAt", "payRef", "payVia", "receiptChoice", "cashTendered", "cashChange",
  "tipAmount", "luggageCount", "pickupLatitude", "pickupLongitude", "dropoffLatitude",
  "dropoffLongitude", "flightStatus", "flightLandedAt", "arrivedAt", "stageProofs",
  "marketUber", "marketLyft", "marketEmpower", "marketThroo", "marketCheckedAt",
  "roundTrip", "returnTime", "leg", "outboundDoneAt", "fees", "driverName", "tollsIncludeInReceiptTotal", "waitIncludeInReceiptTotal", "cashOverageChoice", "outboundPickupAddress", "outboundDropoffAddress",
] as const

export type MessageStatus = "pending" | "approved" | "sent" | "discarded"

export type CRMMessage = {
  id: string
  clientId: string
  reservationId: string
  channel: string
  fromName: string
  fromPhone: string
  toPhone?: string
  body: string
  draftReply: string
  status: MessageStatus
  approvedAt: string
  sentAt: string
  needsFollowUp: boolean
  sendState: string
  sendError: string
  sendVia: string
  dispatchedAt: string
  createdAt: string
  updatedAt: string
  // EXTRA (prototipo / spec §2.3, solo dispositivo)
  lane: string
  fn: string
  direction: string
  extId: string
  extSource: string
  chatId: string
  chatName: string
  refCode: string
  approvedReply: string
  deliveredAt: string
  readAt: string
  providerStatus: string
  providerErrorCode: string
  providerMessageId: string
  providerReferenceId: string
  dispatchClaimedAt: string
  media: Record<string, unknown>[]
  campaignRef: string
  // Scanner provenance is populated only for native AI Scanner messages.
  sourceType?: "conversation" | "reservation_scan" | "job_offer"
  sourcePlatform?: string
  sourceReference?: string
  sourceMetadata?: Record<string, unknown>
  extractionOriginal?: Record<string, unknown>
  extractionReviewed?: Record<string, unknown>
  evidence?: { evidenceId: string; path: string; filename: string; mimeType: string; byteSize: number; sha256: string; imageIndex: number }[]
  evidenceHashes?: string[]
  dedupeKey?: string | null
  sourceReviewState?: "not_applicable" | "pending" | "needs_review" | "linked" | "dismissed"
  scanAttemptKey?: string | null
}

export const MESSAGE_EXTRA_FIELDS = [
  "lane", "fn", "direction", "extId", "extSource", "chatId", "chatName",
  "refCode", "approvedReply", "deliveredAt", "readAt", "campaignRef",
  "sourceType", "sourcePlatform", "sourceReference", "sourceMetadata", "extractionOriginal",
  "extractionReviewed", "evidence", "evidenceHashes", "dedupeKey", "sourceReviewState", "scanAttemptKey",
] as const

export type CrmGroup = {
  groupId: string
  fn: string
  labelledBy: string
  labelledAt: string
  subjectSnapshot: string
}

export type CrmBlock = {
  id: string
  date: string
  start: string
  end: string
  kind: string // 'Compañía' | 'Uber' | 'Lyft' | 'Otra plataforma' | 'Personal' | 'nodisp' (Fuera de servicio)
  note: string
}

export const emptyBlock = (): CrmBlock => ({
  id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2),
  date: "",
  start: "09:00",
  end: "17:00",
  kind: "Personal",
  note: "",
})

/** Un documento privado de Settings → Document Information
 *  (orden de Miguel, 2026-12-01 ~21:29 EST): foto del seguro, la
 *  inspección del DMV, los diamonds de TLC, su hack license o el
 *  documento del carro que sea — copia SOLO para él, con su
 *  nombre; nada se comparte automáticamente. */
export type VehicleDocument = {
  id: string
  name: string
  photo: string
}

export type Vehicle = {
  driver: string
  make: string
  model: string
  year: string
  color: string
  photo: string
  plate: string
  zelle: string
  zellePhone: string
  /** Foto del código QR de cobro de Zelle (Settings, 2026-12-01
   *  ~21:25 EST): se establece una vez; se muestra al cobrar. */
  zelleQr: string
  venmo: string
  venmoPhone: string
  /** Exact HTTPS share URL from Venmo Business Profile QR; manual verification only. */
  venmoBusinessProfileUrl?: string
  venmoQr: string
  cashapp: string
  cashappPhone: string
  cashappQr: string
  paypal: string
  paypalPhone: string
  paypalQr: string
  /** Document Information: las copias privadas de sus documentos. */
  documents: VehicleDocument[]
  /** Respuestas listas. Llenan el cuadro. No se envían solas. */
  autoReplies?: AutoReplies
}

/** Los datos de COBRO nacen VACÍOS (arreglo E2-4, 2026-12-02): antes
 *  los defaults traían valores DEMO ficticios (demo@islandcity.example,
 *  (555) 010-1234, @IslandCityDemo, $IslandCityDemo) y, aunque el
 *  cobro los bloqueaba, el valor guardado podía salir por COPY
 *  PAYMENT INFO o por el QR generado. Ya no existe ningún dato falso
 *  que copiar: Miguel pone los suyos UNA vez en Settings → Payment
 *  info (dato maestro) y quedan guardados; un método sin configurar
 *  lo bloquea paymentConfigured (helpers.ts) en cada salida. El
 *  vehículo SÍ es el suyo, prellenado por su orden (2026-11-30
 *  ~18:08 EST): Toyota Grand Highlander Hybrid 2025, negro, placa
 *  T147936C — editable por él en el mismo formulario. */
export const VEHICLE_DEFAULTS: Vehicle = {
  driver: "Miguel",
  make: "Toyota",
  model: "Grand Highlander Hybrid",
  year: "2025",
  color: "Black",
  photo: "",
  plate: "T147936C",
  zelle: "",
  zellePhone: "",
  zelleQr: "",
  venmo: "",
  venmoPhone: "",
  venmoBusinessProfileUrl: "",
  venmoQr: "",
  cashapp: "",
  cashappPhone: "",
  cashappQr: "",
  paypal: "",
  paypalPhone: "",
  paypalQr: "",
  documents: [],
}

/** Marcas/modelos/colores del formulario del vehículo — las listas
 *  EXACTAS del prototipo aprobado (menús desplegables; "Other" en
 *  Model abre el campo de escritura libre). */
export const VEHICLE_MODELS: Record<string, string[]> = {
  Toyota: ["Grand Highlander", "Grand Highlander Hybrid", "Highlander", "RAV4", "Camry", "Corolla", "Sienna", "Sequoia", "Land Cruiser", "Tacoma", "Tundra", "Other"],
  BMW: ["X3", "X5", "X7", "3 Series", "5 Series", "7 Series", "Other"],
  "Mercedes-Benz": ["C-Class", "E-Class", "S-Class", "GLC", "GLE", "GLS", "Other"],
  Ford: ["Explorer", "Expedition", "Escape", "Edge", "F-150", "Other"],
  Chevrolet: ["Tahoe", "Suburban", "Equinox", "Traverse", "Silverado", "Other"],
  Honda: ["Pilot", "CR-V", "Odyssey", "Accord", "Other"],
  Nissan: ["Armada", "Pathfinder", "Rogue", "Altima", "Other"],
  Jeep: ["Grand Cherokee", "Wagoneer", "Wrangler", "Compass", "Other"],
  Ram: ["1500", "2500", "ProMaster", "Other"],
  Tesla: ["Model 3", "Model Y", "Model X", "Model S", "Other"],
  Other: ["Other"],
}
export const VEHICLE_MAKES = Object.keys(VEHICLE_MODELS)
export const VEHICLE_COLORS = ["Black", "White", "Silver", "Gray", "Cement", "Red", "Blue", "Dark Blue", "Green", "Brown", "Beige", "Gold", "Other"]
/** Años del menú desplegable del formulario del vehículo (Miguel,
 *  2026-11-30: el año va en dropdown, como la marca). */
export const VEHICLE_YEARS: string[] = Array.from({ length: 20 }, (_, i) => String(2027 - i))

/** Foto visible del vehículo: la suya si subió una; si no, la foto
 *  web del SUYO que Miguel mandó a insertar (2026-11-30 ~18:08 EST:
 *  Grand Highlander 2025 NEGRO, vista tres cuartos) cuando el
 *  vehículo guardado es ese Toyota. El asset vive en
 *  public/vehicle-grand-highlander-2025-black.svg — el patrón del
 *  repo para imágenes vía el conector de GitHub (PNG en base64
 *  dentro del .svg, 1280×960). */
/** Carga del vehículo guardado sobre los prellenados: lo guardado
 *  manda, EXCEPTO los campos de identidad del carro (make, model,
 *  year, color) que vengan VACÍOS — un campo nunca seleccionado no
 *  debe borrar el prellenado de Miguel (su registro guardado traía
 *  Color sin escoger y la orden 2026-11-30 es que quede Black). Lo
 *  demás (driver, placa, foto propia, datos de cobro) queda tal
 *  cual se guardó, vacío incluido. */
export function vehicleWithDefaults(saved: Partial<Vehicle>): Vehicle {
  const out: Vehicle = { ...VEHICLE_DEFAULTS, ...saved }
  const identity = ["make", "model", "year", "color"] as const
  for (const k of identity) {
    if (!String(out[k] || "").trim()) out[k] = VEHICLE_DEFAULTS[k] ?? out[k]
  }
  return out
}

export function vehiclePhotoSrc(v: Vehicle): string {
  if (v.photo) return v.photo
  if (v.make === "Toyota" && (v.model === "Grand Highlander" || v.model === "Grand Highlander Hybrid") && String(v.year) === "2025") return "/vehicle-grand-highlander-2025-black.svg"
  return ""
}

export const CLIENT_SOURCES = ["Referral", "Website", "Social media", "Returning client", "Walk-in", "Other"]
export const CLIENT_STATUSES: ClientStatus[] = ["Lead", "Active", "Follow-up", "Inactive"]
export const RES_STATUSES: ReservationStatus[] = ["Requested", "Confirmed", "Completed", "Cancelled"]

/** Lista ÚNICA de métodos de pago en ESTE orden FINAL (Miguel,
 *  2026-11-28 — Cuenta va de último): formulario de reserva, pantalla
 *  de cobro e historial/CHARGES leen TODOS de aquí. */
export const PAYMENT_METHODS = ["Efectivo", "Zelle", "Venmo", "Bank Transfer", "Cash App", "PayPal", "Square", "Cuenta"]
const PAY_LABEL_EN: Record<string, string> = {
  Efectivo: "Cash", Zelle: "Zelle", Venmo: "Venmo", "Bank Transfer": "Bank Transfer", "Cash App": "Cash App", PayPal: "PayPal", Square: "Square", Cuenta: "On account",
}
export const payLabel = (p: string) => PAY_LABEL_EN[p] || p

export const CRM_AIRPORTS = [
  { code: "JFK", label: "JFK — John F. Kennedy International, NY" },
  { code: "LGA", label: "LGA — LaGuardia, NY" },
  { code: "EWR", label: "EWR — Newark Liberty, NJ" },
  { code: "ISP", label: "ISP — Long Island MacArthur, NY" },
  { code: "BDL", label: "BDL — Bradley International, CT" },
  { code: "HVN", label: "HVN — Tweed New Haven, CT" },
  { code: "HPN", label: "HPN — Westchester County, NY (nearby)" },
]

export const uid = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2)

export const emptyClient = (): Client => ({
  id: uid(), name: "", company: "", phone: "", email: "", status: "Lead", source: "Referral",
  notes: "", nextContact: "", accountNumber: "", photos: [], createdAt: new Date().toISOString(),
  address: "", specialFare: "", fareReason: "", vip: false, laneLabel: "transport", referredBy: "", ssn: "", listTag: "", personCategory: "client",
})

export function normalizeClient(raw: Partial<Client> & { id: string }): Client {
  return {
    ...emptyClient(),
    ...raw,
    accountNumber: typeof raw.accountNumber === "string" ? raw.accountNumber : "",
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : undefined,
    photos: Array.isArray(raw.photos) ? raw.photos : [],
    address: typeof raw.address === "string" ? raw.address : "",
    specialFare: typeof raw.specialFare === "string" ? raw.specialFare : "",
    fareReason: typeof raw.fareReason === "string" ? raw.fareReason : "",
    vip: !!raw.vip,
    laneLabel: raw.laneLabel === "taxes" || raw.laneLabel === "both" ? raw.laneLabel : "transport",
    referredBy: typeof raw.referredBy === "string" ? raw.referredBy : "",
    ssn: typeof raw.ssn === "string" ? raw.ssn : "",
    listTag: typeof raw.listTag === "string" ? raw.listTag : "",
    personCategory: effectiveCategory(raw),
  }
}

export const emptyReservation = (): CRMReservation => ({
  id: uid(), clientId: "", passengerName: "", passengerPhone: "",
  serviceDate: "", pickupTime: "", passengers: 1, status: "Requested", pickupKind: "standard",
  pickupAddress: "", stopAddress: "", dropoffAddress: "", airport: "", airline: "",
  flightNumber: "", flightDate: "", scheduledArrival: "", terminal: "", gate: "",
  notes: "", photos: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  stage: "", tolls: 0, tollHits: [], fare: 0, tip: 0, tipAmount: 0, luggage: 0, fareAllIn: false, waitMinutes: "", paymentMethod: "", paid: false,
  paidAt: "", payRef: "", payVia: "", receiptChoice: "", cashTendered: 0, cashChange: 0, stageProofs: [],
  marketUber: 0, marketLyft: 0, marketEmpower: 0, marketThroo: 0, marketCheckedAt: "",
})

export function normalizeReservation(raw: Partial<CRMReservation> & { id: string }): CRMReservation {
  return {
    ...emptyReservation(),
    ...raw,
    photos: Array.isArray(raw.photos) ? raw.photos : [],
    tollHits: Array.isArray(raw.tollHits) ? raw.tollHits : [],
    stageProofs: Array.isArray(raw.stageProofs) ? raw.stageProofs : [],
    fareAllIn: !!raw.fareAllIn,
    tip: Math.max(0, Number(raw.tip) || 0),
    luggage: Math.max(0, Math.floor(Number(raw.luggage) || 0)),
    tipAmount: Math.max(0, Number(raw.tipAmount) || 0),
    passengers: Math.max(1, Number(raw.passengers) || 1),
  }
}

export const emptyMessage = (): CRMMessage => ({
  id: uid(), clientId: "", reservationId: "", channel: "SMS", fromName: "", fromPhone: "", toPhone: "",
  body: "", draftReply: "", status: "pending", approvedAt: "", sentAt: "", needsFollowUp: false,
  sendState: "", sendError: "", sendVia: "", dispatchedAt: "",
  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  lane: "sms_transport", fn: "transport", direction: "inbound", extId: "", extSource: "",
  chatId: "", chatName: "", refCode: "", approvedReply: "", deliveredAt: "", readAt: "", providerStatus: "", providerErrorCode: "", providerMessageId: "", providerReferenceId: "", dispatchClaimedAt: "", media: [], campaignRef: "",
})

export function normalizeMessage(raw: Partial<CRMMessage> & { id: string }): CRMMessage {
  const base: CRMMessage = {
    ...emptyMessage(),
    ...raw,
    toPhone: typeof raw.toPhone === "string" ? raw.toPhone : "",
    needsFollowUp: !!raw.needsFollowUp,
    sendState: typeof raw.sendState === "string" ? raw.sendState : "",
    sendError: typeof raw.sendError === "string" ? raw.sendError : "",
    sendVia: typeof raw.sendVia === "string" ? raw.sendVia : "",
    dispatchedAt: typeof raw.dispatchedAt === "string" ? raw.dispatchedAt : "",
    dispatchClaimedAt: typeof raw.dispatchClaimedAt === "string" ? raw.dispatchClaimedAt : "",
    providerStatus: typeof raw.providerStatus === "string" ? raw.providerStatus : "",
    providerErrorCode: typeof raw.providerErrorCode === "string" ? raw.providerErrorCode : "",
    providerMessageId: typeof raw.providerMessageId === "string" ? raw.providerMessageId : "",
    providerReferenceId: typeof raw.providerReferenceId === "string" ? raw.providerReferenceId : "",
    media: Array.isArray(raw.media) ? raw.media.filter((item): item is Record<string, unknown> => !!item && typeof item === "object") : [],
    direction: typeof raw.direction === "string" && raw.direction ? raw.direction : "inbound",
  }
  // Fila anterior a los carriles: se deriva UNA vez (spec §2.4). Una
  // fila que YA trae lane conserva su fn tal cual, incluido ''.
  if (typeof raw.lane !== "string" || raw.lane === "") {
    const d = deriveLane(base)
    base.lane = d.lane
    base.fn = d.fn
  }
  return base
}
