import { NextResponse } from "next/server"
import { crmSupabaseServer } from "@/lib/crm/supabase-server"
import { getBuiltInAgentKey, resolveMetaRoutes } from "@/lib/crm/agent-keys"
import { EXPENSE_CATEGORIES } from "@/components/copiloto/types"
import { cleanRouteStops, ensureIncomeLineItems, INCOME_PLATFORM_VALUES, normalizeIncomeCurrency, type PlatformIncomeDraft } from "@/components/copiloto/platform-income"
import { scanAttemptTimeoutMs, scanBackoffMs } from "@/components/copiloto/scan-retry"
import { normalizeReservationScan } from "@/lib/crm/reservation-scan-normalize"

export const runtime = "nodejs"
export const maxDuration = 60

interface AnalysisResult {
  vendor: string
  date: string
  amount: number
  category: string
  notes?: string
  confidence?: number
  // Campos extra cuando el documento es un STATEMENT de bill (PDF):
  isBill?: boolean
  dueDate?: string
  amountDue?: number
  pastDue?: number
  totalDue?: number
  // Número de invoice que la compañía emisora le asigna a ESTE documento
  // (ej. "CBL-1263590"). Identifica la factura, no la cuenta. (Miguel,
  // 2026-11-03: cada factura del carro se trackea por su número y cada pago
  // lleva la referencia a ese número.)
  invoiceNo?: string
  // Números de invoice que un RECIBO/CONFIRMACION DE PAGO dice estar pagando
  // (ej. el portal lista CBL-1267227, CBL-1267226). Vacío si no lista ninguno.
  invoiceRefs?: string[]
  // Campos extra cuando la foto es una PANTALLA DE DESPACHO de un trabajo
  // (kind:"trip", flujo foto → TODAY, Miguel 2026-11-24): la pantalla de la
  // base (Classic Ryde / Limosys y similares) con el viaje ya asignado.
  isTrip?: boolean
  company?: string
  // Puerta única (Miguel, 2026-11-25): la plataforma solo se acepta si el
  // documento la EVIDENCIA (nombre/logo impreso en la pantalla). Algunas
  // pantallas (el "Ready to Pay" de Classic Ryde) no nombran la
  // plataforma en ningún lado: ahí platformIdentified=false y la app
  // pide a Miguel que toque el logo — nunca se adivina en silencio.
  platformIdentified?: boolean
  platformEvidence?: string
  // Fee/comisión de la plataforma que el documento cobra por ESTE trabajo
  // (ej. la línea "Owed to Base" de un resumen de pago), si lo muestra.
  platformFee?: number
  time?: string
  passenger?: string
  pickup?: string
  stops?: string[]
  dropoff?: string
  voucherNo?: string
  confNo?: string
  refId?: string
  fop?: string
  pax?: number
  lug?: number
  classType?: string
  dispatchPhone?: string
  isPlatformIncome?: boolean
  platform?: PlatformIncomeDraft["platform"]
  documentType?: "trip_receipt" | "trip_summary" | "earnings_summary" | "weekly_statement" | "adjustment" | "voucher" | "trip_list" | "unknown"
  // §131: filas de una lista de jobs («Ready to Pay» de Classic Ryde):
  // un objeto por fila VISIBLE, cada una un viaje con su job # y su neto.
  // §132: el caso general — CUALQUIER imagen con varios viajes separados
  // (lista de otra plataforma, pantalla de ganancias con varios viajes,
  // varios vouchers/recibos en una foto): una fila por viaje VISIBLE, y
  // la fila trae también el desglose y los números de ESE viaje cuando
  // la foto los enseña.
  listTrips?: Array<{ tripId?: string; date?: string; time?: string; pickup?: string; stops?: string[]; dropoff?: string; netAmount?: number; grossAmount?: number; deductionsTotal?: number; displayedTotal?: number; voucherNo?: string; confirmationNo?: string; referenceId?: string; passenger?: string; pickupTime?: string; dropoffTime?: string }>
  // §131: grupos de día COLAPSADOS de esa lista (el total se ve, los
  // jobs no): información visible que no se pierde ni se inventa.
  collapsedGroups?: Array<{ date?: string; trips?: number; total?: number }>
  lineItems?: Array<{ id: string; label: string; kind: string; amount: number; currency?: string; note?: string; confidence?: number }>
  grossAmount?: number
  deductionsTotal?: number
  netAmount?: number
  displayedTotal?: number
  passengerPayment?: number
  yourEarnings?: number
  currency?: string
  reconcileBasis?: "gross" | "net" | "displayed" | null
  requestTime?: string
  timeToPickup?: string
  pickupTime?: string
  dropoffTime?: string
  confirmationNo?: string
  referenceId?: string
  startTime?: string
  endTime?: string
  durationMinutes?: number
  distance?: number
  distanceUnit?: "mi" | "km" | "unknown"
  tripId?: string
  unrecognizedFields?: string[]
  uncertainFields?: string[]
  sourceText?: string
  readerProvider?: "gemini" | "openai" | "anthropic" | "meta"
  readerModel?: string
  readerRoute?: string
  readerNote?: string
}

