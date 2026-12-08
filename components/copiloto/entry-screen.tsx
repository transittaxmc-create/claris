"use client"

import { useEffect, useRef, useState } from "react"
import { ChevronDown, MapPin, Coffee, Loader2, X, AlertTriangle, RotateCw, Edit2, Camera, Mail, Home, ScanLine } from "lucide-react"
import { cn } from "@/lib/utils"
import { PLATFORMS, type Platform, type Trip, type LocationPoint, newTrip, grossOf, tripDateOf } from "./types"
import { PlatformBadge } from "./platform-avatar"
import { SelectorLogo } from "./selector-logo"
import { NumPad } from "./num-pad"
import { isVoucherPlatform } from "./platform-meta"
import type { ShiftApi } from "./shift"
import {
  captureLocation,
  GpsAccuracyError,
  saveTempLocation,
  loadTempLocation,
  clearTempLocations,
  loadHeaderPlace,
  refreshHeaderPlace,
  type HeaderPlace,
} from "./geo"
import { moneyTextFromNumber, moneyTextToNumber, normalizeMoneyText } from "@/lib/money"
import { isConversationMsg } from "@/lib/crm/classify-inbound"
import { detectNewTolls, rateFor, formatTollNote, appendNote } from "./toll-detect"
import { applyDispatchToTrip, findDispatchDuplicate, type DispatchScan } from "./dispatch-scan"
import { applyIncomeScanToOpenTrip, type PlatformIncomeDraft } from "./platform-income"
import { checkFeeAgainstProfile } from "./fee-profiles"
import { loadShiftTolls, SHIFT_TOLLS_EVENT } from "./shift-tolls"
import { perHourOf, shiftGrossOf, shiftWindowOf, shiftWindowTrips } from "./per-hour"
import { setHomeGeo } from "./mileage-log"

function LocationColumn({
  label,
  accent,
  loc,
  value,
  busy,
  disabled,
  lowAccuracy,
  onCapture,
  onManual,
  onClear,
  onConfirmManual,
}: {
  label: string
  accent: "green" | "sky"
  loc?: LocationPoint
  value: string
  busy: boolean
  disabled: boolean
  lowAccuracy?: { accuracy: number; errorMsg: string } | null
  onCapture: () => void
  onManual: (value: string) => void
  onClear: () => void
  onConfirmManual: () => void
}) {
  const border = accent === "green" ? "border-green-900/50" : "border-sky-900/50"
  // Semáforo honesto (Propuesta B de Gemini para TODAY, orden de Miguel
  // 2026-11-29): PICKUP NOW deja el verde lima saturado y toma el verde
  // del sistema como superficie contenida (fondo var(--n1-pos) al 12%, borde
  // y texto var(--n1-pos)); DROPOFF NOW deja el azul cielo y toma la
  // superficie azul del sistema (var(--s2), borde tenue, texto var(--ink)).
  // Mismo tamaño, mismo padding, misma función — solo el color.
  const button =
    accent === "green"
      ? "border border-[var(--n1-pos)] bg-[var(--n1-pos)]/[0.12] text-[var(--n1-pos)] hover:bg-[var(--n1-pos)]/20"
      : "border border-[var(--ink)]/[0.14] bg-[var(--s2)] text-[var(--ink)] hover:bg-[var(--s2)]/80"

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {/* Header con GPS badge */}
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold tracking-wide text-neutral-400">{label}</span>
        <span
          className={cn(
            "rounded-full px-1.5 py-0.5 text-[9px] font-bold",
            loc
              ? "bg-green-500/15 text-green-400 border border-green-500/30"
              : lowAccuracy
              ? "bg-amber-500/15 text-amber-400 border border-amber-500/30"
              : "bg-neutral-800 text-neutral-400"
          )}
        >
          {busy
            ? "SEARCHING..."
            : loc?.accuracy
            ? `GPS · ±${loc.accuracy}m`
            : "GPS"}
        </span>
      </div>

      {/* ESTADO 1: Confirmado (<= 50m) -> Banner Verde (Residencia) / Azul (Negocio) */}
      {loc ? (
        <div
          className={cn(
            "relative min-h-[118px] rounded-xl border p-3 transition-all",
            loc.banner === "blue"
              ? "border-sky-700/60 bg-sky-950/30 text-sky-100"
              : "border-emerald-700/60 bg-emerald-950/30 text-emerald-100"
          )}
        >
          <button
            type="button"
            aria-label={`Delete ${label.toLowerCase()}`}
            onClick={onClear}
            className="absolute right-1.5 top-1.5 rounded-lg bg-black/40 p-1 text-neutral-400 hover:text-white"
          >
            <X className="size-3.5" />
          </button>
          <div className="pr-5 text-[11px] leading-4">
            <div className="flex items-center gap-1.5 font-bold">
              <span>{loc.icon}</span>
              <span className={loc.banner === "blue" ? "text-sky-300" : "text-emerald-300"}>
                {loc.categoryLabel}
              </span>
              <span className="ml-auto rounded bg-black/40 px-1.5 py-0.5 font-barlow-condensed text-[9px] text-neutral-300">
                ±{loc.accuracy}m
              </span>
            </div>
            {loc.businessName && (
              <div className="mt-0.5 truncate font-semibold text-white">{loc.businessName}</div>
            )}
            <div className="mt-0.5 line-clamp-2 text-neutral-300">{loc.address || value}</div>
            <div className="mt-1 font-barlow-condensed text-[10px] text-neutral-400">{loc.time} · {loc.day}</div>
          </div>
        </div>
      ) : lowAccuracy ? (
        /* ESTADO 2: Tarjeta Amarilla (Baja precisión > 50m o Error de sensor) */
        <div className="rounded-xl border border-amber-500/60 bg-amber-950/30 p-2.5 text-amber-200">
          <div className="flex items-start gap-1.5">
            <AlertTriangle className="size-4 shrink-0 text-amber-400 mt-0.5" />
            <div className="flex-1 text-[11px] leading-tight">
              <div className="font-bold text-amber-300">Location not confirmed</div>
              <div className="mt-0.5 text-[10px] text-neutral-300">{lowAccuracy.errorMsg}</div>
            </div>
          </div>
          <div className="mt-2.5 flex gap-1.5">
            <button
              type="button"
              onClick={onCapture}
              disabled={busy}
              className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-amber-500 py-1.5 text-xs font-bold text-black hover:bg-amber-400 active:scale-[0.98] disabled:opacity-50"
            >
              <RotateCw className={cn("size-3", busy && "animate-spin")} />
              Reintentar GPS
            </button>
            <button
              type="button"
              onClick={onConfirmManual}
              className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-amber-500/50 bg-black/40 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-950/60 active:scale-[0.98]"
            >
              <Edit2 className="size-3" />
              Usar Manual
            </button>
          </div>
        </div>
      ) : (
        /* ESTADO 3: Entrada Manual Inicial */
        <>
          <input
            value={value}
            onChange={(e) => onManual(e.target.value)}
            placeholder={`Toca ${label.toLowerCase()}`}
            className={cn("rounded-lg border bg-neutral-950/60 px-2.5 py-2.5 text-[13px] text-white outline-none placeholder:text-neutral-500", border)}
          />
          <button
            type="button"
            onClick={onCapture}
            disabled={disabled}
            className={cn("flex items-center justify-center gap-1.5 rounded-lg py-3 text-sm font-bold active:scale-[0.98] disabled:cursor-wait disabled:opacity-60 transition", button)}
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <MapPin className="size-4" />}
            {busy ? "SEARCHING..." : `${label} NOW`}
          </button>
        </>
      )}
    </div>
  )
}


