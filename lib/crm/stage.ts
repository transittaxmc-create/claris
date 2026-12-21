/**
 * Flujo de etapas del viaje y su botón de acción — UNA sola lógica
 * compartida por los tres caminos que la pantalla ofrece (hero de
 * TODAY, CAR MODE y detalle de la reserva en reservas.tsx). Vive en
 * lib como funciones puras para que el harness la ejercite sin
 * navegador (scripts/_test-crm-stage.mjs) y para que ningún camino
 * pueda divergir de los otros dos.
 *
 * FINISH TRIP CIERRA SIEMPRE (ronda Dixie, 2026-11-30): la versión
 * anterior solo completaba la reserva desde la etapa "onboard";
 * desde "arrived" el botón avanzaba a "onboard" SIN completar, y si
 * Miguel terminaba el viaje ahí (pasajero recogido y llevado, cobro
 * en mano, hoja cerrada), la reserva quedaba abierta y al día
 * siguiente seguía en "Past reservations still open" — el caso
 * Mr. Shah del 2026-11-29, una etapa antes. Regla de Miguel (estado
 * UNO entre el viaje y la reserva): terminar el viaje COMPLETA la
 * reserva en el mismo acto, se entre por donde se entre y esté el
 * viaje en la etapa que esté. Por eso:
 *
 *  - La acción de terminar (`finishTripPatch`) no mira la etapa:
 *    escribe status "Completed" siempre. El harness la ejercita
 *    etapa por etapa.
 *  - El botón de etapa, desde "arrived" u "onboard", ES el botón de
 *    terminar (su rótulo es FINISH TRIP en ambas): el pasajero ya
 *    está con Miguel y lo que queda es cerrar. Al terminar desde
 *    "arrived" la etapa queda sellada "onboard" en el récord — el
 *    pasajero sí abordó; el viaje no se finge "no empezado".
 *  - Una etapa desconocida (dato viejo o de la nube) NO reinicia el
 *    flujo a "" ni lo deja sin salida: el botón termina el viaje.
 *  - Las etapas previas ("", "enroute") siguen avanzando paso a
 *    paso: ON THE WAY arma la detección de peajes, ARRIVED marca la
 *    llegada a la recogida.
 */

export const STAGE_FLOW: string[] = ["", "enroute", "arrived", "onboard"]

export const STAGE_NAMES: Record<string, string> = {
  "": "Not started",
  enroute: "On the way",
  arrived: "Arrived",
  onboard: "On board",
}

/** Rótulo del botón de acción según la etapa actual: el botón NOMBRA
 *  la acción que va a ejecutar, no la etapa en la que estás. */
export const stageBtnLabel = (stage: string): string =>
  stage === "" ? "ON THE WAY" : stage === "enroute" ? "ARRIVED" : "FINISH TRIP"

/**
 * ¿El viaje está TERMINADO? (regla de Miguel, 2026-12-01 ~18:16 EST):
 * un trabajo terminado NO se abre — ni para navegarlo, ni para
 * enviar mensajes desde él, ni siquiera para editarlo abriendo la
 * reserva. La reserva cerrada no se abre por ningún camino; cualquier
 * corrección se hace desde la CUENTA DEL CLIENTE (su archivo ACT).
 * El candado vive en los dos puntos por donde un viaje terminado
 * podría colarse: `openReservation` en crm-screen.tsx (único sitio
 * que fija ui.resSel) y la guarda de render de TripDetailScreen
 * (cubre el viaje que se termina con el detalle ya abierto).
 * "Completed" lo escribe finishTripPatch; "Cancelled" es el otro
 * estado cerrado que las listas ya tratan como no-vigente.
 */
export const isClosedTrip = (status: string | undefined | null): boolean =>
  status === "Completed" || status === "Cancelled"

/**
 * ¿La reserva YA LLEGÓ AL LIBRO? (regla de Miguel, 2026-12-08
 * 06:36–06:38 EST): lo que no ha llegado al Libro se edita y se
 * borra directo, desde donde se vea; lo que ya está en el Libro NO
 * se edita ni se borra — el original queda intacto y la corrección
 * se hace con OTRA entrada (contra-asiento) por el camino auditado.
 *
 * La marca real que el sistema YA tiene es `paid`: al cobrarse el
 * viaje, el candado financiero de la migración
 * 20261201172000_crm_paid_reservation_financial_lock (PR #95)
 * congela sus campos financieros en la base de datos — solo el RPC
 * de corrección con service_role puede tocarlos — y la ruta
 * /api/crm/state retira esos campos de cualquier upsert del
 * dispositivo. Es decir: `paid === true` es el asiento asentado.
 * Mientras `paid` sea falso — viaje Completed con saldo (cuentas
 * por cobrar, como el QA de $3,932 del 2026-12-06), Cancelled, o
 * abierto, tenga ficha de cliente o sea huérfano (client_id null) —
 * la reserva NO ha llegado al Libro y Miguel la puede editar y
 * borrar desde cualquier pestaña donde la vea. No se inventa
 * ninguna marca paralela: se usa esta, la que el sistema ya impone.
 */