export async function POST(req: Request) {
  const start = Date.now()
  try {
    // The scanner is a private CRM operation. Do not spend a provider API
    // key or process uploaded documents for anonymous callers.
    const supabase = await crmSupabaseServer()
    if (!supabase) {
      return NextResponse.json({ error: "crm_auth_not_configured" }, { status: 503 })
    }
    // §285: auth y lectura del cuerpo (la foto en base64) en paralelo;
    // la respuesta sigue saliendo solo con sesión válida y ningún
    // lector se gasta antes de autenticar.
    const [authResult, body] = await Promise.all([
      supabase.auth.getClaims(),
      req.json() as Promise<Record<string, unknown>>,
    ])
    const { data: authData, error: authError } = authResult
    const userId = (authData?.claims as { sub?: string } | undefined)?.sub
    if (authError || !userId) {
      return NextResponse.json({ error: "authentication_required" }, { status: 401 })
    }
    const image = typeof body.image === "string" ? body.image : ""
    const mimeType = typeof body.mimeType === "string" ? body.mimeType : "image/jpeg"
    const kind = typeof body.kind === "string" ? body.kind : ""
    // §260 (Miguel, 2026-12-14): el escáner nunca queda bloqueado por el
    // agente de la Sala. Solo lectores con ruta de imagen real; cualquier
    // otro valor (Amani, DeepSeek, un cliente viejo) cae al lector capaz
    // por defecto, Gemini, DECLARADO en la respuesta (readerProvider +
    // readerNote) — nunca bloqueo, nunca sustitución silenciosa.
    const requestedProvider = typeof body.provider === "string" ? body.provider : "gemini"
    const SCAN_READERS = ["gemini", "meta", "openai", "anthropic"]
    const readerProvider = SCAN_READERS.includes(requestedProvider) ? requestedProvider : "gemini"
    const readerName = readerProvider === "gemini" ? "Gemini" : readerProvider === "meta" ? "Meta" : readerProvider === "openai" ? "ChatGPT" : "Claude"
    let readerNote = readerProvider !== requestedProvider
      ? `The scanner reader is ${readerName} (the Sala agent does not read scanner photos).`
      : undefined
    if (!image) {
      return NextResponse.json({ error: "Missing the base64 image" }, { status: 400 })
    }
    if (mimeType === "application/pdf" && (readerProvider === "openai" || readerProvider === "meta")) {
      return NextResponse.json({ error: readerName + " scanning in this flow accepts photos/screenshots, not PDF files. Choose Gemini or Claude for a PDF." }, { status: 422 })
    }
    // Meta (§260): Ember lee imagen probado en vivo 2026-12-14 (screenshot
    // Uber → plataforma/monto/fecha exactos vía OpenRouter). Rutas como en
    // la Sala: directo Meta primero si hay llave, OpenRouter declarado si
    // directo falla; nunca otro modelo.
    const metaRoutes = readerProvider === "meta" ? await resolveMetaRoutes() : []
    const apiKey = readerProvider === "meta" ? "" : await getBuiltInAgentKey(readerProvider as "gemini" | "openai" | "anthropic")
    if (readerProvider === "meta" && metaRoutes.length === 0) {
      return NextResponse.json({ error: "Meta is not configured. Add a Meta or OpenRouter API key in Settings → AGENTS — API KEYS. No fallback was used." }, { status: 503 })
    }
    if (readerProvider !== "meta" && !apiKey) {
      return NextResponse.json({ error: readerName + " is not configured. Add its own API key in Settings → AGENTS — API KEYS. No fallback was used." }, { status: 503 })
    }

    const cleanBase64 = image.replace(/^data:[^;]+;base64,/, "")
    const resolvedMime = mimeType || "image/jpeg"

    console.log(`[scan-receipt] Recibida imagen: ${resolvedMime}, base64 len: ${cleanBase64.length}`)

    // Un PDF (o kind:"bill") es un STATEMENT de bill, no un recibo: se extrae
    // el monto que vence y su fecha, separados de lo atrasado.
    const esBill = resolvedMime === "application/pdf" || kind === "bill"
    // kind:"trip" = foto de la pantalla de despacho de un trabajo (flujo
    // foto → TODAY): no es un recibo ni un bill, es el viaje ya asignado.
    const esTrip = kind === "trip"
    const esPlatformIncome = kind === "platform-income"

    // §298: el lector necesita HOY para resolver fechas relativas
    // impresas ("Tomorrow at 1:30 PM" en una Upcoming Reservation).
    const todayNY = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date())

    const prompt = esTrip
      ? `You are an expert dispatcher assistant. The attached image is a screenshot or photo of a TRIP DISPATCH screen from a car-service base app (for example Classic Ryde / Limosys-style driver screens). It shows ONE trip already assigned to the driver. Extract the following fields with maximum precision in strict JSON format:

1. company: The company / base name shown on the screen (e.g.: "Classic Ryde"). Copy it exactly as printed.
2. date: The trip date in exactly YYYY-MM-DD format. The screen shows it like "Tue 11/24/26 - 9:00 AM": convert to the full date (2026-11-24). Two-digit years are 20xx. TODAY is ${todayNY} (America/New_York). RELATIVE DATES (§298b): when the screen prints a relative day instead of a calendar date — "Today", "Tomorrow", "Tonight", a weekday name — resolve it against TODAY: "Tomorrow" is the day AFTER ${todayNY}, never today itself. An UPCOMING RESERVATION screen (Uber/Lyft reserved trip: "Tomorrow at 1:30 PM", "Be online by 1:00 PM", pickup address with its time, dropoff with its time, "85 min (44.0 mi) trip", one big amount) is also a trip here: date from the relative day, company from the printed service class when it names the platform ("UberXL"/"UberX" = Uber, "Lyft XL" = Lyft) with that printed class as platformEvidence, amount = the big total, passenger/confNo/voucherNo null when not printed — never invented.
3. time: The trip pickup time in 24-hour "HH:MM" format (e.g.: "09:00"). Use the scheduled trip Time — on a reservation screen, the time beside the PICKUP address — NOT the ETA and NOT any "Be online by" time.
4. amount: The total amount this trip pays — the trip charge / fare for the service — as a float (e.g.: 62.00). No currency symbols or commas. Bases label it differently: it may appear as "Charges", "Fare", "Trip Fare", "Trip Amount", "Total", "Amount" or "Price", or next to the voucher number. If several money amounts appear, use the trip's TOTAL charge/fare — not the platform fee, not a toll, not a partial line item. If no amount is visible anywhere on the screen, return 0.
5. passenger: The passenger name exactly as printed (e.g.: "Benjamin, Reign").
6. pickup: The FULL pickup address exactly as printed, on ONE line, keeping street, cross streets in parentheses and city (e.g.: "88-55 199th St (State Hwy 25 / 89th Ave) Hollis, QU").
7. stops: EVERY intermediate stop printed between Pickup and DropOff (lines labeled "Stop", "Stop 1", "Via", or any address line between them), in route order, each FULL address exactly as printed on ONE line. A round trip prints Pickup, then a Stop, then DropOff back at the pickup address — return that Stop here; NEVER drop it and never merge it into pickup/dropoff. Empty array when no stop is printed.
8. dropoff: The FULL drop-off address exactly as printed, on ONE line, same rule.
9. voucherNo: The Voucher number exactly as printed (e.g.: "1919809030-A"). If there is no voucher line, return null.
10. confNo: The confirmation number (the "Conf#" value, digits only as printed, e.g.: "2460096"). If none, return null.
11. refId: The "RefId" value exactly as printed (e.g.: "1919809030-414812132"). If none, return null.
12. fop: The "FOP" text exactly as printed (e.g.: "CH 1 MEDICAL ANSWERING SERVICES"). If none, return null.
13. pax: Number of passengers from "Pax/Lug" (the number BEFORE the slash) as an integer. If not shown, return null.
14. lug: Number of luggage pieces from "Pax/Lug" (the number AFTER the slash) as an integer. If not shown, return null.
15. classType: The "Class" value exactly as printed (e.g.: "SD"). If none, return null.
16. dispatchPhone: The dispatch phone number exactly as printed. If none, return null.
17. confidence: Decimal number from 0.0 to 1.0 indicating your certainty.
18. platformIdentified: true ONLY if the platform / base is identified FROM EVIDENCE VISIBLE IN THE DOCUMENT ITSELF — the brand or base name or logo is printed on the screen, or the document is a platform-specific format that NAMES the base. If the company name does NOT appear anywhere in the document, return false — even if you believe you can guess the base from the layout, the dispatch phone number or the addresses. Guessing is FORBIDDEN: some payment screens (for example a "Ready to Pay" summary) show NO platform name at all.
19. platformEvidence: If platformIdentified is true, quote the exact visible evidence (e.g.: "Header shows 'Classic Ryde'"). If platformIdentified is false, return null.
20. sourceText: Verbatim transcription of every legible line on the screen, in order (labels, amounts, times, addresses, warnings such as "Be online by 1:00 PM").
21. platformFee: If the document shows a platform commission / fee charged for THIS job (for example an "Owed to Base", "Commission" or "Service fee" line with its amount), return that amount as a float. If no fee line is shown for the job, return null.

Respond with ONLY a valid JSON object with these exact keys: company, date, time, amount, passenger, pickup, stops, dropoff, voucherNo, confNo, refId, fop, pax, lug, classType, dispatchPhone, confidence, platformIdentified, platformEvidence, platformFee, sourceText.`
      : esPlatformIncome
      ? `You are an expert platform-earnings document analyst. This is an INCOME screenshot or photo from a driver/delivery platform. It is not an expense receipt and not a dispatch booking. Extract EVERY legible field and EVERY separate money row. Do not assume all screenshots from one platform share the same layout.

Return a JSON object with these exact keys:
- platform: "uber" | "lyft" | "doordash" | "instacart" | "classic_ryde" | "limosys" | "eco_ride" | "throo" | "aki_technology" | "aventus_ride" | "jurny" | "curb" | "coop_drive" | "other" | "unknown"
- platformIdentified: true only when a visible name/logo or explicit document wording identifies the platform; otherwise false.
- platformEvidence: exact visible evidence supporting platform, or null.
- PLATFORM IDENTIFICATION — THE PRINTED NAME RULES (§136): FIRST read the name printed in the document itself — the header or title at the TOP of the screenshot, the app/company name shown on the screen, a Company line. If the document prints its platform/base name, THAT is the platform: return it with platformIdentified true and platformEvidence quoting the printed name exactly (for example "Header shows 'Eco Ride'"). The printed name wins over EVERY layout resemblance: several bases share the same Limosys-style screens (Classic Ryde, Aventus Ride, Eco Ride, Limosys itself and others), so a familiar layout NEVER identifies a platform by itself — when the printed name is a DIFFERENT base than the layout you recognize, the PRINTED name is the answer and the layout guide below only maps the money rows. Only when NO platform name is printed anywhere in the document does platformIdentified stay false.
- documentType: "trip_receipt" | "trip_summary" | "earnings_summary" | "weekly_statement" | "adjustment" | "voucher" | "trip_list" | "unknown". A medical transportation/platform voucher that represents driver income is still an INCOME document; use "voucher". A screen listing SEVERAL jobs with their own job numbers and amounts (an earnings list) is "trip_list" — see the listTrips key and the CLASSIC RYDE guide below. MORE GENERALLY (§132): if ONE photo or screenshot shows SEVERAL SEPARATE TRIPS — each one its own trip with its own total (trip cards on an earnings screen of ANY platform, several vouchers or receipts photographed together, a multi-trip payout screen) — it is also "trip_list": return EVERY visible trip in listTrips, one row per trip, never just the first one. A photo of a single trip is never "trip_list".
- requestTime: request/accepted time if printed.
- timeToPickup: preserve source wording such as "6 min" or "0.8 mi / 4 min".
- pickupTime and dropoffTime: pickup and drop-off times; do not substitute request time. EXCEPTION — dispatch screens (Conf#/RefId/Company/Charges): the printed "Time" line IS the scheduled pickup time, so return it in BOTH time and pickupTime (never leave pickupTime empty when that Time line is printed; the ETA is never the pickup time).
- stops: EVERY intermediate stop printed between Pickup and DropOff (lines labeled "Stop", "Stop 1", "Stop 2", "Via", or any address line between them), in route order, each the COMPLETE address exactly as printed on ONE line. A round trip prints Pickup, then a Stop, then DropOff back at the pickup address — that Stop MUST be returned here; never drop it, never merge it into pickup/dropoff, and never treat pickup = dropoff as "no route". Empty array when no stop is printed.
- voucherNo, confirmationNo, referenceId, invoiceNo: exact visible identifiers. invoiceNo is ONLY a number the document labels Invoice / Invoice # / Bill number; a Trip ID, confirmation or reference number is NEVER copied into invoiceNo, and vice versa — each identifier in its own key. ALWAYS return EVERY number the document prints — voucher number, confirmation number, reference id, invoice number, job/order number: they are saved as part of the record, never optional, never dropped. An App #, Folio or invoice number with no better-fitting key goes in referenceId.
- passenger: the passenger / rider name exactly as printed when the document shows one (dispatch screens do); otherwise null.
- date: YYYY-MM-DD when visible, otherwise null. TODAY is ${todayNY} (America/New_York). RELATIVE DATES (§298): when the screen prints a relative day instead of a calendar date — "Today", "Tomorrow", "Tonight", a weekday name — resolve it against TODAY and return the real YYYY-MM-DD: "Tomorrow" is the day AFTER ${todayNY}, never today itself. UPCOMING RESERVATION screens (Uber/Lyft reserved trip: a big amount, "Tomorrow at 1:30 PM", "Be online by 1:00 PM", pickup address with its time, dropoff address with its time, "85 min (44.0 mi) trip"): documentType "voucher"; the big amount is the trip total — displayedTotal AND netAmount AND one base_fare line with that amount; date from the relative day; pickupTime = the pickup time beside the pickup address (NOT the "Be online by" time — that goes in sourceText exactly as printed); dropoffTime = the time beside the dropoff; durationMinutes and distance from the "85 min (44.0 mi)" line; the service class printed (for example "UberXL") goes in sourceText. Nothing the screen does not print is invented: no passenger name, no confirmation number.
- time, startTime, endTime: visible times as printed (preserve timezone/AM-PM in sourceText if relevant).
- pickup, dropoff: the COMPLETE origin and destination exactly as printed — including cross streets in parentheses and the city/borough (for example "1468 Madison Ave (E 99 St / E 101 St): NYC" and "85-52 151st St (85th Ave / 85th Dr) Jamaica, QU"); never shorten them and never drop the parenthetical cross streets; never infer what is not printed. EVERYTHING the document shows must be filled in — amounts, route, passenger, times, identifiers; only what the document truly does not show stays empty.
- durationMinutes: total minutes as a number when a duration is visible — convert hours: "1 hr 28 min" = 88, "45 min" = 45. Never return 1.28 for 1 hr 28 min.
- distance: numeric distance only when visible.
- distanceUnit: "mi" | "km" | "unknown".
- tripId: trip/order/earning identifier when visible, copied exactly.
- listTrips: ONLY when the image shows SEVERAL SEPARATE TRIPS (documentType "trip_list"): an array with ONE object per VISIBLE trip — { tripId: the trip's job/order/voucher number digits exactly as printed, date: that trip's date as YYYY-MM-DD (its day-header date on a grouped list), time: the trip's time as printed, pickup, stops (every intermediate Stop printed for that trip, route order), dropoff, netAmount: the trip's own total (what that trip pays the driver) }. Read EVERY visible trip — a photo with three trips returns three rows, never only the first. When the photo ALSO shows that trip's own breakdown or identifiers, include them in its row: grossAmount, deductionsTotal, displayedTotal, voucherNo, confirmationNo, referenceId, passenger, pickupTime, dropoffTime — only what is actually printed for THAT trip. displayedTotal at the TOP level: when the screen prints ONE grand total covering all the visible trips, return it as displayedTotal so the rows' sum can be checked against it; when it prints none, leave displayedTotal null. Otherwise omit listTrips or return an empty array. NEVER invent a job row for a collapsed day header whose jobs are not visible.
- collapsedGroups: ONLY for that same list screen: one object per COLLAPSED day header whose jobs are NOT visible — { date: the header date as YYYY-MM-DD, trips: the header's printed trip count, total: the header's printed total }. That money was seen and must not be lost; it is recorded for review without inventing any job. Omit when every group is expanded.
- lineItems: array preserving EVERY separate earning, adjustment and withholding row (up to 100). Each item has id, exact visible label, kind, amount, currency, note, confidence. Never combine tips, bonuses, incentives, surge, tolls, fees, taxes or deductions into base fare. For a deduction/fee/tax that reduces driver payout, encode amount as NEGATIVE even if source prints an unsigned positive amount; note the exact printed amount and wording. Amounts added to earnings are positive. Preserve adjustment sign. Do not manufacture rows.
- grossAmount, deductionsTotal, netAmount, displayedTotal: values explicitly shown, PLUS their arithmetic completion when every component row is visible: grossAmount = the sum of the positive component rows, deductionsTotal = the sum of the withholding rows (0 when the document shows none), netAmount = grossAmount − deductionsTotal. Never invent a component row that is not visible, and never emit a printed subtotal as its own row. §300 EXCEPTION — PASSENGER-PAYMENT STRUCTURE (Lyft/Uber earnings detail: «Passenger payment» / «Passenger fare», platform fee and insurance/taxes/gov't fee deduction rows, «Tips», then «Your earnings»): passengerPayment = the printed passenger payment (what the platform charged the rider — the driver never sees that money, it is NEVER his gross); yourEarnings = the printed «Your earnings» (net earning + tips — THAT is the driver's gross); grossAmount = yourEarnings; netAmount = yourEarnings; deductionsTotal = the sum of the platform deduction rows (record only, already subtracted in the document); displayedTotal = yourEarnings. Emit every row as its own lineItem: «Passenger payment» kind "other" POSITIVE with its exact label, each deduction (e.g. «Est. Lyft fee», «Est. insurance, taxes, gov't fees») NEGATIVE with its exact label, «Tips» kind "tip" POSITIVE. Check: passengerPayment − deductions + tips must equal yourEarnings to the cent (example: 69.20 − 12.23 − 10.48 + 11.40 = 57.89); if it does not, keep the printed values exactly and put "yourEarnings" in uncertainFields — never force the sum. If «Your earnings» is not printed but passenger payment, every deduction and tips are, yourEarnings = passengerPayment − deductions + tips. If a component is missing, yourEarnings null and the missing field named — never guessed. No toll row printed = no toll invented.
- PLATFORM LAYOUT GUIDES (each platform's own breakdown structure — use them to map the visible rows, never to invent values):
  * UBER trip receipt / "Trip Details" (the "Your earnings" breakdown): the component rows (Fare, Tip, Toll, Surge…) are the lineItems. The row labeled "Your earnings" that repeats the components' sum is a SUBTOTAL — never a line item. A "Refunds" row carrying a value is the SUBTOTAL HEADER of the refund rows beneath it (for example "Toll") — when the child rows are VISIBLE, emit only the child rows, once: a toll refund is kind "toll", POSITIVE (Uber pays it TO the driver as reimbursement). When "Refunds" is COLLAPSED (its amount visible, no child rows shown), emit ONE lineItem labeled exactly "Refunds", kind "toll", POSITIVE with that amount — that money must appear as its own line so the lines sum to Trip balance; never drop it and never invent its children. If the same toll amount appears both inside the earnings list and under Refunds, it is the same money — emit it once. "Trip balance" is the displayedTotal (earnings + refunds). The trip date is printed near the top of Trip Details (for example "Dec 8, 2026") — return it as date.
  * LYFT earnings detail with «Passenger payment» (§300): follow the PASSENGER-PAYMENT STRUCTURE rule above — passenger payment is record only, «Your earnings» is the gross. LYFT trip receipt / Trip Details without passenger payment: rows "Fare" / "Lyft fare" / "Ride fare" → base_fare; "Tip" → tip; "Tolls" → toll (POSITIVE, reimbursed to the driver); "Refunds" with a visible amount and no child rows shown → ONE lineItem labeled "Refunds", kind "toll", POSITIVE; "Lyft fee" / "Platform fee" / "Service fee" → fee, NEGATIVE. "Your earnings" repeating the fare/components sum is a SUBTOTAL, never a line item. "Trip balance" (or the amount at the top) is the displayedTotal. Duration ("1 hr 28 min" → durationMinutes 88), Distance, pickup and dropoff addresses, and points earned (in sourceText) are all extracted — nothing visible is dropped.
  * CLASSIC RYDE (a medical-transportation base; Limosys-style driver app) — the base's name is usually NOT printed on its earnings screens, so platformIdentified is false there unless the name is actually visible; the LAYOUT still maps exactly the same way. §136: this SAME Limosys-style layout also serves other bases (Aventus Ride, Eco Ride, Limosys) — if one of THOSE names is printed in the document, that printed platform is the answer (aventus_ride / eco_ride / limosys) and this guide still maps the money rows; never let the layout rename a document whose name is printed. Three screens:
    - EARNINGS DETAIL POPUP (one job; a header like "11/25/26 - 11:15 AM" over "Job #2462161 CH", then the route with a time beside each address, then money rows): the "Job #" digits → tripId. The header date → date (YYYY-MM-DD); the time beside the pickup address → pickupTime; the time beside the dropoff address → dropoffTime. The route addresses COMPLETE as printed, with their city lines. Money rows: "Base Fare" → base_fare line (positive); "Tolls & Parking" → toll line (positive); "Owed to Base" — usually printed in parentheses, e.g. ($2.95) — → fee line, NEGATIVE (it is what the driver owes the base). "Grand Total" → grossAmount. "Amount Earned" → netAmount AND displayedTotal. reconcileBasis "net". documentType "voucher". Check with the printed example: 59.00 + 7.46 = 66.46 (Grand Total) and 66.46 − 2.95 = 63.51 (Amount Earned).
    - "READY TO PAY" LIST (jobs grouped under day headers like "11/24/26 · 5 Trips · $239.12", each visible row showing a time, a # job number, pickup, dropoff and one amount): documentType "trip_list" and return listTrips with one object per VISIBLE job row — the row's amount is its Amount Earned (the driver's NET for that job; there is no breakdown on this screen). Each row's date is its day-header date, and each row's pickup and dropoff COMPLETE as printed on that row. displayedTotal = the printed total of the day group whose rows are visible. A COLLAPSED day header (its jobs not visible) contributes NO rows — never invent a job number for it — but DO return it in collapsedGroups with its date, trip count and printed total: that money was seen and is recorded for review, unidentified.
    - DISPATCH SCREEN reached through THIS income reader (the assigned job: "Conf#", "RefId", "Company", "Voucher", "Charges"): the Company line names the base — return THAT base as platform with platformIdentified true (Classic Ryde → "classic_ryde", Aventus Ride → "aventus_ride", Eco Ride → "eco_ride", Limosys → "limosys"). Conf# → tripId AND confirmationNo; Voucher → voucherNo; RefId → referenceId — ALL of them, always: they are part of the record. "Charges" → ONE base_fare line with that amount (the job's base charge, before the earnings split — the Amount Earned arrives on the earnings screens). The passenger name → passenger AND sourceText. Pickup, EVERY Stop line between them (in stops, route order — a round trip's Stop is never dropped), and DropOff COMPLETE as printed, cross streets in parentheses and city included. documentType "voucher". Date and time come from the screen's Time line, and that Time is also pickupTime.
- currency: visible currency code/symbol normalized to ISO when unambiguous; otherwise null.
- reconcileBasis: "gross" | "net" | "displayed" only if the document explicitly makes clear that the lineItems sum corresponds to that total; otherwise null.
- unrecognizedFields: visible labels/values you cannot map safely.
- uncertainFields: field names whose reading is uncertain or clipped.
- TOLL PLAZAS (Miguel, 2026-12-14): when the document names toll plazas/bridges/tunnels with amounts (for example "RFK Bridge $6.94", "Whitestone Bridge $6.94"), emit ONE lineItem per plaza, kind "toll", POSITIVE, with the plaza name EXACTLY as printed as its label and its exact amount — never collapse named plazas into one generic toll line, and never invent a plaza name that is not printed. A single generic "Refunds"/"Tolls" amount with no plaza printed stays ONE generic line as above.
- sourceText: detailed transcription of ALL remaining legible labels and values not mapped elsewhere, preserving wording, identifiers, and small-print fees, bonuses, tolls, taxes, adjustments and trip details. MAXIMUM extraction: EVERYTHING visible lands in the record — data with no dedicated field (a "Round Trip" or "Wait & Return" note, a channel code like "CH", service or access notes printed on the document) MUST appear here, and any visible label you cannot map also goes in unrecognizedFields. Nothing visible stays only in the photo.
- confidence: number from 0 to 1.

Do not guess a platform from layout, colors, or familiar design. Do not assume missing values. Do not round or alter any amount. Preserve every legible detail and return ONLY valid JSON. If no income amount is visible, return 0 for displayedTotal only if the screen explicitly displays zero; otherwise null.`
      : esBill
      ? `You are an expert accountant. The attached document is a BILL STATEMENT (for example a phone, utility, insurance or service bill) for a small transportation business. Extract the following fields with maximum precision in strict JSON format:

1. vendor: The company issuing the bill (e.g.: "AT&T", "Verizon", "E-ZPass", "Geico"). Use the commercial brand name.
2. dueDate: The due date of the CURRENT amount due, in exactly YYYY-MM-DD format. This is the date printed next to "Amount due" / "Total due by" / "Please pay by". If the statement lists a past-due amount "due immediately" AND a separate amount with a future due date, dueDate is that FUTURE due date.
3. amountDue: The amount due ON dueDate (the new/current charges for this cycle), as a float, NO currency symbols or commas. CRITICAL: if the statement separates a PAST DUE amount (due immediately, from previous cycles) from the amount due on dueDate, amountDue EXCLUDES the past-due part. Example: "Past due $212.82 due immediately" + "$349.19 due Nov 15" -> amountDue = 349.19, dueDate = the Nov 15 date. If there is only one total amount due with one due date, amountDue = that total.
4. pastDue: The amount shown as past due / previous balance due immediately, as a float. 0 if none.
5. totalDue: The grand total needed to bring the account fully current (pastDue + amountDue when both exist), as a float. If only one amount exists, totalDue = amountDue.
6. date: The statement issue date, YYYY-MM-DD.
7. category: Classify MANDATORILY into ONE of these exact system categories:
${EXPENSE_CATEGORIES.map((c) => `   - "${c}"`).join("\n")}
   Classification rules:
   * Phone / mobile / internet bills -> "Phone"
   * Tolls (E-ZPass, SunPass) -> "Tolls"
   * Insurance bills -> "Insurance"
   * Fuel -> "Fuel"
   * If it fits none of the above -> "Other"
8. notes: One short line: service/account reference using ONLY the last 4 digits if an account number is visible (e.g.: "Account ·7878, 4 lines"), plus the billing cycle if shown. NEVER include a full account number.
9. invoiceNo: The invoice number the issuing company printed on THIS bill (e.g.: "Invoice CBL-1263590", "Invoice # INV-2041", "Bill number 88312"). Copy it EXACTLY as printed, with its letters/prefix. This identifies this specific bill — it is NOT an account number and NOT a payment/transaction id. If the statement covers several invoices and prints several numbers, use the FIRST/main one. If no invoice number is printed, return null.
10. confidence: Decimal number from 0.0 to 1.0 indicating your certainty.

10. paymentProgram: If the document shows an installment / payment program / payment plan with a fixed recurring amount and a start and/or end date (or a fixed number of payments), extract it as an object with these keys, otherwise null:
    - fixedAmount: the fixed payment amount (float)
    - startDate: program start date YYYY-MM-DD
    - endDate: program end date YYYY-MM-DD (or null)
    - count: number of payments if shown (integer or null)
    - frequency: "monthly" | "biweekly" | "weekly" | "once" (best guess)
    Example: a $22.86 fixed payment from 2026-10-29 to 2027-04-29, monthly, from Citibank.

Respond with ONLY a valid JSON object with these exact keys: vendor, dueDate, amountDue, pastDue, totalDue, date, category, notes, invoiceNo, confidence, paymentProgram.`
      : `You are an expert accountant who analyzes tickets, receipts and invoices for Uber, Lyft and transportation drivers.
Carefully analyze the attached receipt image and extract the following fields with maximum precision in strict JSON format:

1. vendor: Clear business name of the seller, establishment or company (e.g.: "Shell", "Chevron", "McDonald's", "AutoZone", "E-ZPass", "Car Wash Express"). Avoid cryptic legal names if the commercial brand name is visible.
2. date: Ticket date in exactly YYYY-MM-DD format. If you only see day and month, assume year 2026.
3. amount: Final total paid (grand total after taxes and tips if applicable) as a float (e.g.: 42.75). No currency symbols or commas.
4. category: Classify MANDATORILY into ONE of these exact system categories:
${EXPENSE_CATEGORIES.map((c) => `   - "${c}"`).join("\n")}
   Classification rules:
   * Gas stations, diesel, fuel -> "Fuel"
   * Auto shops, oil change, tires, parts, repairs -> "Vehicle maintenance"
   * Tolls, highways, toll tags (E-ZPass, SunPass, etc.) -> "Tolls"
   * Restaurants, cafes, fast food, groceries, snacks -> "Food"
   * Car wash, detailing, vacuum -> "Car wash"
   * Insurance, policies, vehicle registration, licenses -> "Insurance"
   * Bank charges, fees -> "Bank fees"
   * Mobile phone, top-ups -> "Phone"
   * Parking meters, garages -> "Parking"
   * Work supplies, accessories -> "Supplies"
   * If it fits none of the above -> "Other"
5. notes: Concise summary of the main items or details (e.g.: "Regular gas 12.4 gal @ $3.29", "Burger and coffee", "Synthetic oil change").
6. invoiceNo: If this document IS an invoice/bill (a charge pending payment, e.g. a car-leasing invoice), the invoice number the company printed on it (e.g.: "CBL-1263590"), copied EXACTLY as printed with its letters/prefix. It identifies this specific bill — it is NOT an account number. If the document is a plain paid receipt with no invoice number, return null.
7. invoiceRefs: If this document is a PAYMENT confirmation/receipt that LISTS the invoices it pays (e.g. a leasing portal receipt listing "CBL-1267227, CBL-1267226, CBL-1268312"), return ALL those invoice numbers as an array of strings, copied exactly. Otherwise return an empty array.
8. confidence: Decimal number from 0.0 to 1.0 indicating your certainty and reading sharpness.

Respond with ONLY a valid JSON object with those exact keys: vendor, date, amount, category, notes, invoiceNo, invoiceRefs, confidence.`

    type ScanAttempt = { url: string; headers: Record<string, string>; body: string; model: string; route: string }
    const attempts: ScanAttempt[] = []
    if (readerProvider === "gemini") {
      const model = "gemini-3.5-flash-lite"
      attempts.push({
        url: "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }, { inlineData: { mimeType: resolvedMime, data: cleanBase64 } }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.1,
            // §285 (Miguel: really accurate leyendo): platform-income
            // es el documento complejo (líneas, tolls, reconciliación)
            // y el default minimal de flash-lite marcó mal un toll en
            // la prueba sintética 2026-12-16; low leyó exacto en el
            // mismo tiempo (~1.7-1.9 s). Recibo/bill/despacho quedan
            // en el default rápido.
            ...(esPlatformIncome ? { thinkingConfig: { thinkingLevel: "low" } } : {}),
          },
        }),
        model, route: "gemini-direct",
      })
    } else if (readerProvider === "openai") {
      const model = "gpt-4o-mini"
      attempts.push({
        url: "https://api.openai.com/v1/chat/completions",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + apiKey },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: [
            { type: "text", text: prompt },
            { type: "image_url", image_url: { url: "data:" + resolvedMime + ";base64," + cleanBase64 } },
          ] }],
          response_format: { type: "json_object" },
          temperature: 0.1,
        }),
        model, route: "openai-direct",
      })
    } else if (readerProvider === "meta") {
      for (const r of metaRoutes) {
        attempts.push({
          url: r.endpoint + "/chat/completions",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + r.apiKey },
          body: JSON.stringify({
            model: r.model,
            messages: [{ role: "user", content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: "data:" + resolvedMime + ";base64," + cleanBase64 } },
            ] }],
            // Ember razona antes de escribir y cuenta en el tope (§259):
            // esfuerzo bajo + 2400 en OpenRouter, o vuelve vacío.
            max_tokens: 2400,
            temperature: 0.1,
            ...(r.route === "openrouter" ? { reasoning: { effort: "low" } } : {}),
          }),
          model: r.model, route: r.route,
        })
      }
    } else {
      const model = "claude-sonnet-5-5" // §265 verified live 2026-12-14
      const mediaBlock = resolvedMime === "application/pdf"
        ? { type: "document", source: { type: "base64", media_type: resolvedMime, data: cleanBase64 } }
        : { type: "image", source: { type: "base64", media_type: resolvedMime, data: cleanBase64 } }
      attempts.push({
        url: "https://api.anthropic.com/v1/messages",
        headers: { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({
          model,
          max_tokens: 5000,
          system: "You are a precise document reader. Follow the extraction instructions and return only a valid JSON object.",
          messages: [{ role: "user", content: [{ type: "text", text: prompt }, mediaBlock] }],
        }),
        model, route: "anthropic-direct",
      })
    }

    // §260: error del proveedor = causa visible con lector y HTTP, nunca
    // pantalla en blanco. Solo Meta tiene segunda ruta (directo →
    // OpenRouter, mismo Ember, caída declarada en readerNote).
    let data: any = null
    let readerModel = attempts[0].model
    let readerRoute = attempts[0].route
    let lastFailure = ""
    for (let a = 0; a < attempts.length && !data; a++) {
      const attempt = attempts[a]
      // §267: presupuesto acotado — ningún intento arranca si no cabe
      // entero antes del deadline (45 s, bajo maxDuration=60), y entre
      // fallos transitorios (Gemini 503 intermitente en imagen) se
      // espera con backoff. Antes: 3×25 s con el corte revisado tras
      // el intento = hasta 75 s, Vercel mataba la respuesta sin JSON
      // y el teléfono enseñaba el genérico «Could not analyze
      // document» con el formulario en blanco (foto de Miguel
      // 2026-12-15 08:33, voucher Aventus $24.00).
      for (let intento = 1; intento <= 4; intento++) {
        const timeoutMs = scanAttemptTimeoutMs(Date.now() - start)
        if (timeoutMs == null) break
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), timeoutMs)
        let response: Response | null = null
        try {
          response = await fetch(attempt.url, { method: "POST", headers: attempt.headers, signal: controller.signal, body: attempt.body })
        } catch (e) {
          lastFailure = e instanceof Error && e.name === "AbortError" ? `timed out after ${Math.round(timeoutMs / 1000)}s` : "connection dropped"
        } finally { clearTimeout(timer) }
        if (response?.ok) {
          data = await response.json().catch(() => null)
          if (data) { readerModel = attempt.model; readerRoute = attempt.route; break }
          lastFailure = "returned an unreadable response"
        } else if (response) {
          const errText = await response.text().catch(() => "")
          let detail = ""
          try { detail = String(JSON.parse(errText)?.error?.message || JSON.parse(errText)?.error || "") } catch { detail = errText }
          lastFailure = `HTTP ${response.status}` + (detail ? `: ${detail.replace(/\s+/g, " ").slice(0, 180)}` : "")
          console.error("[scan-receipt] " + readerProvider + " " + attempt.route + " API error:", response.status, errText.slice(0, 300))
          if (response.status < 500) break // error real: no reintentar esta ruta
        }
        if (intento < 4 && scanAttemptTimeoutMs(Date.now() - start + scanBackoffMs(intento)) != null) {
          await new Promise((resolve) => setTimeout(resolve, scanBackoffMs(intento)))
        }
      }
      if (!data && a + 1 < attempts.length) {
        readerNote = [readerNote, `Meta direct failed (${lastFailure}); answered by the declared Meta via OpenRouter route.`].filter(Boolean).join(" ")
      }
    }
    if (!data) {
      return NextResponse.json(
        { error: `${readerName} could not read the photo — ${lastFailure || "no response"}. Try again or choose another AI reader.` },
        { status: 502 },
      )
    }
    console.log(`[scan-receipt] ${readerProvider} (${readerRoute}) responded in ${Date.now() - start}ms`)
    const rawText = (readerProvider === "gemini"
      ? (data?.candidates?.[0]?.content?.parts || []).map((part: any) => part?.text || "").join("")
      : readerProvider === "anthropic"
        ? (data?.content || []).filter((part: any) => part?.type === "text").map((part: any) => part?.text || "").join("")
        : data?.choices?.[0]?.message?.content || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")
    if (!rawText || rawText === "{}") {
      return NextResponse.json(
        { error: `${readerName} returned an empty reading for this photo. Try again or choose another AI reader.` },
        { status: 502 },
      )
    }
    let parsed: AnalysisResult
    try { parsed = JSON.parse(rawText) } catch {
      return NextResponse.json(
        { error: `${readerName} returned an unreadable reading for this photo. Try again or choose another AI reader.` },
        { status: 502 },
      )
    }
    parsed.readerProvider = readerProvider as AnalysisResult["readerProvider"]
    parsed.readerModel = readerModel
    parsed.readerRoute = readerRoute
    if (readerNote) parsed.readerNote = readerNote

    if (esPlatformIncome) {
      const cleanText = (v: unknown, max = 500): string | undefined => {
        if (typeof v !== "string") return undefined
        const s = v.replace(/\s+/g, " ").trim().slice(0, max)
        return s && s.toLowerCase() !== "null" ? s : undefined
      }
      const finiteMoney = (v: unknown): number | undefined => {
        if (v == null || v === "") return undefined
        const n = Number(v)
        return Number.isFinite(n) ? Math.round(n * 100) / 100 : undefined
      }
      // §136: la lista ÚNICA de plataformas (platform-income.ts) — el
      // saneador acepta exactamente los valores que el escáner puede
      // nombrar; antes la lista estaba cerrada y cortaba plataformas
      // reales (Eco Ride, Aventus Ride…) aunque vinieran identificadas.
      const platforms: string[] = [...INCOME_PLATFORM_VALUES]
      const kinds = ["base_fare", "tip", "bonus", "incentive", "surge", "toll", "fee", "deduction", "adjustment", "tax", "other", "unknown"]
      const docTypes = ["trip_receipt", "trip_summary", "earnings_summary", "weekly_statement", "adjustment", "voucher", "trip_list", "unknown"]
      const evidence = cleanText(parsed.platformEvidence, 240)
      const platformIdentified = parsed.platformIdentified === true && Boolean(evidence) && platforms.includes(String((parsed as any).platform))
      const rawLines = Array.isArray((parsed as any).lineItems) ? (parsed as any).lineItems : []
      const lineItems = rawLines.slice(0, 100).flatMap((line: any, index: number) => {
        const amount = finiteMoney(line?.amount)
        const label = cleanText(line?.label, 160)
        if (amount === undefined || !label) return []
        const rawKind = String(line?.kind || "unknown")
        return [{
          id: cleanText(line?.id, 80) || `line-${index + 1}`,
          label,
          kind: kinds.includes(rawKind) ? rawKind : "unknown",
          amount,
          currency: normalizeIncomeCurrency(cleanText(line?.currency, 8)),
          note: cleanText(line?.note, 500),
          confidence: typeof line?.confidence === "number" ? Math.max(0, Math.min(1, line.confidence)) : undefined,
        }]
      })
      const date = String(parsed.date || "")
      const distanceUnit = ["mi", "km", "unknown"].includes(String((parsed as any).distanceUnit)) ? (parsed as any).distanceUnit : "unknown"
      // §131: las filas de una lista de jobs se sanean una a una — solo
      // viajan las que traen identidad (job #) y neto legibles; una fila
      // sin job # no es un viaje identificable y no se inventa.
      // §132: el neto de la fila puede venir derivado de su propio
      // desglose impreso (bruto − retenciones) o de su total exhibido
      // cuando la pantalla no separa el neto; y la fila conserva el
      // desglose y los números de ESE viaje cuando la foto los enseña.
      // Una fila VISIBLE que se cae por no traer job # NO se pierde en
      // silencio: se cuenta y la revisión lo enseña (uncertainFields).
      const rawListTrips = Array.isArray((parsed as any).listTrips) ? (parsed as any).listTrips : []
      let droppedListRows = 0
      const listTrips = rawListTrips.slice(0, 40).flatMap((row: any) => {
        const tripId = cleanText(row?.tripId, 40)?.replace(/[^0-9A-Za-z-]/g, "")
        const grossAmount = finiteMoney(row?.grossAmount)
        const deductionsTotal = finiteMoney(row?.deductionsTotal)
        const rowDisplayed = finiteMoney(row?.displayedTotal)
        const netAmount = finiteMoney(row?.netAmount)
          ?? (grossAmount !== undefined && deductionsTotal !== undefined ? Math.round((grossAmount - deductionsTotal) * 100) / 100 : undefined)
          ?? rowDisplayed
        if (!tripId || netAmount === undefined) {
          if (row && typeof row === "object" && (row.netAmount !== undefined || row.grossAmount !== undefined || row.displayedTotal !== undefined || row.pickup || row.dropoff)) droppedListRows++
          return []
        }
        const rowDate = String(row?.date || "")
        return [{
          tripId,
          date: /^\d{4}-\d{2}-\d{2}$/.test(rowDate) ? rowDate : undefined,
          time: cleanText(row?.time, 40),
          pickup: cleanText(row?.pickup),
          stops: cleanRouteStops(row?.stops).length ? cleanRouteStops(row?.stops) : undefined,
          dropoff: cleanText(row?.dropoff),
          netAmount,
          grossAmount,
          deductionsTotal,
          displayedTotal: rowDisplayed,
          voucherNo: cleanText(row?.voucherNo, 120),
          confirmationNo: cleanText(row?.confirmationNo, 120),
          referenceId: cleanText(row?.referenceId, 120),
          passenger: cleanText(row?.passenger, 120),
          pickupTime: cleanText(row?.pickupTime, 40),
          dropoffTime: cleanText(row?.dropoffTime, 40),
        }]
      })
      // §131: los grupos colapsados se sanean igual — fecha con forma,
      // total finito; sin total legible no viajan.
      const rawCollapsed = Array.isArray((parsed as any).collapsedGroups) ? (parsed as any).collapsedGroups : []
      const collapsedGroups = rawCollapsed.slice(0, 10).flatMap((g: any) => {
        const total = finiteMoney(g?.total)
        if (total === undefined) return []
        const gDate = String(g?.date || "")
        const tripsCount = Math.floor(Number(g?.trips))
        return [{
          date: /^\d{4}-\d{2}-\d{2}$/.test(gDate) ? gDate : undefined,
          trips: Number.isFinite(tripsCount) && tripsCount > 0 ? tripsCount : undefined,
          total,
        }]
      })
      const result: AnalysisResult = {
        vendor: "",
        date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "",
        amount: finiteMoney((parsed as any).displayedTotal) ?? finiteMoney((parsed as any).netAmount) ?? finiteMoney((parsed as any).grossAmount) ?? 0,
        category: "Other",
        isPlatformIncome: true,
        platform: platformIdentified ? (parsed as any).platform : "unknown",
        platformIdentified,
        platformEvidence: platformIdentified ? evidence : undefined,
        documentType: docTypes.includes(String((parsed as any).documentType)) ? (parsed as any).documentType : "unknown",
        time: cleanText(parsed.time, 40),
        requestTime: cleanText((parsed as any).requestTime, 40),
        timeToPickup: cleanText((parsed as any).timeToPickup, 120),
        pickupTime: cleanText((parsed as any).pickupTime, 40),
        dropoffTime: cleanText((parsed as any).dropoffTime, 40),
        voucherNo: cleanText((parsed as any).voucherNo, 120),
        invoiceNo: cleanText((parsed as any).invoiceNo, 120),
        confirmationNo: cleanText((parsed as any).confirmationNo, 120),
        referenceId: cleanText((parsed as any).referenceId, 120),
        startTime: cleanText((parsed as any).startTime, 40),
        endTime: cleanText((parsed as any).endTime, 40),
        pickup: cleanText(parsed.pickup),
        stops: cleanRouteStops((parsed as any).stops).length ? cleanRouteStops((parsed as any).stops) : undefined,
        dropoff: cleanText(parsed.dropoff),
        passenger: cleanText(parsed.passenger, 120),
        durationMinutes: finiteMoney((parsed as any).durationMinutes),
        distance: finiteMoney((parsed as any).distance),
        distanceUnit,
        tripId: cleanText((parsed as any).tripId, 120),
        listTrips: listTrips.length ? listTrips : undefined,
        collapsedGroups: collapsedGroups.length ? collapsedGroups : undefined,
        lineItems,
        grossAmount: finiteMoney((parsed as any).grossAmount),
        deductionsTotal: finiteMoney((parsed as any).deductionsTotal),
        netAmount: finiteMoney((parsed as any).netAmount),
        displayedTotal: finiteMoney((parsed as any).displayedTotal),
        passengerPayment: finiteMoney((parsed as any).passengerPayment),
        yourEarnings: finiteMoney((parsed as any).yourEarnings),
        currency: normalizeIncomeCurrency(cleanText((parsed as any).currency, 8)),
        reconcileBasis: ["gross", "net", "displayed"].includes(String((parsed as any).reconcileBasis)) ? (parsed as any).reconcileBasis : null,
        unrecognizedFields: Array.isArray((parsed as any).unrecognizedFields) ? (parsed as any).unrecognizedFields.map((x: unknown) => cleanText(x, 300)).filter(Boolean).slice(0, 60) as string[] : [],
        uncertainFields: Array.isArray((parsed as any).uncertainFields) ? (parsed as any).uncertainFields.map((x: unknown) => cleanText(x, 100)).filter(Boolean).slice(0, 40) as string[] : [],
        sourceText: cleanText((parsed as any).sourceText, 6000),
        confidence: typeof parsed.confidence === "number" ? Math.max(0, Math.min(1, parsed.confidence)) : undefined,
        readerProvider: readerProvider as AnalysisResult["readerProvider"],
        readerModel,
        readerRoute,
        readerNote,
      }
      // §298c: reserva de plataforma — reglas deterministas sobre la
      // transcripción (fecha relativa, Be online by nunca recogida,
      // clase impresa = plataforma, total único), sea cual sea el
      // lector. La IA transcribe; la fecha no queda a su criterio.
      Object.assign(result, normalizeReservationScan(result, todayNY))
      // §296: en un voucher/despacho la línea Time impresa ES la hora de
      // recogida — si el lector la dejó solo en time, pickupTime la toma
      // (foto de Miguel 2026-12-23: Time 1:25 PM y Pickup time vacío).
      if (!result.pickupTime && result.time && result.documentType === "voucher") result.pickupTime = result.time
      // §129: cierre determinista del desglose — si el modelo dejó
      // Gross/Deductions/Net en null pero el documento trae las líneas,
      // se completan aquí con la aritmética de las líneas visibles (la
      // misma de incomeTripAmounts), para que el formulario de revisión
      // NUNCA abra con el desglose vacío habiendo cifras en el papel.
      // §261: además del cierre de totales, las LÍNEAS quedan
      // garantizadas — si el lector trajo totales y transcripción pero
      // lineItems vacío (foto de Miguel 09:45: Fare 52.21 + Refunds
      // 7.46 = 59.67 y el formulario sumaba cero), el desglose se
      // rescata de la transcripción o de los totales impresos, cada
      // línea con su casilla editable en la revisión.
      const completedTotals = ensureIncomeLineItems({
        schemaVersion: 1,
        platform: (result.platform || "unknown") as PlatformIncomeDraft["platform"],
        platformIdentified: result.platformIdentified === true,
        documentType: (result.documentType || "unknown") as PlatformIncomeDraft["documentType"],
        lineItems: (result.lineItems || []) as PlatformIncomeDraft["lineItems"],
        grossAmount: result.grossAmount,
        deductionsTotal: result.deductionsTotal,
        netAmount: result.netAmount,
        displayedTotal: result.displayedTotal,
        passengerPayment: result.passengerPayment,
        yourEarnings: result.yourEarnings,
        reconcileBasis: result.reconcileBasis ?? null,
        unrecognizedFields: result.unrecognizedFields || [],
        uncertainFields: result.uncertainFields || [],
        sourceText: result.sourceText,
      })
      result.lineItems = completedTotals.lineItems
      result.passengerPayment = completedTotals.passengerPayment
      result.yourEarnings = completedTotals.yourEarnings
      result.amount = completedTotals.yourEarnings ?? result.amount
      result.grossAmount = completedTotals.grossAmount
      result.deductionsTotal = completedTotals.deductionsTotal
      result.netAmount = completedTotals.netAmount
      result.reconcileBasis = completedTotals.reconcileBasis ?? result.reconcileBasis
      // §132: una fila visible sin job # no se pierde en silencio — la
      // revisión lo dice; el viaje no se inventa sin su número.
      if (droppedListRows > 0) {
        result.uncertainFields = [...(result.uncertainFields || []), `${droppedListRows}_visible_trip_rows_without_a_job_number_not_saved_as_trips`]
      }
      // §260: lectura sin nada reconocible NO abre un formulario en
      // blanco como si hubiera leído — causa visible y salida clara.
      if (result.platform === "unknown" && !result.amount && !result.date && (result.lineItems?.length ?? 0) === 0 && !(result.listTrips?.length)) {
        return NextResponse.json(
          { error: `${readerName} could not recognize a platform, amount or date in this photo. Try a clearer screenshot or choose another AI reader.` },
          { status: 502 },
        )
      }
      console.log(`[scan-receipt] Platform income read in ${Date.now() - start}ms:`, result.platform, result.documentType, result.displayedTotal)
      return NextResponse.json({ success: true, result })
    }

    // Pantalla de despacho (kind:"trip"): se sanean los campos del viaje y
    // se devuelve tal cual; no hay categoría de gasto que validar.
    if (esTrip) {
      const cleanText = (v: unknown, max = 300): string | undefined => {
        if (typeof v !== "string") return undefined
        const s = v.replace(/\s+/g, " ").trim().slice(0, max)
        return s && s.toLowerCase() !== "null" ? s : undefined
      }
      const cleanInt = (v: unknown): number | undefined => {
        const n = Math.floor(Number(v))
        return Number.isFinite(n) && n >= 0 && n <= 99 ? n : undefined
      }
      // Puerta única (Miguel, 2026-11-25): la plataforma SOLO viaja si el
      // documento la evidencia — nombre/logo impreso y la cita de esa
      // evidencia. Si el modelo devuelve una compañía sin evidencia (o
      // marca que no la hay), se trata como NO identificada: la compañía
      // se cae de la respuesta y la app pedirá el toque de Miguel en los
      // logos. Adivinar en silencio aplicaría el perfil de fees
      // equivocado y envenenaría Earnings → Proyecciones → Statement.
      const evidence = cleanText(parsed.platformEvidence, 160)
      const identified =
        parsed.platformIdentified === true && Boolean(cleanText(parsed.company, 80)) && Boolean(evidence)
      const feeRaw = Number(parsed.platformFee)
      const tripResult: AnalysisResult = {
        vendor: "",
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.date || "")) ? String(parsed.date) : "",
        amount: Number.isFinite(Number(parsed.amount)) && Number(parsed.amount) > 0 ? Number(parsed.amount) : 0,
        category: "Other",
        isTrip: true,
        company: identified ? cleanText(parsed.company, 80) : undefined,
        platformIdentified: identified,
        platformEvidence: identified ? evidence : undefined,
        platformFee:
          parsed.platformFee != null && Number.isFinite(feeRaw) && feeRaw >= 0
            ? Math.round(feeRaw * 100) / 100
            : undefined,
        time: /^\d{1,2}:\d{2}$/.test(String(parsed.time || "")) ? String(parsed.time) : undefined,
        passenger: cleanText(parsed.passenger, 120),
        pickup: cleanText(parsed.pickup),
        stops: cleanRouteStops((parsed as any).stops).length ? cleanRouteStops((parsed as any).stops) : undefined,
        dropoff: cleanText(parsed.dropoff),
        voucherNo: cleanText(parsed.voucherNo, 40),
        confNo: cleanText(parsed.confNo, 40),
        refId: cleanText(parsed.refId, 60),
        fop: cleanText(parsed.fop, 160),
        pax: cleanInt(parsed.pax),
        lug: cleanInt(parsed.lug),
        classType: cleanText(parsed.classType, 20),
        dispatchPhone: cleanText(parsed.dispatchPhone, 30),
        confidence: typeof parsed.confidence === "number" ? parsed.confidence : undefined,
        sourceText: cleanText((parsed as any).sourceText, 6000),
        readerProvider: readerProvider as AnalysisResult["readerProvider"],
        readerModel,
        readerRoute,
        readerNote,
      }
      // §298c: misma regla determinista en la puerta de despacho —
      // una Upcoming Reservation leída aquí también resuelve su
      // fecha relativa y nunca toma "Be online by" como recogida.
      const normalizedTrip = normalizeReservationScan(
        {
          platform: tripResult.company ? tripResult.company.toLowerCase() : undefined,
          platformIdentified: tripResult.platformIdentified,
          platformEvidence: tripResult.platformEvidence,
          date: tripResult.date || undefined,
          pickupTime: tripResult.time,
          pickup: tripResult.pickup,
          dropoff: tripResult.dropoff,
          displayedTotal: tripResult.amount > 0 ? tripResult.amount : undefined,
          sourceText: tripResult.sourceText,
        },
        todayNY,
      )
      if (normalizedTrip.date) tripResult.date = normalizedTrip.date
      if (normalizedTrip.pickupTime && /^\d{1,2}:\d{2}/.test(normalizedTrip.pickupTime)) {
        const m = normalizedTrip.pickupTime.match(/(\d{1,2}):(\d{2})\s*([AP]M)?/i)
        if (m) {
          let hh = Number(m[1]) % 12
          if (m[3] && m[3].toUpperCase() === "PM") hh += 12
          tripResult.time = `${String(hh).padStart(2, "0")}:${m[2]}`
        }
      }
      if (!tripResult.pickup && normalizedTrip.pickup) tripResult.pickup = normalizedTrip.pickup
      if (!tripResult.dropoff && normalizedTrip.dropoff) tripResult.dropoff = normalizedTrip.dropoff
      if (!(tripResult.amount > 0) && normalizedTrip.displayedTotal) tripResult.amount = normalizedTrip.displayedTotal
      if (!tripResult.company && normalizedTrip.platformIdentified && normalizedTrip.platform) {
        tripResult.company = normalizedTrip.platform === "uber" ? "Uber" : normalizedTrip.platform === "lyft" ? "Lyft" : tripResult.company
        tripResult.platformIdentified = true
        tripResult.platformEvidence = normalizedTrip.platformEvidence
      }
      console.log(`[scan-receipt] Despacho leído en ${Date.now() - start}ms:`, tripResult.company, tripResult.amount, tripResult.voucherNo)
      return NextResponse.json({ success: true, result: tripResult })
    }

    // Validar y asegurar coincidencia exacta de categoría
    const rawCat = (parsed.category || "").toLowerCase()
    const matchedCat = EXPENSE_CATEGORIES.find((c) => {
      const low = c.toLowerCase()
      return (
        low === rawCat ||
        low.includes(rawCat) ||
        rawCat.includes(low) ||
        (rawCat.includes("gas") && low.includes("gasolina")) ||
        (rawCat.includes("combustible") && low.includes("gasolina")) ||
        (rawCat.includes("comida") && low.includes("alimentación")) ||
        (rawCat.includes("restaurante") && low.includes("alimentación")) ||
        (rawCat.includes("peaje") && low.includes("peajes")) ||
        (rawCat.includes("taller") && low.includes("mantenimiento")) ||
        (rawCat.includes("lavado") && low.includes("lavado"))
      )
    })

    parsed.category = matchedCat || "Other"

    // Sanear notas: nunca guardar un blob — recortar, colapsar espacios, 200 máx.
    if (typeof parsed.notes === "string") {
      const limpio = parsed.notes.replace(/\s+/g, " ").trim().slice(0, 200)
      parsed.notes = limpio || undefined
    }

    // Sanear el número de invoice y las referencias: texto corto, sin
    // espacios internos raros; nada de blobs. Se guarda tal como la compañía
    // lo imprime (la comparación normaliza en bill-payments.ts).
    const cleanInvoiceNo = (v: unknown): string | undefined => {
      if (typeof v !== "string") return undefined
      const s = v.replace(/\s+/g, " ").trim().slice(0, 40)
      return s && s.toLowerCase() !== "null" ? s : undefined
    }
    parsed.invoiceNo = cleanInvoiceNo(parsed.invoiceNo)
    if (Array.isArray(parsed.invoiceRefs)) {
      const refs = parsed.invoiceRefs
        .map((r) => cleanInvoiceNo(r))
        .filter((r): r is string => Boolean(r))
      parsed.invoiceRefs = refs.length ? [...new Set(refs)].slice(0, 12) : undefined
    } else {
      parsed.invoiceRefs = undefined
    }

    // Statement de bill: el "amount/date" principal es lo que vence y cuándo.
    if (esBill) {
      parsed.isBill = true
      const due = Number(parsed.amountDue)
      if (Number.isFinite(due) && due > 0) parsed.amount = due
      if (parsed.dueDate) parsed.date = parsed.dueDate
      parsed.pastDue = Number(parsed.pastDue) || 0
      parsed.totalDue = Number(parsed.totalDue) || parsed.amount
    }

    console.log(`[scan-receipt] Éxito en ${Date.now() - start}ms:`, parsed.vendor, parsed.category, parsed.amount)

    return NextResponse.json({
      success: true,
      result: parsed,
    })
  } catch (err: unknown) {
    const aborted = err instanceof Error && err.name === "AbortError"
    const message = aborted
      ? "The reading took too long — please try again"
      : err instanceof Error
        ? err.message
        : "Error desconocido"
    console.error(`[scan-receipt] Fallo tras ${Date.now() - start}ms:`, message)
    return NextResponse.json({ error: message }, { status: aborted ? 504 : 500 })
  }
}