/**
 * Tarjeta compacta de una entrada de dinero de TODAY (modelo de 5 tarjetas
 * del clon V8, integrado a pedido de Miguel 2026-10-31 para recoger la
 * página). La lógica de edición es la MISMA de MoneyInput: el texto se
 * conserva tal como se escribe (permite estados intermedios "-", "12."),
 * se normaliza al escribir y el número se confirma al salir; el valor
 * sigue llegando al mismo campo del draft de siempre.
 */
function EarningsCard({
  icon,
  label,
  color,
  value,
  onChange,
  inputId,
  onActivate,
}: {
  icon: string
  label: string
  color: string
  value: number
  onChange: (n: number) => void
  inputId?: string
  onActivate?: () => void
}) {
  // null = no se está editando -> se muestra el valor numérico real.
  const [text, setText] = useState<string | null>(null)
  const display = text ?? moneyTextFromNumber(value)
  const negative = display.trim().startsWith("-")

  function edit(next: string) {
    const clean = normalizeMoneyText(next)
    setText(clean)
    onChange(moneyTextToNumber(clean))
  }

  return (
    <div className="rounded-xl border border-[var(--n1-border)] bg-black/50 px-1.5 py-3 text-center">
      <div className="text-lg" aria-hidden>
        {icon}
      </div>
      <p className="text-[9px] font-bold uppercase tracking-wide text-neutral-500">{label}</p>
      <input
        id={inputId}
        type="text"
        inputMode={inputId === "fare-input" ? "none" : "decimal"}
        readOnly={inputId === "fare-input"}
        enterKeyHint="done"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        aria-label={label}
        value={display}
        onFocus={(e) => {
          setText(moneyTextFromNumber(value))
          onActivate?.()
          if (inputId === "fare-input") {
            // Mata el teclado del sistema en iOS
            setTimeout(() => e.target.blur(), 10)
          }
        }}
        onBlur={() => {
          const clean = normalizeMoneyText(display)
          setText(null)
          onChange(moneyTextToNumber(clean))
        }}
        onChange={(e) => edit(e.target.value)}
        placeholder="$0"
        className={cn(
          // text-[18px]! : la regla global anti-zoom fija los inputs a
          // 16px !important; el !important de la utilidad gana por
          // especificidad y el número se ve más grande (18px sigue
          // sobre el mínimo anti-zoom de iOS, la página no salta).
          "mt-1 w-full min-w-0 bg-transparent text-center text-[18px]! font-bold outline-none placeholder:text-neutral-600",
          negative ? "text-rose-300" : color,
        )}
      />
    </div>
  )
}