export const isPostedReservation = (r: { paid?: boolean | null } | undefined | null): boolean => !!r?.paid

/** ¿Miguel puede editar/borrar esta reserva directamente? Solo si NO ha llegado al Libro. */
export const canEditOrDeleteReservation = (r: { paid?: boolean | null } | undefined | null): boolean =>
  !isPostedReservation(r)

export type StagePatch = {
  status?: "Requested" | "Confirmed" | "Completed" | "Cancelled"
  stage?: string
  tollHits?: string[]
  updatedAt: string
  // §174 round trip: tramo de regreso vivo tras terminar/pagar la ida.
  leg?: string
  outboundDoneAt?: string
  pickupAddress?: string
  dropoffAddress?: string
  pickupLatitude?: number
  pickupLongitude?: number
  dropoffLatitude?: number
  dropoffLongitude?: number
  outboundPickupAddress?: string
  outboundDropoffAddress?: string
  roundTrip?: boolean
  pickupTime?: string
  paid?: boolean
  paidAt?: string
}

export type RoundTripLike = {
  roundTrip?: boolean | null
  leg?: string | null
  notes?: string | null
  pickupAddress?: string | null
  dropoffAddress?: string | null
  pickupLatitude?: number | null
  pickupLongitude?: number | null
  dropoffLatitude?: number | null
  dropoffLongitude?: number | null
  outboundPickupAddress?: string | null
  outboundDropoffAddress?: string | null
  returnTime?: string | null
}

/** §174 (Miguel 2026-12-11 11:59 EST «El viaje de Mister Chat es
 *  round trip»): round trip = UNA reserva, dos tramos. Se reconoce
 *  por la marca roundTrip o por la nota («round trip» / «ida y
 *  vuelta» / «regreso»), porque las reservas viejas lo guardaban
 *  solo en notas. */
export function isRoundTripReservation(r: RoundTripLike | null | undefined): boolean {
  if (!r) return false
  if (r.roundTrip) return true
  return /round\s*trip|ida y vuelta|wait\s*&\s*return|\bregreso\b/i.test(r.notes || "")
}

export const isReturnLeg = (r: RoundTripLike | null | undefined): boolean =>
  !!r && isRoundTripReservation(r) && r.leg === "return"

/** Parche al terminar/pagar el tramo de IDA de un round trip: la
 *  reserva NO se completa ni se cierra; queda Confirmed, etapa en
 *  cero, tramo = regreso, direcciones invertidas (recogida donde
 *  se dejó al cliente). Los mensajes de la mañana se archivan por
 *  outboundDoneAt; la historia queda en la ficha. */
export function returnLegPatch(r: RoundTripLike, nowIso: string): StagePatch {
  /* §212: ya en el regreso, JAMÁS volver a invertir. Una copia vieja
     en el otro teléfono re-aplicando el parche volteaba las
     direcciones de vuelta a la ida con leg="return" (Shah 22:15:
     pickup 62 Riviera 2:15 PM, caja RETURN sin invertir). */
  if (r.leg === "return") {
    return { leg: "return", roundTrip: true, updatedAt: nowIso }
  }
  return {
    status: "Confirmed",
    stage: "",
    // Dixie §192: el regreso NO nace pagado; pago por tramo.
    paid: false,
    paidAt: "",
    leg: "return",
    roundTrip: true,
    outboundDoneAt: nowIso,
    pickupAddress: r.dropoffAddress || "",
    dropoffAddress: r.pickupAddress || "",
    // §215: las coordenadas también se invierten y la ida original
    // queda guardada — si una copia vieja revierte las direcciones,
    // healReturnLegPatch lo detecta y lo re-invierte una sola vez.
    pickupLatitude: r.dropoffLatitude ?? undefined,
    pickupLongitude: r.dropoffLongitude ?? undefined,
    dropoffLatitude: r.pickupLatitude ?? undefined,
    dropoffLongitude: r.pickupLongitude ?? undefined,
    outboundPickupAddress: r.pickupAddress || "",
    outboundDropoffAddress: r.dropoffAddress || "",
    ...(r.returnTime ? { pickupTime: r.returnTime } : {}),
    updatedAt: nowIso,
  }
}

/** Estado tras cobrar: Completed, salvo ida de round trip, que
 *  pasa al tramo de regreso viva. */
export function paymentCompletionPatch(r: RoundTripLike, nowIso: string): StagePatch {
  if (isRoundTripReservation(r) && r.leg !== "return") return returnLegPatch(r, nowIso)
  return { status: "Completed", updatedAt: nowIso }
}

/** Dixie pop/round-trip: TODA vía que «completa» (cobro, FINISH, botón
 *  Completed de Past-open en TODAY) pasa por aquí. La ida de un
 *  round trip NUNCA cierra la reserva: voltea a regreso vivo con
 *  su hora (returnTime → pickupTime) y direcciones invertidas.
 *  Cancelar sí es cancelar la reserva entera (acto explícito). */