export function EntryScreen({
  onSave,
  trips = [],
  shift,
  onScan,
  onScanIncome,
  onGoMessages,
  dispatchFill,
  onDispatchConsumed,
  incomeFill,
  onIncomeFillSettled,
  onOpenTripChange,
}: {
  onSave: (t: Trip) => void
  trips?: Trip[]
  shift: ShiftApi
  onScan?: () => void
  /** §127 (Miguel, 2026-12-08): botón chiquito de escáner de INGRESO
   *  junto al SCAN — la función del escáner de Earnings (recibo de
   *  plataforma → Platform Income Inbox + viaje §126), no el SCAN.
   *  §128: con un viaje abierto aquí, el escaneo se funde en ESE viaje
   *  (incomeFill) en vez de crear otra transacción. */
  onScanIncome?: () => void
  onGoMessages?: () => void
  /** Lectura de una foto de despacho (botón flotante) lista para llenar el borrador. */
  dispatchFill?: { scan: DispatchScan; n: number } | null
  onDispatchConsumed?: () => void
  /** §128 (Miguel, 2026-12-08): escaneo de ingreso hecho con un viaje
   *  ABIERTO en TODAY — se funde en ESTE borrador (el que ya tiene las
   *  capturas de pickup/dropoff) en vez de crear otra transacción.
   *  onIncomeFillSettled(true) = fundido aquí; (false) = no se fundió
   *  (sin ruta abierta o el borrador ya llevaba un recibo) y el app
   *  crea el viaje §126 para que el ingreso nunca se pierda. */
  incomeFill?: { entryId: string; amount: number; date: string; draft: PlatformIncomeDraft; n: number } | null
  onIncomeFillSettled?: (merged: boolean) => void
  /** §128: avisa al app si este borrador es un viaje abierto (pickup o dropoff ya capturados). */
  onOpenTripChange?: (open: boolean) => void
}) {
  const [draft, setDraft] = useState<Trip>(() => {
    const initial = newTrip()
    // Cargar puntos GPS guardados temporalmente si existen
    const p = loadTempLocation("pickup")
    const d = loadTempLocation("dropoff")
    if (p) {
      initial.pickup = p.address
      initial.pickupLoc = p
    }
    if (d) {
      initial.dropoff = d.address
      initial.dropoffLoc = d
    }
    return initial
  })

  const [platformOpen, setPlatformOpen] = useState(false)
  const [activeField, setActiveField] = useState<string | null>(null)
  const [fareText, setFareText] = useState("")
  const [onBreak, setOnBreak] = useState(false)
  const [capturing, setCapturing] = useState<null | "pickup" | "dropoff">(null)
  const [geoError, setGeoError] = useState<string | null>(null)
  const [lowAccuracy, setLowAccuracy] = useState<{ which: "pickup" | "dropoff"; accuracy: number; errorMsg: string } | null>(null)
  const [storageSaved, setStorageSaved] = useState(false)
  // TODAY sin REGISTER (Miguel, 2026-11-28): en esta fila vive SOLO el
  // total de hoy. Primero salió el MONTO de REGISTER (inventario punto 1)
  // y después el LETRERO completo (~19:38: "Quita lo que dice register").
  // El total completo de todos los viajes vive en EARNINGS, que es su
  // sitio; la pantalla REGISTER como tal no cambia.
  // TODAY siempre visible, sin puntitos (orden de Miguel, 2026-11-20).
  // Bombillito de mensajes (Miguel, 2026-11-26): cuenta los mensajes del
  // CRM que siguen PENDIENTES en este aparato — la misma copia local
  // (claris_crm_messages_v1) que alimenta el contador de la pestaña
  // Messages del CRM. Se relee al montar, al volver el foco y cada 15 s:
  // la luz de TODAY nunca depende de que él abra el CRM primero.
  // FORMA NUEVA (Miguel, 2026-11-28 ~18:17): sobre con insignia, como el
  // encabezado del CRM de Claude. El estado del punto espeja EXACTO la
  // regla del CRM (crm-screen dotState) leyendo las mismas copias
  // locales: pendientes de conversación (isConversationMsg), tarde =
  // alguno con más de 2 h, ignorados = claris_crm_msglight_v1.
  const [msgLight, setMsgLight] = useState<{ count: number; late: boolean; allIgnored: boolean }>({
    count: 0,
    late: false,
    allIgnored: false,
  })
  useEffect(() => {
    const read = () => {
      try {
        const raw = localStorage.getItem("claris_crm_messages_v1")
        const parsed = raw ? JSON.parse(raw) : []
        const list: Array<{ id?: string; status?: string; direction?: string; lane?: string; fn?: string; channel?: string; createdAt?: string }> = Array.isArray(parsed) ? parsed : []
        const pend = list.filter((m) => m?.status === "pending" && isConversationMsg(m))
        let ignored = new Set<string>()
        try {
          const rawI = localStorage.getItem("claris_crm_msglight_v1")
          const arr = rawI ? JSON.parse(rawI) : []
          if (Array.isArray(arr)) ignored = new Set(arr as string[])
        } catch {}
        setMsgLight({
          count: pend.length,
          late: pend.some((m) => Date.now() - new Date(m.createdAt || "").getTime() > 2 * 3600e3),
          allIgnored: pend.length > 0 && pend.every((m) => ignored.has(m.id || "")),
        })
      } catch {}
    }
    read()
    const id = window.setInterval(read, 15_000)
    window.addEventListener("focus", read)
    return () => {
      window.clearInterval(id)
      window.removeEventListener("focus", read)
    }
  }, [])
  const pendingMessages = msgLight.count
  // NOTES colapsada por defecto: así todo TODAY cabe sin scroll.
  const [notesOpen, setNotesOpen] = useState(false)
  // E-ZPass: peajes ya cobrados en este viaje (no duplicar) + aviso visual
  const tollHit = useRef<Set<string>>(new Set())
  // Indicador de MOMENTO de peaje (Miguel, 2026-11-22): los contadores de
  // peajes viven SOLO en el DASHBOARD; aquí queda una línea fina y fija
  // abajo que avisa en el momento en que la detección anota una pasada
  // (del viaje abierto o del diario del turno) y vuelve a quedar quieta.
  const [tollPing, setTollPing] = useState<{ plaza: string; amount: number | null; n: number } | null>(null)
  const tollPingTimer = useRef<number | null>(null)
  const pingToll = (plaza: string, amount: number | null) => {
    setTollPing({ plaza, amount, n: Date.now() })
    if (tollPingTimer.current) window.clearTimeout(tollPingTimer.current)
    tollPingTimer.current = window.setTimeout(() => setTollPing(null), 5000)
  }
  // Diario de peajes del turno (pasadas entre trabajos): cuando entra una
  // pasada NUEVA al diario, el indicador avisa al momento.
  const seenDiaryIds = useRef<Set<string>>(new Set(loadShiftTolls().map((t) => t.id)))
  useEffect(() => {
    const refresh = () => {
      const fresh = loadShiftTolls().filter((t) => !seenDiaryIds.current.has(t.id))
      fresh.forEach((t) => seenDiaryIds.current.add(t.id))
      if (fresh.length > 0) {
        const last = fresh[fresh.length - 1]
        pingToll(last.plaza, last.amount)
      }
    }
    window.addEventListener(SHIFT_TOLLS_EVENT, refresh)
    return () => window.removeEventListener(SHIFT_TOLLS_EVENT, refresh)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const set = <K extends keyof Trip>(key: K, val: Trip[K]) =>
    setDraft((d) => ({ ...d, [key]: val }))

  // Foto → TODAY (botón flotante): cuando llega una lectura de despacho,
  // el borrador se llena solo. Miguel solo revisa y toca el SAVE de
  // siempre — nada se guarda automáticamente. El aviso es una línea
  // pasajera bajo la fila de plataformas; no cambia la geometría.
  const [scanMsg, setScanMsg] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null)
  const scanMsgTimer = useRef<number | null>(null)
  const showScanMsg = (tipo: "ok" | "error", texto: string) => {
    setScanMsg({ tipo, texto })
    if (scanMsgTimer.current) window.clearTimeout(scanMsgTimer.current)
    scanMsgTimer.current = window.setTimeout(() => setScanMsg(null), 6000)
  }
  // Puerta única con confirmación de plataforma (Miguel, 2026-11-25):
  // la puerta de subida sigue siendo UNA (la cámara), pero la plataforma
  // NUNCA se adivina en silencio. Si la foto no la evidencia, el borrador
  // de cámara queda SIN plataforma confirmada — el área de plataformas
  // enseña los logos grandes y el SAVE queda bloqueado hasta que Miguel
  // toque el logo que es. Con la plataforma equivocada en silencio, el
  // perfil de fees equivocado envenenaría Earnings → Proyecciones →
  // Financial Statement.
  const [cameraPlatformPending, setCameraPlatformPending] = useState(false)
  // Fee que el documento (un resumen de pago) trae para este trabajo,
  // con la base leída: se cruza contra el perfil de la plataforma en
  // cuanto esta se conoce (identificada en la foto o tocada por Miguel).
  const [pendingDocFee, setPendingDocFee] = useState<{ fee: number; fare: number } | null>(null)
  // Fee que NO cuadró con el perfil: no se llena nada y el borrador
  // queda marcado POR CONFIRMAR hasta el toque expreso de Miguel.
  const [feeFlag, setFeeFlag] = useState<{ docFee: number; expectedFee: number; platform: Platform } | null>(null)
  const [feeFlagConfirmed, setFeeFlagConfirmed] = useState(false)

  const lastDispatchN = useRef(0)
  useEffect(() => {
    if (!dispatchFill || dispatchFill.n === lastDispatchN.current) return
    lastDispatchN.current = dispatchFill.n
    const scan = dispatchFill.scan
    // Anti-duplicado (segunda red, con los viajes ya en pantalla).
    const dup = findDispatchDuplicate(trips, scan)
    if (dup) {
      showScanMsg("error", `This job is already entered (${scan.voucherNo ? `Voucher ${scan.voucherNo}` : `Conf# ${scan.confNo}`}). Nothing was filled.`)
    } else {
      setDraft((d) => applyDispatchToTrip(scan, d))
      setNotesOpen(true)
      const identified = Boolean(scan.platformIdentified && scan.company)
      setCameraPlatformPending(!identified)
      setPendingDocFee(
        typeof scan.platformFee === "number" && scan.amount > 0
          ? { fee: scan.platformFee, fare: scan.amount }
          : null,
      )
      setFeeFlag(null)
      setFeeFlagConfirmed(false)
      // §126 (Miguel, 2026-12-08): si la foto no trajo monto, el aviso lo
      // dice EN ROJO y por su nombre — un viaje de despacho guardado en
      // $0.00 no suma en ningún total y antes entraba en silencio.
      const noCharge = !(scan.amount > 0)
      showScanMsg(
        noCharge ? "error" : "ok",
        (identified
          ? "Trip filled from the photo — review it and tap SAVE"
          : "Trip filled from the photo — the platform isn't named in it: tap its logo below, then SAVE") +
          (noCharge
            ? " — NO CHARGE was read from this photo: type the amount before saving, or this trip will be saved as $0.00."
            : ""),
      )
    }
    onDispatchConsumed?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatchFill])

  // §128: el app sabe si este borrador es un viaje ABIERTO (pickup o
  // dropoff ya capturados) — solo entonces el escaneo de ingreso se funde
  // aquí en vez de nacer como otra transacción.
  const lastOpenReported = useRef<boolean | null>(null)
  useEffect(() => {
    const open = Boolean((draft.pickup || "").trim() || (draft.dropoff || "").trim())
    if (lastOpenReported.current !== open) {
      lastOpenReported.current = open
      onOpenTripChange?.(open)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.pickup, draft.dropoff])

  // §128: el escaneo de ingreso se funde en ESTE borrador — el formulario
  // queda poblado con TODO (las capturas de pickup/dropoff que ya tenía +
  // fare/tips/tolls/fee y la plataforma del recibo) y Miguel solo revisa
  // y toca SAVE: al guardar, el registro único lleva toda la información.
  // Si el borrador ya llevaba un recibo fundido, NO se pisa: se avisa y
  // el app crea el viaje §126 del nuevo escaneo (el ingreso nunca se
  // pierde ni se cuenta dos veces).
  const lastIncomeN = useRef(0)
  useEffect(() => {
    if (!incomeFill || incomeFill.n === lastIncomeN.current) return
    lastIncomeN.current = incomeFill.n
    const hasRoute = Boolean((draft.pickup || "").trim() || (draft.dropoff || "").trim())
    const alreadyLinked = Boolean((draft.raw as { platformIncomeId?: unknown } | undefined)?.platformIncomeId)
    if (hasRoute && !alreadyLinked) {
      setDraft((d) => applyIncomeScanToOpenTrip(d, incomeFill))
      const noCharge = !(incomeFill.amount > 0)
      showScanMsg(
        noCharge ? "error" : "ok",
        noCharge
          ? "Receipt added to THIS trip — NO CHARGE was read from it: type the amount before saving, or this trip will be saved as $0.00."
          : "Receipt added to THIS trip — pickup, drop-off and the scan are all in one record. Review it and tap SAVE.",
      )
      onIncomeFillSettled?.(true)
    } else {
      if (alreadyLinked) {
        showScanMsg("error", "This trip already has a receipt added — save it first. The new scan was filed as its own trip.")
      }
      onIncomeFillSettled?.(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomeFill])

  // Cruce del fee del documento contra el perfil de la plataforma
  // (fee-profiles.ts): corre cuando la plataforma del borrador de cámara
  // ya se conoce. Si cuadra (tolerancia 1¢), la casilla FEE se llena con
  // el fee del documento. Si NO cuadra, el fee NO se llena y el borrador
  // queda POR CONFIRMAR. Plataforma sin perfil: el fee no se aplica.
  useEffect(() => {
    if (!pendingDocFee || cameraPlatformPending) return
    const res = checkFeeAgainstProfile(draft.platform, pendingDocFee.fare, pendingDocFee.fee)
    if (res.status === "ok") {
      const fee = pendingDocFee.fee
      setDraft((d) => ({ ...d, platformFee: fee }))
    } else if (res.status === "mismatch") {
      setFeeFlag({ docFee: pendingDocFee.fee, expectedFee: res.expectedFee, platform: draft.platform })
      setFeeFlagConfirmed(false)
    }
    setPendingDocFee(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingDocFee, cameraPlatformPending, draft.platform])

  // Toque de Miguel en los logos cuando la foto no nombra la plataforma:
  // recién aquí el borrador de cámara tiene plataforma.
  function pickCameraPlatform(p: Platform) {
    setDraft((d) => ({ ...d, platform: p, isVoucher: isVoucherPlatform(p) }))
    setCameraPlatformPending(false)
  }

  async function capture(which: "pickup" | "dropoff") {
    setGeoError(null)
    setCapturing(which)
    try {
      const loc = await captureLocation()
      setDraft((d) => ({
        ...d,
        [which]: loc.address,
        [which === "pickup" ? "pickupLoc" : "dropoffLoc"]: loc,
      }))
      saveTempLocation(which, loc)
      if (which === "pickup") tollHit.current.clear() // viaje nuevo: detección E-ZPass armada
      if (lowAccuracy?.which === which) {
        setLowAccuracy(null)
      }
    } catch (e: any) {
      if (e instanceof GpsAccuracyError) {
        setLowAccuracy({ which, accuracy: e.accuracy, errorMsg: e.message })
      } else {
        setLowAccuracy({
          which,
          accuracy: 0,
          errorMsg: e instanceof Error ? e.message : "Couldn't get GPS",
        })
      }
    } finally {
      setCapturing(null)
    }
  }

  function clearLoc(which: "pickup" | "dropoff") {
    setDraft((d) => ({
      ...d,
      [which]: "",
      [which === "pickup" ? "pickupLoc" : "dropoffLoc"]: undefined,
    }))
    if (which === "pickup" && !shift.shiftActive) shift.stopGpsWatch()
    if (lowAccuracy?.which === which) {
      setLowAccuracy(null)
    }
    try {
      localStorage.removeItem(which === "pickup" ? "CURRENT_PICKUP" : "CURRENT_DROP_OFF")
    } catch {}
    if (which === "pickup") tollHit.current.clear()
  }

  function confirmManual(which: "pickup" | "dropoff") {
    if (lowAccuracy?.which === which) {
      setLowAccuracy(null)
    }
  }

  const [now, setNow] = useState<Date | null>(null)

  useEffect(() => {
    const updateNow = () => setNow(new Date())
    updateNow()
    const timer = window.setInterval(updateNow, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  // E-ZPass automático: con el viaje activo (pickup capturado), cada fix del
  // GPS se cruza con las plazas 2026. Peaje nuevo → se suma a toll y se anota
  // "[Oct 29 · HH:MM] Estación - $X.XX" en notas (día y hora, Miguel
  // 2026-10-29). Si pasan varios peajes en el viaje, se suman todos.
  // No duplica la misma plaza en el mismo viaje.
  // El GPS continuo arranca con el viaje aunque no se haya presionado START.
  const gpsFix = shift.gps
  const tripActive = draft.pickupLoc != null
  useEffect(() => {
    if (tripActive) shift.ensureGpsWatch()
  }, [tripActive])
  useEffect(() => {
    if (!gpsFix || !tripActive) return
    const now = new Date()
    const fresh = detectNewTolls(gpsFix.lat, gpsFix.lng, gpsFix.heading ?? null, tollHit.current, now)
    if (fresh.length === 0) return
    fresh.forEach((p) => tollHit.current.add(p.name))
    setDraft((d) => {
      let toll = d.toll || 0
      let notes = d.notes || ""
      const labels: string[] = []
      for (const p of fresh) {
        const { text, amount } = formatTollNote(p, now)
        notes = appendNote(notes, text)
        if (amount != null) toll = Math.round((toll + amount) * 100) / 100
        labels.push(amount != null ? `${p.name} +$${amount.toFixed(2)}` : p.name)
      }
      return { ...d, toll, notes }
    })
    const lastFresh = fresh[fresh.length - 1]
    pingToll(lastFresh.name, rateFor(lastFresh, now))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gpsFix, tripActive])

  // Ubicación actual (CALLE + CIUDAD) para la cabecera. Se muestra al instante
  // si hay una cacheada y se refresca en segundo plano sin bloquear la pantalla.
  const [place, setPlace] = useState<HeaderPlace | null>(null)

  useEffect(() => {
    let alive = true
    try {
      setPlace(loadHeaderPlace())
    } catch {}
    refreshHeaderPlace()
      .then((p) => {
        if (alive && p) setPlace(p)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  // La ubicación del header se refresca sola mientras la página está abierta
  // (cada 20 s, con posición fresca), para que diga dónde está mientras maneja.
  useEffect(() => {
    let alive = true
    let busy = false
    const poll = async () => {
      if (!alive || busy || document.hidden) return
      busy = true
      try {
        const p = await refreshHeaderPlace({ fresh: true })
        if (alive && p) {
          setPlace((prev) => (prev && prev.street === p.street && prev.city === p.city ? prev : p))
        }
      } catch {
        // sin GPS en este ciclo: se reintenta en el siguiente
      } finally {
        busy = false
      }
    }
    const id = window.setInterval(poll, 20_000)
    return () => {
      alive = false
      window.clearInterval(id)
    }
  }, [])

  const greeting = now
    ? now.getHours() < 12
      ? "Good morning"
      : now.getHours() < 18
        ? "Good afternoon"
        : "Good evening"
    : "Good morning"

  function handleSave() {
    if (lowAccuracy) return
    // Puerta única: un borrador de cámara sin plataforma tocada por
    // Miguel, o con un fee POR CONFIRMAR sin su confirmación expresa,
    // NO se guarda — jamás con una plataforma o un fee adivinados.
    if (cameraPlatformPending) return
    if (feeFlag && !feeFlagConfirmed) return

    // 1. Limpiar almacenamiento temporal de GPS (el viaje ya lo lleva dentro)
    clearTempLocations()

    // 2. Callback a la app principal: ella lo guarda en localStorage + IndexedDB
    onSave({ ...draft })

    // 3. Feedback STORAGE OK
    setStorageSaved(true)
    setTimeout(() => setStorageSaved(false), 2000)

    // El borrador nuevo es manual de nuevo: sin estados de cámara.
    setCameraPlatformPending(false)
    setPendingDocFee(null)
    setFeeFlag(null)
    setFeeFlagConfirmed(false)
    setDraft(newTrip())
    tollHit.current.clear()
    // Cursor directo a FARE para el siguiente viaje
    setTimeout(() => {
      const el = document.getElementById("fare-input") as HTMLInputElement | null
      if (el) { el.focus(); el.select() }
    }, 50)
    // Si el turno no está corriendo, el GPS era solo para peajes: apagarlo.
    if (!shift.shiftActive) shift.stopGpsWatch()
  }

  const today = new Date()
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`
  const todayTrips = trips.filter((trip) => tripDateOf(trip) === todayKey)

  // Primer slot fijo = el primero de la lista (Miguel, 2026-11-23):
  // tocar un botón rápido cambia la plataforma del viaje, pero el
  // primer cuadro NUNCA cambia ni se duplica la plataforma elegida.
  const firstPlatform = PLATFORMS[0]
  // Top platforms for quick buttons: 2 most used + 2 most used vouchers
  const quickPlatforms = (() => {
    const counts = new Map<string, number>()
    for (const t of trips) {
      const p = t.platform || "Other"
      counts.set(p, (counts.get(p) || 0) + 1)
    }
    const sorted = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .filter(([p]) => p !== firstPlatform)
    const top = sorted.slice(0, 2).map(([p]) => p)
    const vouchers = sorted.filter(([p]) => isVoucherPlatform(p as any)).slice(0, 2).map(([p]) => p)
    const seen = new Set<string>()
    const out: string[] = []
    for (const p of [...top, ...vouchers]) {
      if (!seen.has(p) && out.length < 4) { seen.add(p); out.push(p) }
    }
    // Fallback if few trips
    if (out.length < 4) {
      for (const p of ["Uber", "Lyft", "Aventus Ride", "Classic Ryde", "Throo", "CO-OP Drive"]) {
        if (p !== firstPlatform && !seen.has(p) && out.length < 4) { seen.add(p); out.push(p) }
      }
    }
    return out
  })()
  const grossIncomeToday = todayTrips.reduce((total, trip) => total + grossOf(trip), 0)
  // $/h del chip = LA MISMA cuenta del DASHBOARD (fuente única:
  // components/copiloto/per-hour.ts): gross de la ventana del turno ÷
  // horas activas desde el START, con su fallback por lapso de viajes
  // cuando no hay turno activo (Miguel, 2026-11-24: el por hora cuenta
  // desde que prende el turno). La fórmula anterior dividía el gross
  // de hoy entre los SEGUNDOS trabajados guardados de 30 días tratados
  // como horas — el chip vivía en $0/h aunque entraran viajes.
  const winTrips = shiftWindowTrips(trips, shiftWindowOf(shift.shiftActive, shift.clockIn, shift.lastShift), todayKey)
  const perHourToday = perHourOf(shiftGrossOf(winTrips), shift.activeHoursDecimal, winTrips, Date.now())
  const hourlyRate = perHourToday > 0 ? perHourToday : null
  const goal = shift.hourlyGoal || 30

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {/* Header FIJO (shrink-0, nunca scrollea): modelo del clon V8
          (integrado 2026-10-31) — marca + pastilla GPS, saludo, tagline,
          localización con la fecha corta a la derecha. Los controles del
          turno viven SOLO en el DASHBOARD (la tira de abajo salió de
          TODAY el 2026-11-22, a pedido de Miguel). El pt-[18px] (+10px
          sobre el pt-2 original) baja el header un poco para que no
          quede debajo del skin transparente de arriba del teléfono
          (Miguel, 2026-11-22). Los logos del selector de plataformas
          también crecieron a pedido suyo ese día (rápidos 16→24,
          desplegable 20→28); la letra del nombre no cambió. Después
          pasaron a cajas rectangulares anchas (SelectorLogo) con el
          logo completo y centrado, sin el recorte del círculo.
          MARGEN SUPERIOR (Puntos 3+34, Miguel 2026-11-28): el pt-[18px]
          era un SEGUNDO dueño del safe-area (la raíz ya aporta el inset)
          y aun así el banner quedaba bajo la sombra de la isla. La
          compensación se mudó a la raíz de copiloto-app.tsx — ÚNICO
          dueño: env(safe-area-inset-top) + 10px de respiro — y este
          header conserva solo su relleno de diseño, pt-[14px], el mismo
          que el header del CRM. Total arriba: inset + 10 + 14 (antes
          inset + 18): el encabezado baja 6px más y se ve completo. */}
      <div className="shrink-0 px-4 pb-2 pt-[14px] sm:px-8 sm:pt-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {/* Logo de la compañía en TODAY (Miguel, 2026-11-28 ~18:16):
                el mismo logo AZUL de Island City del encabezado del CRM,
                a la izquierda, blended con mix-blend screen a 54px —
                integrado, no calcomanía. Reemplaza el escudo lima que
                ocupaba ese sitio; no cambia letras, layout ni funciones
                de la pantalla. El archivo es el mismo asset público que
                usa el CRM (/crm-logo-blue.svg). */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/crm-logo-blue.svg" alt="Island City" className="block h-[54px] w-auto mix-blend-screen" />
            <h1 className="text-xl font-bold text-white">Copiloto <span className="text-[var(--ink)]/60">V7</span></h1>
          </div>
          {/* Grupo de la derecha: SCAN + sobre, juntos al borde, en una
              sola línea de mando alineada (Propuesta B de Gemini para
              TODAY — "semáforo honesto" — afinación del header: fila a
              44px, align-items center, gap 8px). */}
          <div className="flex items-center gap-2">
          {/* Botón CHIQUITO de escáner de ingreso (§127, Miguel,
              2026-12-08 ~13:32 EST, sitio confirmado por él: «en TODAY,
              chiquito junto al SCAN»): solo el icono, compacto, en el
              estilo del header. Hace la función del escáner de EARNINGS
              — recibo de plataforma → Platform Income Inbox + el viaje
              que nace con §126 en el grupo de su plataforma — abriendo
              el MISMO ReceiptScanner ya preseleccionado en ingreso. NO
              es el flujo del SCAN (que sigue intacto a su derecha) ni
              mueve/quita/cambia ningún elemento existente de TODAY. */}
          {onScanIncome ? (
            <button
              type="button"
              onClick={onScanIncome}
              title="Scan a platform receipt — income, goes to Earnings"
              aria-label="Scan platform income"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--ink)]/[0.14] bg-[var(--s1)] text-[var(--ink)]/90 active:scale-[0.98]"
            >
              <ScanLine className="size-4" />
            </button>
          ) : null}
          {/* Botón SCAN (Miguel, 2026-11-29): ocupa EL LUGAR de la
              píldora DASH en este header — arriba, junto al sobre —
              porque el scanner no va escondido en un menú. La píldora
              DASH sale de aquí; el DASHBOARD no se pierde: vive en
              MORE → DASHBOARD (Operations), un toque desde la barra
              principal, y la barra MORE se enciende cuando está activo.
              SCAN abre el escáner REAL que ya usa la app (ReceiptScanner,
              el mismo que abren EXPENSES y MONEY): cámara o archivo,
              lectura del documento, categoría elegible por Miguel y
              guardado como gasto o ingreso; también recoge lo que haya
              en la bandeja de escaneo (scan-inbox). NO es un botón
              decorativo. Forma (Gemini B): pastilla de 44px, fondo
              var(--n1-card-old), borde color-mix(in srgb, var(--ink) 14%, transparent), icono + texto en
              var(--ink) al 90% — SIN amarillo: el único amarillo de la
              pantalla sigue siendo SAVE. */}
          {onScan ? (
            <button
              type="button"
              onClick={onScan}
              title="Scan a receipt, bill or trip screenshot"
              aria-label="Scan"
              className="flex h-11 items-center gap-1.5 rounded-full border border-[var(--ink)]/[0.14] bg-[var(--s1)] px-3 text-[var(--ink)]/90 active:scale-[0.98]"
            >
              <Camera className="size-4" />
              <span className="font-barlow-condensed text-[11px] font-bold tracking-[0.12em]">SCAN</span>
            </button>
          ) : null}
          {/* Acceso a mensajes (Miguel, 2026-11-26; FORMA NUEVA
              2026-11-28 ~18:17): como lo tiene Claude en el CRM — icono
              de SOBRE redondo con el NÚMERO de pendientes en insignia
              (arriba a la derecha) y el punto de estado de Miguel en la
              esquina inferior: lima parpadeante = pendiente, rojo =
              tarde/sin atender (+2 h), quieto = ignorado a propósito,
              verde fijo = sin pendientes. La lógica de colores es la
              misma del CRM (dotState); solo cambia la forma — la
              pastilla "MESSAGE" con texto se retira y el conteo vive
              SOLO en esta insignia en esta pantalla. Tocarlo abre el
              CRM directo en la pestaña Messages. El GPS READY vive en
              la caja LOCATIONS, junto a pickup/drop-off. */}
          <button
            type="button"
            onClick={onGoMessages}
            title={pendingMessages > 0 ? `${pendingMessages} pending message${pendingMessages === 1 ? "" : "s"} — open Messages` : "Open Messages"}
            aria-label={pendingMessages > 0 ? `${pendingMessages} pending messages — open Messages` : "Open Messages"}
            className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--ink)]/[0.14] bg-[var(--s1)] text-neutral-200"
          >
            <Mail className="size-5" />
            {pendingMessages > 0 && (
              <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-black bg-[var(--n1-v-e53935)] px-1 text-[10px] font-extrabold leading-none text-white">
                {pendingMessages}
              </span>
            )}
            <span
              className={cn(
                "absolute bottom-[2px] right-[2px] size-2 rounded-full border-[1.5px] border-[var(--s1)]",
                pendingMessages === 0
                  ? "bg-[var(--n1-pos)]"
                  : msgLight.late
                    ? "animate-pulse bg-[var(--n1-neg)]"
                    : msgLight.allIgnored
                      ? "bg-[var(--n1-pos)]"
                      : "animate-pulse bg-[var(--n1-pos)]",
              )}
            />
          </button>
          </div>
        </div>
        <p className="mt-1 text-lg font-bold leading-tight text-white">{greeting}</p>
        <p className="text-sm text-neutral-500">Drive safe. Earn smart.</p>
        <p
          className="mt-0.5 flex items-center gap-1 text-xs text-neutral-400"
          title={place?.address || undefined}
          suppressHydrationWarning
        >
          <MapPin className="size-3 shrink-0 text-[var(--n1-pos)]" />
          {place ? (
            <span className="truncate">
              {place.neighborhood || place.street || place.city}
              {place.city && place.street ? `, ${place.city}` : ""}
            </span>
          ) : (
            <span>Looking up location…</span>
          )}
          {/* La fecha ya NO vive aquí suelta a la derecha: bajó a la
              fila TODAY, agrupada con el total y el $/h (Miguel,
              2026-11-28 ~20:05 EST: "la fecha y el otro número
              deberían coordinarse… se ve suelto"). */}
        </p>
      </div>

      {/* SOLO TODAY en esta línea (Miguel, 2026-11-28 ~19:38): el
          letrero REGISTER salió por completo de esta pantalla — primero
          perdió el monto (inventario punto 1) y ahora la etiqueta. La
          fila queda solo con TODAY y su total, a todo el ancho. */}
      <div className="flex shrink-0 items-stretch border-b border-[var(--n1-border)]/60 bg-[var(--bg-app)] sm:px-8">
        <div className="flex flex-1 items-center justify-between gap-2 px-4 py-1.5">
          <span className="flex items-center gap-1">
            <span className="font-barlow-condensed text-[10px] font-bold tracking-[0.15em] text-[var(--ink)]">TODAY</span>
            {/* Set Home como ICONO pequeño (Miguel, 2026-11-28 ~18:19):
                fuera el botón de texto; queda solo la casita, discreta,
                junto a TODAY. La función NO cambia (marca casa con el
                GPS del turno; la conexión GPS sigue como está). */}
            <button type="button" onClick={() => {
              if (shift.gps) { setHomeGeo(shift.gps.lat, shift.gps.lng); alert("Home set") }
              else alert("Waiting for GPS")
            }} title="Set home" aria-label="Set home" className="flex items-center justify-center rounded border border-neutral-700 p-1 text-neutral-400">
              <Home className="size-3" />
            </button>
          </span>
          {/* Bloque derecho COORDINADO (Miguel, 2026-11-28 ~20:05
              EST, su foto del encabezado): fecha + total + $/h en
              UNA sola línea de base, agrupados a la derecha — la
              fecha salió de la línea de ubicación, donde flotaba
              sola, y los números dejan de verse "sueltos". Los
              datos y valores son los mismos de siempre. */}
          <span className="flex items-baseline gap-2">
            <span className="shrink-0 text-[10px] font-bold tracking-[0.08em] text-neutral-400" suppressHydrationWarning>
              {today.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
            </span>
            <span className="font-barlow-condensed text-base font-black tabular-nums text-[var(--ink)]">
              {`$${grossIncomeToday.toFixed(2)}`}
            </span>
            {hourlyRate !== null && (
              <span className={`font-barlow-condensed text-[10px] font-bold tabular-nums ${hourlyRate >= goal ? "text-[var(--ink)]" : "text-[var(--ink)]"}`}>
                ${hourlyRate.toFixed(0)}/h
              </span>
            )}
          </span>
        </div>
      </div>

      {/* Body: la parte de ENTRADAS (plataforma, ECONOMY, LOCATIONS) cabe
          completa sin scroll y el header y SAVE quedan fijos fuera de este
          div. El scroll existe SOLO para bajar a las NOTES cuando se abren
          (aclaración de Miguel, 2026-10-26: las notas pueden quedar abajo;
          lo que nunca puede requerir scroll es entrar datos ni salvar). */}
      <div className="flex flex-1 flex-col justify-evenly gap-2 overflow-y-auto px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:grid sm:grid-cols-2 sm:content-start sm:gap-4 sm:px-8 sm:py-5">
        {/* Platform + break — EXACTAMENTE como estaba en V7, con los
            logos originales de cada plataforma (orden de Miguel,
            2026-10-31: "en la V7 prefiero dejarla como está esa parte").
            La tarjeta del clon NO se aplicó aquí. */}
        {cameraPlatformPending ? (
          /* Puerta única (Miguel, 2026-11-25): la foto NO nombró la
             plataforma — el borrador no tiene ninguna hasta que Miguel
             toque el logo que es. Los mismos logos grandes del selector
             de TODAY, en el área de plataformas; el SAVE queda
             bloqueado mientras tanto. */
          <div className="sm:col-span-2" data-testid="platform-picker-pending">
            <p className="text-center text-[11px] font-bold tracking-wide text-amber-300">
              📷 THIS PHOTO DOESN'T NAME THE PLATFORM — TAP THE PLATFORM FOR THIS JOB
            </p>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              {PLATFORMS.map((p) => (
                <button
                  key={p}
                  type="button"
                  data-testid={`platform-tile-${p}`}
                  onClick={() => pickCameraPlatform(p)}
                  className="flex h-12 items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-900 px-2 text-left transition-colors active:border-yellow-400 active:bg-yellow-400/15"
                >
                  <SelectorLogo platform={p} width={56} height={30} />
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold text-neutral-100">{p}</span>
                  <PlatformBadge platform={p} />
                </button>
              ))}
            </div>
          </div>
        ) : (
        <div className="flex items-center gap-1.5 sm:col-span-2">
          <div className="relative min-w-0 flex-[1.1]">
            {/* Primer cuadro fijo en el primero de la lista (Miguel,
                2026-11-23): abre la lista completa; la plataforma del
                viaje se marca con el marco amarillo en su botón rápido. */}
            <button
              type="button"
              onClick={() => setPlatformOpen((o) => !o)}
              aria-haspopup="listbox"
              aria-expanded={platformOpen}
              className="flex h-12 w-full items-center justify-between gap-1 rounded-lg border border-[var(--n1-border)] bg-neutral-900 px-2"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <SelectorLogo platform={firstPlatform} width={56} height={30} />
                <span className="truncate text-xs font-semibold text-white">{firstPlatform}</span>
              </span>
              <ChevronDown className="size-3.5 shrink-0 text-neutral-500" />
            </button>
            {platformOpen && (
              <div
                role="listbox"
                className="fixed inset-x-4 top-32 z-50 max-h-[70vh] overflow-y-auto rounded-2xl border border-neutral-700 bg-neutral-900 shadow-2xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {PLATFORMS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    role="option"
                    aria-selected={p === draft.platform}
                    onClick={() => {
                      setDraft((d) => ({ ...d, platform: p, isVoucher: isVoucherPlatform(p) }))
                      setPlatformOpen(false)
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm hover:bg-neutral-800",
                      p === draft.platform ? "text-[var(--ink)]" : "text-neutral-200"
                    )}
                  >
                    <SelectorLogo platform={p} width={56} height={30} />
                    <span className="min-w-0 flex-1 truncate">{p}</span>
                    <PlatformBadge platform={p} />
                  </button>
                ))}
              </div>
            )}
          </div>
          {quickPlatforms.map((p) => (
            <button
              key={p}
              type="button"
              aria-label={p}
              onClick={() => setDraft((d) => ({ ...d, platform: p as any, isVoucher: isVoucherPlatform(p as any) }))}
              className={cn(
                "flex h-12 min-w-0 flex-1 items-center justify-center rounded-lg border px-0.5 transition-colors",
                draft.platform === p
                  ? "border-[var(--ink)] bg-[var(--n1-surf-hi)] text-[var(--ink)]"
                  : "border-neutral-700 bg-neutral-900 text-neutral-300"
              )}
            >
              {/* Solo el logo, centrado (Miguel, 2026-11-22): el nombre
                  escrito debajo duplicaba el que ya trae el arte del
                  logo (Lyft dice "lyft", Uber dice "Uber"). Sin la
                  letra, la caja del logo crece de alto (26 → 32). */}
              <SelectorLogo platform={p as Platform} width={52} height={32} />
            </button>
          ))}
        </div>
        )}

        {/* Aviso pasajero del llenado por foto (solo mientras dura el
            mensaje; no es una fila permanente). */}
        {scanMsg && (
          <p
            role="status"
            className={cn(
              "shrink-0 rounded-lg px-2.5 py-1.5 text-center text-[11px] font-semibold sm:col-span-2",
              scanMsg.tipo === "ok" ? "bg-emerald-950/60 text-emerald-300" : "bg-rose-950/60 text-rose-300",
            )}
          >
            {scanMsg.texto}
          </p>
        )}

        {/* Fee que NO cuadró con el perfil de la plataforma (puerta
            única, fase 1): el fee del documento NO se llenó; el borrador
            queda marcado y el SAVE exige el toque expreso de CONFIRM de
            Miguel aquí mismo (él puede corregir la casilla FEE a mano
            antes de confirmar). */}
        {feeFlag && !feeFlagConfirmed && (
          <div
            data-testid="fee-flag"
            className="shrink-0 rounded-lg border border-rose-500/50 bg-rose-950/60 px-3 py-2 sm:col-span-2"
            role="alert"
          >
            <p className="text-[11px] font-extrabold tracking-wide text-rose-300">⚠️ POR CONFIRMAR — PLATFORM FEE</p>
            <p className="mt-0.5 text-[11px] font-semibold leading-snug text-rose-200">
              The photo shows a fee of ${feeFlag.docFee.toFixed(2)}, but {feeFlag.platform}&rsquo;s profile is 5% of the
              fare = ${feeFlag.expectedFee.toFixed(2)}. The fee was NOT filled. Check it, fix the FEE box by hand if
              needed, and tap CONFIRM to save.
            </p>
            <button
              type="button"
              data-testid="fee-flag-confirm"
              onClick={() => setFeeFlagConfirmed(true)}
              className="mt-1.5 w-full rounded-lg bg-rose-500 py-1.5 text-[11px] font-extrabold tracking-wide text-white active:scale-[0.99]"
            >
              CONFIRM — SAVE WITH THIS FEE
            </button>
          </div>
        )}
        {feeFlag && feeFlagConfirmed && (
          <p
            data-testid="fee-flag-confirmed"
            className="shrink-0 rounded-lg bg-emerald-950/60 px-2.5 py-1.5 text-center text-[11px] font-semibold text-emerald-300 sm:col-span-2"
          >
            ✓ Fee confirmed by you — you can SAVE now.
          </p>
        )}

        {/* ============================================== */}
        {/* BOX 1: TODAY'S EARNINGS — 5 tarjetas compactas en una sola fila
            (modelo traído del clon V8 a pedido de Miguel, 2026-10-31, para
            recoger y organizar la página). Cada tarjeta escribe al MISMO
            campo del draft que la caja anterior (earnings, tips, toll,
            platformFee, extraCash); LOCATIONS, la captura GPS y el resto
            de TODAY quedan como estaban. */}
        {/* ============================================== */}
        <section className="rounded-2xl border border-[var(--n1-surf-hi)] bg-[var(--s1)] p-3 sm:col-span-2">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-wide text-neutral-400">TODAY'S EARNINGS</span>
            <span className="text-[9px] text-neutral-500">All values in USD</span>
          </div>
          <div className="grid grid-cols-5 gap-2">
            <EarningsCard icon="💼" label="FARE" color="text-green-400" value={draft.earnings} onChange={(n) => set("earnings", n)} inputId="fare-input" onActivate={() => setActiveField("fare")} />
            <EarningsCard icon="⭐" label="TIPS" color="text-green-400" value={draft.tips} onChange={(n) => set("tips", n)} />
            <EarningsCard icon="🛣️" label="TOLLS" color="text-amber-400" value={draft.toll} onChange={(n) => set("toll", n)} />
            <EarningsCard icon="%" label="FEE" color="text-red-500" value={draft.platformFee} onChange={(n) => set("platformFee", n)} />
            <EarningsCard icon="$" label="EXTRA" color="text-green-400" value={draft.extraCash} onChange={(n) => set("extraCash", n)} />
          </div>
          {activeField && (
            <div className="mt-2">
              <NumPad
                onKey={(k) => {
                  // Punto rodando (Miguel, 2026-11-24): los dígitos que
                  // se teclean SON los centavos — 4-0-2-5 -> $40.25.
                  // La tecla "." queda en el teclado pero no hace nada.
                  setFareText((cur) => {
                    let digits = cur.replace(/[^0-9]/g, "")
                    if (k === "back") digits = digits.slice(0, -1)
                    else if (/^[0-9]$/.test(k)) digits = (digits + k).slice(-12)
                    else return cur
                    const num = digits.length ? Number(digits) / 100 : 0
                    set("earnings", num)
                    return digits
                  })
                }}
                onDone={() => { setActiveField(null); setFareText("") }}
              />
            </div>
          )}
        </section>

        {/* ============================================== */}
        {/* BOX 3: UBICACIONES — PICKUP + DROPOFF              */}
        {/* ============================================== */}
        <section className="rounded-2xl border border-[var(--n1-surf-hi)] bg-[var(--s1)] p-3 sm:col-span-2">
          {/* Box header */}
          <div className="mb-2 flex items-center gap-2">
            <MapPin className="size-4 text-green-400" />
            <span className="text-[11px] font-bold tracking-wide text-neutral-400">LOCATIONS</span>
            <div className="h-px flex-1 bg-neutral-800" />
            {/* GPS READY vive ahora aquí (Miguel, 2026-11-26): junto a
                pickup/drop-off — verde y encendido con el GPS activo,
                gris cuando está apagado. El estado es el mismo de siempre
                (place, de geo.ts); no hay una segunda lógica de GPS. */}
            <span
              className={cn(
                "flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold",
                place
                  ? "border-[var(--n1-pos)]/50 bg-[var(--n1-pos)]/10 text-[var(--n1-pos)]"
                  : "border-neutral-700 bg-neutral-800 text-neutral-500",
              )}
            >
              <span className={cn("size-1.5 rounded-full", place ? "bg-[var(--n1-pos)]" : "bg-neutral-500")} />
              {place ? "GPS READY" : "GPS OFF"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <LocationColumn
              label="PICKUP"
              accent="green"
              loc={draft.pickupLoc}
              value={draft.pickup}
              busy={capturing === "pickup"}
              disabled={capturing !== null}
              lowAccuracy={lowAccuracy?.which === "pickup" ? lowAccuracy : null}
              onCapture={() => capture("pickup")}
              onManual={(val) => set("pickup", val)}
              onClear={() => clearLoc("pickup")}
              onConfirmManual={() => confirmManual("pickup")}
            />
            <LocationColumn
              label="DROPOFF"
              accent="sky"
              loc={draft.dropoffLoc}
              value={draft.dropoff}
              busy={capturing === "dropoff"}
              disabled={capturing !== null}
              lowAccuracy={lowAccuracy?.which === "dropoff" ? lowAccuracy : null}
              onCapture={() => capture("dropoff")}
              onManual={(val) => set("dropoff", val)}
              onClear={() => clearLoc("dropoff")}
              onConfirmManual={() => confirmManual("dropoff")}
            />
          </div>
          {geoError && (
            <p className="mt-2 text-center text-[11px] font-semibold text-rose-400">{geoError}</p>
          )}
        </section>

        {/* BOX 4: NOTAS — colapsada por defecto para que TODO quepa sin
            scroll; se abre tocando el encabezado. */}
        <section className="rounded-2xl border border-[var(--n1-surf-hi)] bg-[var(--s1)] p-2.5 sm:col-span-2">
          <button
            type="button"
            onClick={() => setNotesOpen((v) => !v)}
            className="flex w-full items-center gap-2"
            aria-expanded={notesOpen}
          >
            <Edit2 className="size-4 text-neutral-400" />
            <span className="text-[11px] font-bold tracking-wide text-neutral-400">NOTES</span>
            {draft.notes ? <span className="size-1.5 rounded-full bg-sky-400" /> : null}
            <div className="ml-1 h-px flex-1 bg-neutral-800" />
            <ChevronDown className={cn("size-4 shrink-0 text-neutral-500 transition-transform", notesOpen && "rotate-180")} />
          </button>
          {notesOpen && (
            <textarea
              value={draft.notes || ""}
              onChange={(e) => set("notes", e.target.value)}
              rows={2}
              placeholder="Toll breakdown appears here automatically…"
              className="mt-2 w-full resize-none rounded-xl border border-[var(--n1-border)] bg-black px-3 py-2 text-sm text-neutral-200 placeholder:text-neutral-600 focus:border-neutral-600 focus:outline-none"
            />
          )}
        </section>

      </div>

      {/* Indicador de momento de peaje (Miguel, 2026-11-22): la tira del
          turno y el contador acumulativo de peajes SALIERON de TODAY — el
          turno se controla SOLO desde el DASHBOARD y los contadores de
          peajes viven SOLO allá. Aquí queda una sola línea fina y FIJA
          (altura constante: la página nunca salta) que está quieta y, en
          el momento en que la detección anota una pasada, la enseña unos
          segundos y vuelve a quedar quieta. */}
      <div className="shrink-0 border-t border-[var(--n1-border)] bg-[var(--bg-app)] px-4 py-1.5 sm:px-8" aria-live="polite">
        <div className="flex h-[18px] items-center">
          {tollPing ? (
            <span key={tollPing.n} className="truncate text-[11px] font-semibold text-emerald-300">
              ✓ Toll detected · {tollPing.plaza}
              {tollPing.amount != null ? ` $${tollPing.amount.toFixed(2)}` : ""} · added to your trip total
            </span>
          ) : (
            <span className="truncate text-[10px] font-semibold tracking-[0.12em] text-neutral-500">
              🛣️ E-ZPass · Tolls are added to your trip total
            </span>
          )}
        </div>
      </div>

      {/* Sticky record button con calidad y feedback */}
      {/* Barra SAVE pegada abajo (Miguel, 2026-11-09): sin la franja negra
          vacía que quedaba bajo el botón — el padding inferior grande y el
          strip por hora salieron de aquí; la barra baja y la página llena
          la pantalla hasta la navegación. El safe-area lo maneja el
          BottomNav, que es el último elemento. */}
      <div className="shrink-0 border-t border-[var(--n1-border)] bg-[var(--bg-app)] px-4 pb-2 pt-2 sm:px-8 sm:py-5">
        <button
          type="button"
          data-testid="save-button"
          onClick={handleSave}
          disabled={!!lowAccuracy || cameraPlatformPending || (feeFlag !== null && !feeFlagConfirmed)}
          className={cn(
            "w-full rounded-2xl py-3 text-base font-extrabold tracking-wide transition-all",
            storageSaved
              ? "bg-emerald-500 text-black shadow-lg shadow-emerald-500/20"
              : lowAccuracy || cameraPlatformPending || (feeFlag && !feeFlagConfirmed)
              ? "cursor-not-allowed bg-neutral-800 text-neutral-500 border border-neutral-700"
              : "bg-[var(--yellow)] text-black active:scale-[0.99]"
          )}
        >
          {storageSaved
            ? "STORAGE OK ✓"
            : lowAccuracy
            ? "⚠️ FIX GPS FIRST"
            : cameraPlatformPending
            ? "👆 TAP THE PLATFORM FIRST"
            : feeFlag && !feeFlagConfirmed
            ? "⚠️ CONFIRM THE FEE FIRST"
            : "+ SAVE TO DISK"}
        </button>
      </div>
    </div>
  )
}