export function completionPatch(r: RoundTripLike, next: "Completed" | "Cancelled", nowIso: string): StagePatch {
  if (next === "Completed") return paymentCompletionPatch(r, nowIso)
  return { status: "Cancelled", updatedAt: nowIso }
}

export type StagePress = {
  patch: StagePatch
  /** true → esta pulsación TERMINA el viaje (escribe Completed). */
  completes: boolean
  /** true → terminó la IDA de un round trip; el regreso queda vivo. */
  returnLeg?: boolean
  /** true → la pulsación entra a "enroute": armar detección de peajes. */
  armsTolls: boolean
}

/** El parche de TERMINAR el viaje: completa la reserva, sin mirar la
 *  etapa. Único punto de verdad de los tres caminos. */
export function finishTripPatch(nowIso: string): StagePatch {
  return { status: "Completed", updatedAt: nowIso }
}

/**
 * Qué hace UNA pulsación del botón de etapa, dada la etapa actual.
 * Pura y total: cualquier valor de etapa produce una acción válida
 * y ninguna pulsación deja la reserva sin poder cerrarse.
 */
export function stageButtonPress(stage: string | undefined, nowIso: string, trip?: RoundTripLike): StagePress {
  const s = stage || ""
  if (s === "") {
    return { patch: { stage: "enroute", tollHits: [], updatedAt: nowIso }, completes: false, armsTolls: true }
  }
  if (s === "enroute") {
    return { patch: { stage: "arrived", updatedAt: nowIso }, completes: false, armsTolls: false }
  }
  // §174: ida de round trip terminada ≠ reserva completada. El
  // regreso queda vivo (Confirmed, tramo return); solo el regreso
  // terminado completa la reserva.
  if (trip && isRoundTripReservation(trip) && trip.leg !== "return") {
    return { patch: returnLegPatch(trip, nowIso), completes: false, returnLeg: true, armsTolls: false }
  }
  if (s === "arrived") {
    // El pasajero ya está con Miguel: terminar sella "onboard" y
    // completa la reserva en el mismo acto.
    return { patch: { ...finishTripPatch(nowIso), stage: "onboard" }, completes: true, armsTolls: false }
  }
  // "onboard" y cualquier etapa desconocida: terminar.
  return { patch: finishTripPatch(nowIso), completes: true, armsTolls: false }
}

/** §215 (Miguel foto 23:05 EST: regreso Shah al revés otra vez):
 *  si el tramo ya es regreso pero las direcciones volvieron a ser
 *  las de la IDA guardada (copia vieja de otro teléfono), se
 *  re-invierten. Sin ida guardada no se adivina nada. */
export function healReturnLegPatch(r: RoundTripLike, nowIso: string): StagePatch | null {
  if (!r || r.leg !== "return") return null
  const op = (r.outboundPickupAddress || "").trim()
  const od = (r.outboundDropoffAddress || "").trim()
  if (!op || !od || op === od) return null
  if ((r.pickupAddress || "").trim() !== op || (r.dropoffAddress || "").trim() !== od) return null
  return {
    leg: "return",
    roundTrip: true,
    pickupAddress: od,
    dropoffAddress: op,
    pickupLatitude: r.dropoffLatitude ?? undefined,
    pickupLongitude: r.dropoffLongitude ?? undefined,
    dropoffLatitude: r.pickupLatitude ?? undefined,
    dropoffLongitude: r.pickupLongitude ?? undefined,
    updatedAt: nowIso,
  }
}

/** §289 (Miguel 2026-12-21 10:56 EST, foto iPhone): el regreso de
 *  Mr. Shah ya cerrado seguía en UPCOMING como RETURN TRIP OPEN con
 *  TODAY'S COMPLETED JOBS = 1 y PAST & COMPLETED vacío. Causa: la
 *  lista metía en UPCOMING todo round trip Completed de hoy y el
 *  chip pintaba RETURN TRIP OPEN sin mirar el status. Regla única:
 *  Completed/Cancelled NUNCA es upcoming; un regreso vivo (Confirmed,
 *  leg return) sí. Lo cerrado de hoy cuenta en el contador Y vive en
 *  PAST & COMPLETED. */
export type BookingBucket = "upcoming" | "past"
export function bookingBucket(
  r: { status?: string | null; serviceDate?: string | null },
  today: string,
): BookingBucket {
  if (isClosedTrip(r.status)) return "past"
  return (r.serviceDate || "") >= today ? "upcoming" : "past"
}
export const isTodayCompleted = (
  r: { status?: string | null; serviceDate?: string | null; paidAt?: string | null },
  today: string,
): boolean =>
  r.status === "Completed" &&
  ((r.serviceDate || "").slice(0, 10) === today || (r.paidAt || "").slice(0, 10) === today)
