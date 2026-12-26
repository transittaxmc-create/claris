"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Camera, Check, Loader2, Upload, X } from "lucide-react"
import { EXPENSE_CATEGORIES, resolveScheduleEnds, scheduledEntryFromExpense, type Expense, type ExpenseCategory, type ExpenseDocType, type ScheduleFrequency, type ScheduledEntry } from "./types"
import { FINANCE_SCHEDULES_KEY, FINANCE_SYNCED_EVENT } from "./finance-sync"
import { localDateKey } from "@/lib/dates"
import { sugerirTipoDoc } from "./cash-flow-store"
import { bankSnapshotUrl, resolveBankSnapshotResponse } from "./bank-snapshot-cache"
import { accountBalance, accountDisplayName, buildRegisters } from "./registers-store"
import { archiveReceipt, findReceiptDuplicate, hashImage, loadReceipts } from "./receipts"
import { loadExpenses } from "./storage"
import { findBillByInvoiceNo } from "./bill-payments"
import { T } from "@/lib/theme-tokens"
import { applyLearnedIncomeFormat, applyRouteTollAddition, ensureIncomeLineItems, evidenceArchiveTooLarge, INCOME_CATEGORIES, INCOME_PLATFORM_VALUES, incomeDraftFromCollapsedGroup, incomeDraftFromListRow, isPlatformIncomeDuplicate, cleanRouteStops, routeWaypoints, learnIncomeFingerprint, loadLearnedIncomeFingerprints, markVoucherWithoutReference, mergeTollNote, normalizeIncomeCurrency, platformIncomeDuplicateKey, reconcilePlatformIncome, registerPlatformForIncome, scanTollMath, saveLearnedIncomeFingerprints, suggestIncomeCategory, type IncomeCollapsedGroup, type IncomeDocumentType, type IncomeListTripRow, type IncomePlatform, type PlatformIncomeDraft } from "./platform-income"
import { detectRouteTollsFromGeometry, placeDetectedRouteTolls, type DetectedRouteToll } from "./toll-detect"
import { SelectorLogo } from "./selector-logo"
import { applyIncomeUploadFailure, applyIncomeUploadSuccess, deleteLocalIncomeCapture, incomeCaptureDueAt, newIncomeCapture, storeLocalIncomeCapture, type LocalIncomeCapture } from "./income-evidence-store"
import { scanFailureMessage } from "./scan-retry"
import { moneyTextFromAmount, parseMoneyText, sanitizeMoneyText, suspiciousMoneyLines, sumMoneyLines } from "./money-text"

// Tokens del sistema oscuro (auditoría Grok paq. 16, S1: el scanner era
// un tema CLARO entero dentro de un sistema oscuro). Único amarillo de
// acción en la pantalla: el botón Save (var(--yellow)).
const NAVY = "var(--bg-app)"
const BG = "var(--bg-app)"
const CARD = "var(--s1)"
const SURFACE = "var(--s2)"
const LINE = "color-mix(in srgb, var(--ink) 14%, transparent)"
const INK = T.ink
const SUB = "color-mix(in srgb, var(--ink) 55%, transparent)"
const FAINT = "color-mix(in srgb, var(--ink) 40%, transparent)"
const ACCENT = T.yellow
const OK = T.pos
const ERR = T.neg

type Direccion = "gasto" | "ingreso"

// §260 (Miguel, 2026-12-14): el lector del escáner es PROPIO, no hereda el
// agente seleccionado en la Sala. Solo agentes con ruta de imagen real
// (probada en vivo con screenshot de ingresos: Gemini y Meta Ember leen
// plataforma/monto/fecha; ChatGPT y Claude ya tenían ruta). El defecto
// declarado es Gemini; la preferencia guardada del escáner manda si es
// capaz, y cualquier valor incapaz (Amani, DeepSeek…) cae a Gemini en
// pantalla, con su nombre visible — nunca bloqueo ni sustitución oculta.
const SCANNER_READERS = [
  { id: "gemini", label: "Gemini · image ready" },
  { id: "meta", label: "Meta · image ready" },
  { id: "openai", label: "ChatGPT · image ready" },
  { id: "anthropic", label: "Claude · image and PDF ready" },
] as const
type ScannerReaderId = (typeof SCANNER_READERS)[number]["id"]
function initialScannerReader(): ScannerReaderId {
  try {
    const saved = localStorage.getItem("copiloto_scanner_reader_provider")
    return SCANNER_READERS.some((r) => r.id === saved) ? (saved as ScannerReaderId) : "gemini"
  } catch { return "gemini" }
}
type Totales = { ingresos: number; gastos: number; presupuesto: number }

const money = (n: number) =>
  (n < 0 ? "-" : "") +
  "$" +
  Math.abs(Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// §285 (Miguel, 2026-12-16 22:22 EST): precisión primero, velocidad
// quitando redundancia — la foto se lee y se decodifica UNA sola vez y
// de esa misma imagen salen la copia de archivo y la del lector
// (1600px, JPEG 0.82, sin bajar calidad). Antes cada tamaño releía el
// archivo y re-decodificaba la foto entera en serie.
function leerDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ""))
    reader.onerror = () => reject(new Error("Could not open file"))
    reader.readAsDataURL(file)
  })
}
function decodificar(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error("Could not read photo"))
    img.src = dataUrl
  })
}
function reducirDesde(img: HTMLImageElement, maxDim = 1600): { image: string; mimeType: string } {
  let { width, height } = img
  if (width > maxDim || height > maxDim) {
    if (width > height) {
      height = Math.round((height * maxDim) / width)
      width = maxDim
    } else {
      width = Math.round((width * maxDim) / height)
      height = maxDim
    }
  }
  const c = document.createElement("canvas")
  c.width = width
  c.height = height
  const ctx = c.getContext("2d")
  if (!ctx) throw new Error("Could not prepare image")
  ctx.drawImage(img, 0, 0, width, height)
  return { image: c.toDataURL("image/jpeg", 0.82), mimeType: "image/jpeg" }
}
async function reducir(file: File, maxDim = 1600): Promise<{ image: string; mimeType: string }> {
  return reducirDesde(await decodificar(await leerDataUrl(file)), maxDim)
}

function aplicarTecla(actual: string, tecla: string): string {
  if (tecla === "borrar") return actual.slice(0, -1)
  if (tecla === "limpiar") return ""
  if (tecla === ".") {
    if (actual.includes(".")) return actual
    return actual === "" ? "0." : actual + "."
  }
  if (actual.includes(".") && actual.split(".")[1].length >= 2) return actual
  if (actual === "0") return tecla
  if (actual.replace(".", "").length >= 9) return actual
  return actual + tecla
}

export function ReceiptScanner({
  initialDocTipo,
  initialFile,
  initialDireccion,
  onClose,
  onSaveExpense,
  onSaveIncome,
  totales,
}: {
  /** Preselección de tipo de documento al abrir desde un register (factura/recibo). */
  initialDocTipo?: ExpenseDocType | ""
  /** §127 (Miguel, 2026-12-08): abrir DIRECTO en un sentido — el botón
   *  chiquito de TODAY abre en "ingreso" (la función del escáner de
   *  Earnings), sin el paso de elegir Expense/Income. Es el MISMO estado
   *  que produce tocar INCOME en el selector: direccion, categoría
   *  "Other Income" y modo confirmado. Sin esta prop, el escáner abre
   *  como siempre (gasto, sin confirmar). */
  initialDireccion?: Direccion
  /** Foto que llega del buzón (atajo de iOS): se escanea una sola vez al abrir. */
  initialFile?: File | null
  onClose: () => void
  onSaveExpense: (e: Expense) => void
  onSaveIncome: (e: { id?: string; description: string; category: string; amount: number; date: string; notes?: string; platformIncome?: PlatformIncomeDraft }) => boolean | { ok: boolean; warning?: string; error?: string }
  totales: Totales
}) {
  const [direccion, setDireccion] = useState<Direccion>(initialDireccion ?? "gasto")
  const [readerProvider, setReaderProvider] = useState<ScannerReaderId>(initialScannerReader)
  const [modeConfirmed, setModeConfirmed] = useState(Boolean(initialDocTipo || initialFile || initialDireccion))
  const [foto, setFoto] = useState<string | null>(null)
  const [leyendo, setLeyendo] = useState(false)
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error" | "info"; texto: string } | null>(null)
  const [confianza, setConfianza] = useState<number | null>(null)
  const [importe, setImporte] = useState("")
  const [comercio, setComercio] = useState("")
  const [categoria, setCategoria] = useState<string>(initialDireccion === "ingreso" ? "Other Income" : EXPENSE_CATEGORIES[0])
  const [notas, setNotas] = useState("")
  // Número de invoice de la compañía (identidad de la factura, Miguel
  // 2026-11-03) y, en confirmaciones de pago, los invoices que cubre.
  const [invoiceNo, setInvoiceNo] = useState("")
  const [invoiceRefs, setInvoiceRefs] = useState<string[]>([])
  const [fecha, setFecha] = useState(localDateKey(new Date()))
  const [verCategorias, setVerCategorias] = useState(false)
  // Empty until user chooses — Easy Pass / Tower look like receipts but are Bills
  const [docTipo, setDocTipo] = useState<ExpenseDocType | "">(initialDocTipo ?? "")
  // Repetición + fin (Miguel, 2026-10-29): igual que en Gastos y
  // Proyecciones — si se repite, se indica hasta cuándo o cuántas veces;
  // sin indicación, dura 3 meses.
  const [freq, setFreq] = useState<ScheduleFrequency>("once")
  const [endsMode, setEndsMode] = useState<"3months" | "date" | "count" | "none">("3months")
  const [endsDate, setEndsDate] = useState("")
  const [endsCount, setEndsCount] = useState("")
  // Categorías personalizadas (igual que en EXPENSES): si la IA no tiene la
  // correcta, Miguel escribe una y queda guardada.
  const [customCategories, setCustomCategories] = useState<string[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem("claris_custom_categories") || "[]")
      return Array.isArray(raw) ? raw.filter((c) => typeof c === "string" && c.trim()) : []
    } catch {
      return []
    }
  })
  const [incomeCustomCategories, setIncomeCustomCategories] = useState<string[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem("claris_custom_income_categories") || "[]")
      return Array.isArray(raw) ? raw.filter((value) => typeof value === "string" && value.trim()) : []
    } catch { return [] }
  })
  const [newCategory, setNewCategory] = useState("")
  const [platformIncome, setPlatformIncome] = useState<PlatformIncomeDraft | null>(null)
  const [incomePlatform, setIncomePlatform] = useState<IncomePlatform>("unknown")
  const [incomeCurrency, setIncomeCurrency] = useState("USD")
  const [incomeDocType, setIncomeDocType] = useState<IncomeDocumentType>("unknown")
  const [incomeLines, setIncomeLines] = useState<PlatformIncomeDraft["lineItems"]>([])
  // §271: el texto de cada Amount mientras Miguel teclea. El monto se
  // deriva del texto; el texto JAMÁS se repinta desde el número a mitad
  // de tecleo (eso borraba el punto: 7.46 → 746).
  const [incomeLineTexts, setIncomeLineTexts] = useState<Record<string, string>>({})
  const syncIncomeLineTexts = (lines: PlatformIncomeDraft["lineItems"]) =>
    setIncomeLineTexts(Object.fromEntries(lines.map((line) => [line.id, moneyTextFromAmount(line.amount)])))
  // §272 (Miguel, 2026-12-15): el toll que el documento no trae pero la
  // ruta cruza se COLOCA solo, marcado detectado; ya no se pregunta.
  // §272: tolls detectados por la ruta, ya COLOCADOS como línea Toll y
  // marcados; Miguel corrige o borra antes de guardar. `routeTollCheck`
  // declara el resultado cuando no hubo detección confiable.
  const [routeTollDetected, setRouteTollDetected] = useState<DetectedRouteToll[]>([])
  const [routeTollCheck, setRouteTollCheck] = useState("")
  // §131: las filas de una lista de jobs («Ready to Pay») — cada fila es
  // un viaje propio que se guarda por separado, con su job # y su neto.
  const [incomeListTrips, setIncomeListTrips] = useState<IncomeListTripRow[]>([])
  // §131: los grupos de día COLAPSADOS de esa lista — su total se vio y
  // no se pierde: aterrizan como registro en revisión, sin viaje.
  const [incomeCollapsedGroups, setIncomeCollapsedGroups] = useState<IncomeCollapsedGroup[]>([])
  const [incomeGross, setIncomeGross] = useState("")
  const [incomeNet, setIncomeNet] = useState("")
  const [incomeDeductions, setIncomeDeductions] = useState("")
  const [incomeDisplayed, setIncomeDisplayed] = useState("")
  const [incomeTripId, setIncomeTripId] = useState("")
  const [incomeTime, setIncomeTime] = useState("")
  const [incomeRequestTime, setIncomeRequestTime] = useState("")
  const [incomeTimeToPickup, setIncomeTimeToPickup] = useState("")
  const [incomePickupTime, setIncomePickupTime] = useState("")
  const [incomeDropoffTime, setIncomeDropoffTime] = useState("")
  const [incomeVoucherNo, setIncomeVoucherNo] = useState("")
  const [incomeConfirmationNo, setIncomeConfirmationNo] = useState("")
  const [incomeReferenceId, setIncomeReferenceId] = useState("")
  const [incomeInvoiceNo, setIncomeInvoiceNo] = useState("")
  const [incomeAmountDerived, setIncomeAmountDerived] = useState(false)
  const [incomeStartTime, setIncomeStartTime] = useState("")
  const [incomeEndTime, setIncomeEndTime] = useState("")
  const [incomePickup, setIncomePickup] = useState("")
  const [incomeStops, setIncomeStops] = useState<string[]>([])
  const [incomeDropoff, setIncomeDropoff] = useState("")
  const [incomeDuration, setIncomeDuration] = useState("")
  const [incomeDistance, setIncomeDistance] = useState("")
  const [incomeDistanceUnit, setIncomeDistanceUnit] = useState<"mi" | "km" | "unknown">("unknown")
  const [incomeEvidenceRequired, setIncomeEvidenceRequired] = useState(false)
  const [incomeEvidenceReady, setIncomeEvidenceReady] = useState(false)
  const cameraRef = useRef<HTMLInputElement>(null)
  const uploadRef = useRef<HTMLInputElement>(null)
  // Huella de la foto (para el anti-duplicado de recibos adjuntos).
  const fotoHashRef = useRef<string>("")
  // Datos crudos del archivo (para archivar PDFs de statements).
  const rawFileRef = useRef<{ dataUrl: string; mimeType: string } | null>(null)
  // §130: la captura del escaneo de ingreso — el ORIGINAL y la copia de
  // archivo (§129) — y el id bajo el que el original queda guardado en
  // ESTE teléfono (income-evidence-store) en el acto del escaneo. Ese
  // mismo id es el del ítem del inbox al guardar: captura y registro
  // nacen amarrados.
  const incomeCaptureRef = useRef<{ originalDataUrl: string; originalMimeType: string; originalByteSize: number; archiveDataUrl: string; archiveMimeType: string } | null>(null)
  const incomeScanIdRef = useRef<string>("")
  // §132 (Miguel, 2026-12-08, llamada): VARIAS FOTOS A LA VEZ. Hasta
  // hoy la subida tomaba UNA foto (files[0]) y empezar otro escaneo
  // BORRABA la revisión anterior sin guardar — una foto se perdía en
  // silencio. Ahora las fotos entran a una COLA: cada una se lee por
  // separado, con su propia revisión, su propio registro y su propia
  // captura en el teléfono (§130); una foto nueva JAMÁS pisa la
  // revisión que Miguel está mirando — espera su turno.
  const scanQueueRef = useRef<File[]>([])
  const scanningRef = useRef(false)
  const reviewPendingRef = useRef(false)
  const scanBatchRef = useRef<{ current: number; total: number } | null>(null)
  const [scanBatch, setScanBatch] = useState<{ current: number; total: number; waiting: number } | null>(null)
  const startNextScanRef = useRef<() => void>(() => {})

  // Accounts/registers para "Which account did it come from?" (mismos que MONEY).
  const [snapshotAccounts, setSnapshotAccounts] = useState<any[]>([])
  const [cuentaId, setCuentaId] = useState("")
  useEffect(() => {
    let alive = true
    fetch(bankSnapshotUrl(), { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => resolveBankSnapshotResponse(j))
      .then((j) => {
        if (alive && j && Array.isArray(j.accounts)) setSnapshotAccounts(j.accounts)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])
  const registers = useMemo(() => {
    try {
      return buildRegisters(snapshotAccounts)
    } catch {
      return []
    }
  }, [snapshotAccounts])
  const balances = useMemo(() => {
    const out: Record<string, number | null> = {}
    for (const r of registers) {
      try {
        out[r.id] = accountBalance(r, snapshotAccounts)
      } catch {
        out[r.id] = null
      }
    }
    return out
  }, [registers, snapshotAccounts])
  const orderedRegisters = useMemo(
    () => [...registers].sort((a, b) => Number(b.isMain) - Number(a.isMain)),
    [registers],
  )
  // Pre-seleccionar la principal ★ (editable): el recibo indica la cuenta.
  useEffect(() => {
    if (!cuentaId && orderedRegisters.length > 0) setCuentaId(orderedRegisters[0].id)
  }, [orderedRegisters, cuentaId])

  function addCustomCategory() {
    const name = newCategory.trim()
    if (!name || name === "__new__") return
    const available = direccion === "ingreso" ? [...INCOME_CATEGORIES, ...incomeCustomCategories] : [...EXPENSE_CATEGORIES, ...customCategories]
    if (available.some((value) => value.toLowerCase() === name.toLowerCase())) {
      setCategoria(name)
      setNewCategory("")
      return
    }
    if (direccion === "ingreso") {
      const next = [...incomeCustomCategories, name]
      setIncomeCustomCategories(next)
      try { localStorage.setItem("claris_custom_income_categories", JSON.stringify(next)) } catch {}
    } else {
      const next = [...customCategories, name]
      setCustomCategories(next)
      try { localStorage.setItem("claris_custom_categories", JSON.stringify(next)) } catch {}
    }
    setCategoria(name)
    setNewCategory("")
  }

  const balance = totales.ingresos - totales.gastos
  // El tipo se sugiere solo; si no hay sugerencia Miguel lo elige — nunca bloquea guardar.
  // §271: la reconciliación compara las líneas contra el total DEL
  // DOCUMENTO (platformIncome, fijo al escanear), no contra los campos
  // Gross/Net/Displayed que siguen a las líneas — eso daba verde siempre,
  // hasta con un toll falso de $746 en un viaje de $50.
  const incomeCheck = platformIncome ? reconcilePlatformIncome({ ...platformIncome, platform: incomePlatform, documentType: incomeDocType, lineItems: incomeLines.filter((line) => !String(line.note || "").startsWith("Detected from route")) }) : null
  // §276: la reconciliación dice la verdad completa — si hay tolls
  // detectados sumando encima del total del documento, nunca verde
  // «they add to» el total del documento mientras las líneas suman más.
  const detectedTollLines = incomeLines.filter((line) => String(line.note || "").startsWith("Detected from route"))
  const detectedTollSum = Math.round(detectedTollLines.reduce((sum, line) => sum + Number(line.amount || 0), 0) * 100) / 100
  const incomeSuspicious = suspiciousMoneyLines(incomeLines)
  // §272: borrar el toll detectado antes de guardar — la línea sale y
  // los totales siguen a las líneas que quedan.
  const removeDetectedToll = (lineId: string) => {
    const next = incomeLines.filter((line) => line.id !== lineId)
    applyIncomeLines(next)
    syncIncomeLineTexts(next)
    setRouteTollDetected((prev) => prev.filter((t) => !lineId.includes(t.plazaName)))
    setRouteTollCheck("Detected toll removed by you — nothing added for the route.")
  }
  // §261 (Miguel, 2026-12-14 09:45 EST): cada línea de dinero detectada
  // tiene SU casilla editable en la revisión — Fare, Tip, Tolls,
  // Refunds, Fees… — puesta sola con su monto. Editar una línea mueve
  // Gross/Deductions/Net/Displayed y el monto a guardar en vivo, para
  // que el desglose y el total siempre cuadren entre sí.
  const applyIncomeLines = (nextLines: PlatformIncomeDraft["lineItems"]) => {
    setIncomeLines(nextLines)
    const positive = Math.round(nextLines.filter((l) => Number(l.amount) > 0).reduce((s, l) => s + Number(l.amount || 0), 0) * 100) / 100
    const negativeAbs = Math.round(Math.abs(nextLines.filter((l) => Number(l.amount) < 0).reduce((s, l) => s + Number(l.amount || 0), 0)) * 100) / 100
    // §291 (Miguel, 2026-12-21): AMOUNT = lo que ellos le van a pagar.
    // Toll detectado/añadido no sumado en el documento SUMA al due
    // ($50.00 + $7.46 = $57.46); toll impreso ya está en las líneas y
    // no se suma otra vez. Neto contable = due − toll pagado, solo
    // línea secundaria en pantalla. Nunca $42.54 en el caso foto.
    const math = scanTollMath(nextLines, incomePlatform)
    const signed = math.amountDue
    setIncomeGross(positive ? positive.toFixed(2) : "")
    setIncomeDeductions(negativeAbs.toFixed(2))
    setIncomeNet(signed ? signed.toFixed(2) : "")
    setIncomeDisplayed(signed ? signed.toFixed(2) : "")
    if (signed) setImporte(signed.toFixed(2))
    setIncomeAmountDerived(false)
    // §262: editar una línea de toll actualiza la nota plaza por plaza.
    setNotas((prev) => mergeTollNote(prev, nextLines, platformIncome?.sourceText))
  }
  const updateIncomeLine = (id: string, patch: Partial<PlatformIncomeDraft["lineItems"][number]>) => {
    // §272: corregir la línea detectada la vuelve de Miguel — la marca
    // «Detected from route» sale y su monto manda.
    applyIncomeLines(incomeLines.map((line) => (line.id === id ? { ...line, ...patch, note: String(line.note || "").startsWith("Detected from route") ? "Detected from route — corrected by Miguel at review (§272/§277)." : line.note } : line)))
  }
  // §129 (Miguel, 2026-12-08, en vivo): GUARDAR NO SE CAZA. Tras el mejor
  // esfuerzo del escáner, ningún campo vacío o imperfecto bloquea el
  // guardado — ni la plataforma sin identificar, ni la revisión sin
  // aceptar: se guarda con lo que el escáner puso (el registro conserva
  // sus marcas de incertidumbre) y cualquier corrección se hace DESPUÉS
  // editando el registro, que antes de entrar al Libro es editable. Lo
  // único exigible es lo de siempre: un monto, y la categoría y la fecha
  // que el propio escáner ya puebla solo (la fecha cae a hoy si el
  // documento no la trae).
  const listo = importe !== "" && Number(importe) > 0 && (direccion !== "ingreso" || (categoria !== "__new__" && Boolean(categoria) && Boolean(fecha) && (!incomeEvidenceRequired || incomeEvidenceReady)))
  // §262: Save nunca se queda pegado sin explicación — si algo falta, se
  // dice en pantalla, claro y visible junto al botón.
  const faltaParaGuardar = leyendo
    ? "Reading the document — wait for the reader to finish, then Save."
    : importe === "" || !(Number(importe) > 0)
      ? "Enter an amount greater than $0.00 to save."
      : direccion === "ingreso" && (categoria === "__new__" || !categoria)
        ? "Choose a category to save."
        : direccion === "ingreso" && !fecha
          ? "Enter the date to save."
          : direccion === "ingreso" && incomeEvidenceRequired && !incomeEvidenceReady
            ? "The screenshot is still being stored on this phone — wait a second, then Save."
            : ""

  const escanear = useCallback(async (file: File) => {
    scanningRef.current = true
    if (direccion === "ingreso") {
      reviewPendingRef.current = false
      incomeCaptureRef.current = null
      incomeScanIdRef.current = ""
      setIncomeEvidenceRequired(true)
      setIncomeEvidenceReady(false)
      setPlatformIncome({ schemaVersion: 1, platform: "unknown", platformIdentified: false, documentType: "unknown", lineItems: [], unrecognizedFields: [], uncertainFields: ["ai_extraction_failed_or_not_run"] })
      setIncomePlatform("unknown")
      setIncomeDocType("unknown")
      setIncomeCurrency("")
      setIncomeGross("")
      setIncomeDeductions("")
      setIncomeNet("")
      setIncomeDisplayed("")
      setIncomeTripId("")
      setIncomeTime("")
      setIncomeRequestTime("")
      setIncomeTimeToPickup("")
      setIncomePickupTime("")
      setIncomeDropoffTime("")
      setIncomeVoucherNo("")
      setIncomeConfirmationNo("")
      setIncomeReferenceId("")
      setIncomeAmountDerived(false)
      setIncomeStartTime("")
      setIncomeEndTime("")
      setIncomePickup("")
      setIncomeDropoff("")
      setIncomeDuration("")
      setIncomeDistance("")
      setIncomeDistanceUnit("unknown")
      setImporte("")
      setFecha("")
      setComercio("")
      setIncomeLines([])
      setIncomeListTrips([])
      setIncomeCollapsedGroups([])
    }
    setLeyendo(true)
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
    setAviso({ tipo: "info", texto: isPdf ? "Processing PDF…" : "Processing image…" })
    try {
      // §285: una sola lectura del archivo y una sola decodificación.
      // De ahí salen original, copia de archivo y copia del lector;
      // guardar la captura en el teléfono y el hash corren EN PARALELO
      // con la lectura del AI (la captura arranca antes del fetch,
      // §130, y Save sigue bloqueado hasta que termina de guardarse).
      let image: string
      let mimeType: string
      let storePromise: Promise<void> | null = null
      if (direccion === "ingreso") {
        const extension = file.name.split(".").pop()?.toLowerCase()
        const originalMime = file.type || (isPdf || extension === "pdf" ? "application/pdf" : extension === "png" ? "image/png" : extension === "webp" ? "image/webp" : extension === "heic" ? "image/heic" : "image/jpeg")
        const maxOriginalBytes = originalMime === "application/pdf" ? 12 * 1024 * 1024 : 8 * 1024 * 1024
        if (!["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"].includes(originalMime) || file.size > maxOriginalBytes) {
          throw new Error("Choose a JPEG, PNG, WebP, HEIC or PDF under the private archive size limit.")
        }
        const originalDataUrl = await leerDataUrl(file)
        let archiveDataUrl = originalDataUrl
        let archiveMime = originalMime
        if (isPdf) {
          image = originalDataUrl
          mimeType = "application/pdf"
          rawFileRef.current = { dataUrl: image, mimeType }
          setFoto(null)
        } else {
          const img = await decodificar(originalDataUrl)
          // §129: si el original no cabe en la puerta de la plataforma,
          // se archiva la copia legible más grande que sí cabe
          // (2048 → 1600 → 1280 → 1024 px), de la MISMA decodificación.
          if (originalMime.startsWith("image/") && evidenceArchiveTooLarge(originalDataUrl)) {
            try {
              for (const maxDim of [2048, 1600, 1280, 1024]) {
                const copy = reducirDesde(img, maxDim)
                archiveDataUrl = copy.image
                archiveMime = copy.mimeType
                if (!evidenceArchiveTooLarge(archiveDataUrl)) break
              }
            } catch {
              archiveDataUrl = originalDataUrl
              archiveMime = originalMime
            }
          }
          const reduced = reducirDesde(img)
          image = reduced.image
          mimeType = reduced.mimeType
          rawFileRef.current = { dataUrl: image, mimeType }
          setFoto(image)
        }
        incomeCaptureRef.current = { originalDataUrl, originalMimeType: originalMime, originalByteSize: file.size, archiveDataUrl, archiveMimeType: archiveMime }
        // §130: la captura arranca en el acto, antes del fetch, sin
        // depender de la red; §285 solo deja de bloquear la lectura
        // mientras se guarda — evidenceReady sigue mandando en Save.
        incomeScanIdRef.current = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `income-${Date.now()}`
        const now = new Date()
        storePromise = storeLocalIncomeCapture(newIncomeCapture(
          { entryId: incomeScanIdRef.current, originalDataUrl: "", originalMimeType: originalMime, originalByteSize: file.size, archiveDataUrl, archiveMimeType: archiveMime },
          now.toISOString(),
          incomeCaptureDueAt(now),
        )).catch(() => {}).then(() => setIncomeEvidenceReady(true))
      } else if (isPdf) {
        image = await leerDataUrl(file)
        mimeType = "application/pdf"
        rawFileRef.current = { dataUrl: image, mimeType }
        setFoto(null)
      } else {
        const reduced = await reducir(file)
        image = reduced.image
        mimeType = reduced.mimeType
        rawFileRef.current = { dataUrl: image, mimeType }
        setFoto(image)
      }
      // §285: el hash es para el anti-duplicado al guardar, no para
      // leer: corre en paralelo con el fetch y se espera al final.
      const hashPromise = !isPdf ? hashImage(image) : Promise.resolve("")
      setDocTipo("")
      setAviso({ tipo: "info", texto: "Reading document with AI…" })
      // Reintento (Miguel, 2026-10-29): una caída de conexión o un 5xx
      // pasajero no debe tumbar el escaneo — se intenta hasta 2 veces.
      let res: Response | null = null
      let json: any = null
      let fetchFailed = false
      for (let intento = 1; intento <= 2; intento++) {
        try {
          res = await fetch("/api/scan-receipt", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ image, mimeType, provider: readerProvider, ...(direccion === "ingreso" ? { kind: "platform-income" } : isPdf ? { kind: "bill" } : {}) }),
          })
          json = await res.json().catch(() => null)
          fetchFailed = false
        } catch {
          res = null
          json = null
          fetchFailed = true
        }
        if (res && res.ok && json?.success) break
        if (res && res.status >= 400 && res.status < 500) break // error real: no reintentar
        if (intento < 2) setAviso({ tipo: "info", texto: "Connection dropped — retrying…" })
      }
      // §267: el banner nombra lector y causa exacta siempre — error
      // del servidor tal cual, HTTP sin JSON (timeout de plataforma)
      // o conexión caída. Nunca el genérico «Could not analyze
      // document» que Miguel vio el 2026-12-15 con el voucher.
      if (!res || !res.ok || !json?.success) {
        const readerName = readerProvider === "meta" ? "Meta" : readerProvider === "openai" ? "ChatGPT" : readerProvider === "anthropic" ? "Claude" : "Gemini"
        throw new Error(scanFailureMessage({ readerName, status: res?.status ?? null, serverError: typeof json?.error === "string" ? json.error : null, fetchFailed }))
      }
      fotoHashRef.current = await hashPromise
      void storePromise // Save espera evidenceReady, no el formulario
      const r = json.result || {}
      const readerLabel = r.readerProvider === "meta" ? "Meta" : r.readerProvider === "openai" ? "ChatGPT" : r.readerProvider === "anthropic" ? "Claude" : "Gemini"
      const readerSuffix = r.readerNote ? " " + r.readerNote : ""
      if (direccion === "ingreso") {
        // §136: la lista ÚNICA de plataformas (INCOME_PLATFORM_VALUES) —
        // antes el escáner solo aceptaba 6 valores y cualquier otra
        // plataforma que el lector identificara (Eco Ride, Aventus Ride…)
        // caía a "unknown" y el registro nacía con otra plataforma.
        const detectedPlatform = ((INCOME_PLATFORM_VALUES as string[]).includes(String(r.platform)) ? r.platform : "unknown") as IncomePlatform
        const draft: PlatformIncomeDraft = {
          schemaVersion: 1,
          platform: detectedPlatform,
          platformIdentified: r.platformIdentified === true,
          platformEvidence: typeof r.platformEvidence === "string" ? r.platformEvidence : undefined,
          documentType: (["trip_receipt", "trip_summary", "earnings_summary", "weekly_statement", "adjustment", "voucher", "trip_list"].includes(String(r.documentType)) ? r.documentType : "unknown") as IncomeDocumentType,
          date: typeof r.date === "string" ? r.date : undefined,
          time: r.time, requestTime: r.requestTime, timeToPickup: r.timeToPickup, pickupTime: r.pickupTime, dropoffTime: r.dropoffTime, voucherNo: r.voucherNo, confirmationNo: r.confirmationNo, referenceId: r.referenceId, invoiceNo: typeof r.invoiceNo === "string" ? r.invoiceNo : undefined, startTime: r.startTime, endTime: r.endTime,
          pickup: r.pickup, stops: cleanRouteStops(r.stops).length ? cleanRouteStops(r.stops) : undefined, dropoff: r.dropoff,
          passengerName: typeof r.passenger === "string" ? r.passenger : undefined,
          durationMinutes: r.durationMinutes != null && Number.isFinite(Number(r.durationMinutes)) ? Number(r.durationMinutes) : undefined,
          distance: r.distance != null && Number.isFinite(Number(r.distance)) ? Number(r.distance) : undefined,
          distanceUnit: r.distanceUnit === "mi" || r.distanceUnit === "km" ? r.distanceUnit : "unknown",
          tripId: r.tripId,
          lineItems: Array.isArray(r.lineItems) ? r.lineItems : [],
          grossAmount: Number.isFinite(Number(r.grossAmount)) && r.grossAmount != null ? Number(r.grossAmount) : undefined,
          deductionsTotal: Number.isFinite(Number(r.deductionsTotal)) && r.deductionsTotal != null ? Number(r.deductionsTotal) : undefined,
          netAmount: Number.isFinite(Number(r.netAmount)) && r.netAmount != null ? Number(r.netAmount) : undefined,
          displayedTotal: Number.isFinite(Number(r.displayedTotal)) && r.displayedTotal != null ? Number(r.displayedTotal) : undefined,
          passengerPayment: Number.isFinite(Number(r.passengerPayment)) && r.passengerPayment != null ? Number(r.passengerPayment) : undefined,
          yourEarnings: Number.isFinite(Number(r.yourEarnings)) && r.yourEarnings != null ? Number(r.yourEarnings) : undefined,
          currency: normalizeIncomeCurrency(r.currency), reconcileBasis: r.reconcileBasis || null,
          unrecognizedFields: Array.isArray(r.unrecognizedFields) ? r.unrecognizedFields : [],
          uncertainFields: Array.isArray(r.uncertainFields) ? r.uncertainFields : [],
          confidence: typeof r.confidence === "number" ? r.confidence : undefined,
          sourceText: r.sourceText,
        }
        // §128 (Miguel, 2026-12-08): huella aprendida — identidad Y
        // formato. Si la IA no identificó la plataforma, la huella de los
        // escaneos que Miguel ya confirmó la reconoce; y las líneas que el
        // lector dejó sin campo se clasifican con el mapa de etiquetas
        // aprendido de esa plataforma. El formulario abre poblado solo:
        // a la tercera vez del mismo formato, sin corregir ni buscar.
        const wasIdentified = draft.platformIdentified && draft.platform !== "unknown"
        const learnedDraft = applyLearnedIncomeFormat(loadLearnedIncomeFingerprints(), draft)
        draft.platform = learnedDraft.platform
        draft.platformIdentified = learnedDraft.platformIdentified
        draft.lineItems = learnedDraft.lineItems
        // §129/§261: el desglose llega COMPLETO al formulario, con una
        // casilla por cada línea de dinero detectada. Si el lector
        // trajo totales y transcripción pero lineItems vacío (foto de
        // Miguel 2026-12-14 09:45: Fare 52.21 + Refunds 7.46 = 59.67 y
        // el chequeo sumaba cero), las líneas se rescatan aquí también
        // — la ruta ya lo hace al leer; esto lo garantiza en el cliente
        // después de aplicar la huella aprendida.
        const completedDraft = ensureIncomeLineItems(draft)
        draft.lineItems = completedDraft.lineItems
        draft.grossAmount = completedDraft.grossAmount
        draft.deductionsTotal = completedDraft.deductionsTotal
        draft.netAmount = completedDraft.netAmount
        draft.passengerPayment = completedDraft.passengerPayment
        draft.yourEarnings = completedDraft.yourEarnings
        draft.displayedTotal = completedDraft.displayedTotal
        draft.reconcileBasis = completedDraft.reconcileBasis
        draft.notes = completedDraft.notes
        // §262: Notes abre prellenado con el desglose de tolls.
        setNotas(completedDraft.notes || "")
        // §131 (añadido de Miguel, 2026-12-08 16:06 EST): un voucher SIN
        // ningún número visible nace con su marca — visible ya en esta
        // revisión («Uncertain: no_reference_number_in_document») y
        // guardada en el registro, nunca un hueco silencioso.
        draft.uncertainFields = markVoucherWithoutReference(draft).uncertainFields
        // §131: si el documento es una LISTA de jobs («Ready to Pay»),
        // sus filas viajan aparte: cada una es un viaje con identidad
        // (job #) y neto propios, y se guarda por separado — jamás como
        // un total de período. Solo viajan filas con job # y neto.
        const listRows: IncomeListTripRow[] = draft.documentType === "trip_list" && Array.isArray(r.listTrips)
          ? r.listTrips.flatMap((row: any) => {
              const net = Number(row?.netAmount)
              const tid = String(row?.tripId || "").trim()
              if (!tid || !Number.isFinite(net)) return []
              return [{
                tripId: tid,
                date: typeof row?.date === "string" ? row.date : undefined,
                time: typeof row?.time === "string" ? row.time : undefined,
                pickup: typeof row?.pickup === "string" ? row.pickup : undefined,
                stops: cleanRouteStops(row?.stops).length ? cleanRouteStops(row?.stops) : undefined,
                dropoff: typeof row?.dropoff === "string" ? row.dropoff : undefined,
                netAmount: Math.round(net * 100) / 100,
                // §132: si la foto enseña el desglose o los números de
                // ESTA fila, la fila los trae y su viaje nace completo.
                grossAmount: row?.grossAmount != null && Number.isFinite(Number(row.grossAmount)) ? Math.round(Number(row.grossAmount) * 100) / 100 : undefined,
                deductionsTotal: row?.deductionsTotal != null && Number.isFinite(Number(row.deductionsTotal)) ? Math.round(Number(row.deductionsTotal) * 100) / 100 : undefined,
                displayedTotal: row?.displayedTotal != null && Number.isFinite(Number(row.displayedTotal)) ? Math.round(Number(row.displayedTotal) * 100) / 100 : undefined,
                voucherNo: typeof row?.voucherNo === "string" ? row.voucherNo : undefined,
                confirmationNo: typeof row?.confirmationNo === "string" ? row.confirmationNo : undefined,
                referenceId: typeof row?.referenceId === "string" ? row.referenceId : undefined,
                passengerName: typeof row?.passenger === "string" ? row.passenger : undefined,
                pickupTime: typeof row?.pickupTime === "string" ? row.pickupTime : undefined,
                dropoffTime: typeof row?.dropoffTime === "string" ? row.dropoffTime : undefined,
              }]
            })
          : []
        setIncomeListTrips(listRows)
        const collapsedGroups: IncomeCollapsedGroup[] = draft.documentType === "trip_list" && Array.isArray(r.collapsedGroups)
          ? r.collapsedGroups.flatMap((g: any) => {
              const total = Number(g?.total)
              if (!Number.isFinite(total)) return []
              return [{
                date: typeof g?.date === "string" ? g.date : undefined,
                trips: Number.isFinite(Number(g?.trips)) && Number(g?.trips) > 0 ? Math.floor(Number(g.trips)) : undefined,
                total: Math.round(total * 100) / 100,
              }]
            })
          : []
        setIncomeCollapsedGroups(collapsedGroups)
        if (!wasIdentified && learnedDraft.platform !== "unknown") {
          draft.platformEvidence = [draft.platformEvidence, "Recognized from your earlier confirmed scans of this platform (fingerprint learning)."].filter(Boolean).join(" ")
        }
        setPlatformIncome(draft)
        setIncomePlatform(draft.platform)
        setIncomeCurrency(draft.currency || "")
        setIncomeDocType(draft.documentType)
        setCategoria(suggestIncomeCategory({ platform: draft.platform, documentType: draft.documentType, lineItems: draft.lineItems }))
        const scannedLines = draft.lineItems.map((line, index) => ({ ...line, id: line.id || `line-${index + 1}` }))
        setIncomeLines(scannedLines)
        syncIncomeLineTexts(scannedLines)
        setIncomeGross(draft.grossAmount == null ? "" : draft.grossAmount.toFixed(2))
        setIncomeNet(draft.netAmount == null ? "" : draft.netAmount.toFixed(2))
        setIncomeDeductions(draft.deductionsTotal == null ? "" : draft.deductionsTotal.toFixed(2))
        setIncomeDisplayed(draft.displayedTotal == null ? "" : draft.displayedTotal.toFixed(2))
        setIncomeTripId(draft.tripId || "")
        setIncomeTime(draft.time || "")
        setIncomeRequestTime(draft.requestTime || "")
        setIncomeTimeToPickup(draft.timeToPickup || "")
        setIncomePickupTime(draft.pickupTime || "")
        setIncomeDropoffTime(draft.dropoffTime || "")
        setIncomeVoucherNo(draft.voucherNo || "")
        setIncomeConfirmationNo(draft.confirmationNo || "")
        setIncomeReferenceId(draft.referenceId || "")
        setIncomeInvoiceNo(draft.invoiceNo || "")
        setIncomeStartTime(draft.startTime || "")
        setIncomeEndTime(draft.endTime || "")
        setIncomePickup(draft.pickup || "")
        setIncomeStops(cleanRouteStops(draft.stops))
        setIncomeDropoff(draft.dropoff || "")
        // §272 (Miguel, 2026-12-15 11:46 EST): «si no lo puse y lo
        // detectó, que lo ponga». Si el documento NO trae toll (o lo
        // trae en $0 incompleto), la ruta pickup→drop-off se chequea:
        // primero la ruta TomTom ya conectada (geometría contra plazas
        // conocidas); si TomTom no responde, las zonas de la ruta con
        // un cruce dominante conocido. El toll detectado se COLOCA como
        // su línea Toll, marcado «Detected from route» con plaza,
        // monto E-ZPass estimado y fuente, contado en la suma; Miguel
        // lo corrige o lo borra antes de guardar. Toll del documento o
        // manual manda, sin duplicar. Sin detección confiable no se
        // pone nada y se declara en pantalla.
        setRouteTollDetected([])
        setRouteTollCheck("")
        const printedToll = draft.lineItems.some((line) => line.kind === "toll" && Number(line.amount) > 0)
        // §298b: reserva FUTURA (Tomorrow) — el monto impreso es el
        // total que pagará la plataforma; el toll aún no existe y
        // detectarlo por ruta inflaría ese total. Sin chequeo.
        const isFutureReservation = Boolean(draft.date && String(draft.date).slice(0, 10) > localDateKey(new Date()))
        if (!printedToll && !isFutureReservation && draft.documentType !== "trip_list" && draft.pickup && draft.dropoff) {
          const timeText = draft.pickupTime || draft.time || ""
          const m = timeText.match(/(\d{1,2}):(\d{2})\s*([AaPp][Mm])?/)
          const when = draft.date ? new Date(`${String(draft.date).slice(0, 10)}T12:00:00`) : new Date()
          if (m) {
            let hh = Number(m[1]) % 12
            if (m[3] && m[3].toLowerCase().startsWith("p")) hh += 12
            when.setHours(hh, Number(m[2]), 0, 0)
          }
          const scanIdAtCheck = incomeScanIdRef.current
          void (async () => {
            let detected: DetectedRouteToll[] = []
            try {
              // §276: contexto NY si la dirección no trae estado —
              // sin eso la geocodificación puede caer en otra ciudad
              // y la ruta "cruza" puentes que el viaje nunca cruzó.
              const withState = (a: string) => /,\s*(NY|NJ|CT|PA)\b|\bNew York\b|\bNew Jersey\b/i.test(a) ? a : `${a}, NY`
              const res = await fetch("/api/crm/tomtom/route", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ waypoints: routeWaypoints(draft).map((address) => ({ address: withState(address) })) }),
              })
              const data = res.ok ? await res.json().catch(() => null) : null
              if (data && Array.isArray(data.geometry) && data.geometry.length > 1) {
                detected = detectRouteTollsFromGeometry(data.geometry, when)
              }
            } catch { /* §276: sin geometría confirmada no se pone nada; las zonas no inventan tolls */ }
            if (incomeScanIdRef.current !== scanIdAtCheck || !reviewPendingRef.current) return
            if (!detected.length) {
              setRouteTollCheck("Route toll check: no reliable toll found for this route — nothing added.")
              return
            }
            const placed = placeDetectedRouteTolls(scannedLines, detected)
            if (!placed.added.length) return
            let gross = draft.grossAmount
            let net = draft.netAmount
            let displayed = draft.displayedTotal
            let delta = 0
            for (const toll of detected) {
              const next = applyRouteTollAddition(
                { platform: draft.platform, lineItems: placed.lineItems, grossAmount: gross, netAmount: net, displayedTotal: displayed },
                toll,
              )
              gross = next.grossAmount; net = next.netAmount; displayed = next.displayedTotal; delta += next.amountDelta
            }
            setIncomeLines(placed.lineItems)
            syncIncomeLineTexts(placed.lineItems)
            setRouteTollDetected(detected)
            setNotas((prev) => mergeTollNote(prev, placed.lineItems, draft.sourceText))
            if (gross != null) setIncomeGross(gross.toFixed(2))
            if (net != null) setIncomeNet(net.toFixed(2))
            if (displayed != null) setIncomeDisplayed(displayed.toFixed(2))
            if (delta !== 0) setImporte((prev) => (prev === "" ? prev : (Math.round((Number(prev) + delta) * 100) / 100).toFixed(2)))
          })()
        } else if (printedToll) {
          setRouteTollCheck("Toll included in document total — not added again. Route detection did not add another.")
        }
        setIncomeDuration(draft.durationMinutes == null ? "" : String(draft.durationMinutes))
        setIncomeDistance(draft.distance == null ? "" : String(draft.distance))
        setIncomeDistanceUnit(draft.distanceUnit || "unknown")
        // §129: la fecha NUNCA queda vacía — la del documento si la
        // trae; si no la trae, la de HOY. Antes quedaba "" y el propio
        // formulario bloqueaba el guardado por su fecha vacía.
        setFecha(draft.date ? String(draft.date).slice(0, 10) : localDateKey(new Date()))
        if (draft.displayedTotal != null || draft.netAmount != null || draft.grossAmount != null) {
          const total = draft.displayedTotal ?? draft.netAmount ?? draft.grossAmount
          setImporte(Number(total).toFixed(2))
          setIncomeAmountDerived(false)
        } else if (draft.lineItems.length > 0) {
          const calculated = draft.lineItems.reduce((sum, line) => sum + Number(line.amount || 0), 0)
          setImporte(calculated.toFixed(2))
          setIncomeAmountDerived(true)
          draft.amountDerivedFromLineItems = true
          draft.uncertainFields = [...draft.uncertainFields, "ledger_total_calculated_from_visible_line_items_no_source_total"]
          setPlatformIncome({ ...draft })
        } else if (listRows.length > 0) {
          // §131: sin total de día legible, el monto del formulario es la
          // suma de las filas — cada fila se guarda con SU neto.
          setImporte(listRows.reduce((s, row) => s + row.netAmount, 0).toFixed(2))
        }
        setComercio(draft.platform === "unknown" ? "Platform income" : draft.platform === "classic_ryde" ? "Classic Ryde" : (["limosys", "eco_ride", "throo", "aki_technology", "aventus_ride", "jurny", "curb", "coop_drive"] as IncomePlatform[]).includes(draft.platform) ? registerPlatformForIncome(draft.platform) : draft.platform.toUpperCase())
        setAviso({ tipo: "ok", texto: `Income screenshot read by ${readerLabel} and category suggested. Verify the category, platform, every amount and trip detail before saving.${readerSuffix}` })
        // §132: hay una revisión viva esperando su Save — la cola no
        // avanza hasta que se guarde (o Miguel cierre el escáner).
        reviewPendingRef.current = true
        return
      }
      // Para PDFs/statements de bill el API devuelve amountDue / dueDate
      const amountVal = isPdf
        ? (r.amountDue ?? r.totalDue ?? r.amount)
        : r.amount
      const dateVal = isPdf ? (r.dueDate || r.date) : r.date
      if (dateVal) setFecha(String(dateVal).slice(0, 10))
      if (r.vendor) setComercio(String(r.vendor))
      if (amountVal != null && Number(amountVal) > 0) setImporte(Number(amountVal).toFixed(2))
      if (r.category && EXPENSE_CATEGORIES.includes(r.category as ExpenseCategory)) setCategoria(String(r.category))
      if (r.notes) setNotas(String(r.notes))
      if (r.invoiceNo) setInvoiceNo(String(r.invoiceNo))
      if (Array.isArray(r.invoiceRefs) && r.invoiceRefs.length) setInvoiceRefs(r.invoiceRefs.map(String))
      if (typeof r.confidence === "number") setConfianza(r.confidence)
      // PDF de bill → forzar factura; si no, sugerir según texto
      if (isPdf) {
        setDocTipo("factura")
      } else {
        const sug = sugerirTipoDoc(r.vendor ? String(r.vendor) : "", r.notes ? String(r.notes) : "")
        if (sug) setDocTipo(sug)
      }
      // Plan de pagos / payment program: prellenar recurrencia con fin por fecha o conteo
      const prog = r.paymentProgram
      if (prog && typeof prog === "object") {
        const amt = Number(prog.fixedAmount)
        if (Number.isFinite(amt) && amt > 0) setImporte(amt.toFixed(2))
        if (prog.startDate) setFecha(String(prog.startDate).slice(0, 10))
        const f = String(prog.frequency || "").toLowerCase()
        if (f === "monthly" || f === "biweekly" || f === "weekly") setFreq(f as ScheduleFrequency)
        else setFreq("monthly")
        if (prog.endDate) {
          setEndsMode("date")
          setEndsDate(String(prog.endDate).slice(0, 10))
        } else if (prog.count && Number(prog.count) > 0) {
          setEndsMode("count")
          setEndsCount(String(Math.floor(Number(prog.count))))
        }
        setDocTipo("factura")
        setAviso({ tipo: "ok", texto: "Payment program detected. Review the amount, start and end, then save." })
      }
      setAviso({ tipo: "ok", texto: `Document read by ${readerLabel}. Review the data and save.${readerSuffix}` })
    } catch (err) {
      setAviso({ tipo: "error", texto: String((err as Error)?.message || err) })
    } finally {
      setLeyendo(false)
      scanningRef.current = false
      // §132: si esta foto no dejó revisión viva (falló la lectura),
      // la cola sigue con la siguiente — una foto mala no mata la tanda.
      if (!reviewPendingRef.current) startNextScanRef.current()
    }
  }, [direccion, readerProvider])

  // Foto del buzón (atajo de iOS): se procesa una sola vez, al montar.
  const initialFileHandled = useRef(false)
  useEffect(() => {
    if (initialFile && !initialFileHandled.current) {
      initialFileHandled.current = true
      escanear(initialFile)
    }
  }, [initialFile, escanear])

  // §132: el pulso de la tanda (foto N de M, cuántas esperan) vive en
  // los refs; el estado solo lo pinta.
  const syncScanBatch = useCallback(() => {
    const batch = scanBatchRef.current
    if (!batch) {
      setScanBatch(null)
      return
    }
    setScanBatch({ current: batch.current, total: batch.total, waiting: scanQueueRef.current.length })
  }, [])

  // §132: la siguiente foto de la cola entra SOLO si no hay lectura en
  // curso ni revisión sin guardar — la revisión viva manda.
  const startNextQueuedScan = useCallback(() => {
    if (scanningRef.current || reviewPendingRef.current) return
    const next = scanQueueRef.current.shift()
    if (!next) {
      scanBatchRef.current = null
      setScanBatch(null)
      return
    }
    const batch = scanBatchRef.current ?? { current: 0, total: 1 }
    batch.current += 1
    if (batch.total < batch.current) batch.total = batch.current
    scanBatchRef.current = batch
    syncScanBatch()
    void escanear(next)
  }, [escanear, syncScanBatch])
  startNextScanRef.current = startNextQueuedScan

  // §132: toda foto que entra (cámara, subida, tanda) pasa por aquí:
  // en ingreso se encola; en gasto sigue el camino de una sola foto.
  const enqueueScanFiles = useCallback(
    (files: File[]) => {
      if (!files.length) return
      if (direccion !== "ingreso") {
        escanear(files[0])
        return
      }
      scanQueueRef.current.push(...files)
      const batch = scanBatchRef.current ?? { current: 0, total: 0 }
      batch.total += files.length
      scanBatchRef.current = batch
      syncScanBatch()
      startNextQueuedScan()
    },
    [direccion, escanear, startNextQueuedScan, syncScanBatch],
  )

  // §132: tras guardar una foto de la tanda, la siguiente entra sola;
  // el escáner solo se cierra cuando la cola se acaba, como siempre.
  const advanceScanQueueOrClose = useCallback(() => {
    reviewPendingRef.current = false
    if (scanQueueRef.current.length > 0) {
      startNextQueuedScan()
    } else {
      scanBatchRef.current = null
      setScanBatch(null)
      onClose()
    }
  }, [onClose, startNextQueuedScan])

  async function guardar() {
    if (!listo || leyendo) {
      if (faltaParaGuardar) setAviso({ tipo: "error", texto: faltaParaGuardar })
      return
    }
    const monto = Number(importe)
    const nombre = comercio.trim() || (direccion === "gasto" ? "Unnamed expense" : "Unnamed income")
    // ANTI-DUPLICADO de recibos (Miguel, 2026-10-29): si esta foto ya está
    // guardada como recibo adjunto (misma foto o mismo vendedor+fecha+
    // monto), se ANULA el guardado — no entra dos veces.
    if (direccion === "gasto" && foto) {
      const dup = findReceiptDuplicate(loadReceipts(), {
        vendor: nombre,
        date: fecha,
        amount: monto,
        imgHash: fotoHashRef.current || undefined,
      })
      if (dup) {
        setAviso({
          tipo: "error",
          texto: `This receipt is already saved (${dup.vendor} · ${dup.date} · $${dup.amount.toFixed(2)}). Duplicate annulled — nothing was saved.`,
        })
        return
      }
    }
    // ANTI-DUPLICADO POR NÚMERO DE INVOICE (Miguel, 2026-11-03): el mismo
    // número para el mismo vendedor solo puede existir una vez.
    if (direccion === "gasto" && docTipo === "factura" && invoiceNo.trim()) {
      const yaExiste = findBillByInvoiceNo(loadExpenses() || [], nombre, invoiceNo)
      if (yaExiste) {
        setAviso({
          tipo: "error",
          texto: `Invoice ${invoiceNo.trim()} is already saved (${yaExiste.vendor} · ${yaExiste.date} · $${yaExiste.amount.toFixed(2)}). Duplicate annulled — nothing was saved.`,
        })
        return
      }
    }
    // Category fallback is explicit: Other Income for income, first expense category for expenses.
    const categoryOptions = direccion === "ingreso" ? [...INCOME_CATEGORIES, ...incomeCustomCategories] : [...EXPENSE_CATEGORIES, ...customCategories]
    const categoriaFinal = categoria === "__new__" ? (direccion === "ingreso" ? "Other Income" : EXPENSE_CATEGORIES[0]) : categoria
    if (direccion === "ingreso" && !categoryOptions.includes(categoriaFinal)) {
      setAviso({ tipo: "error", texto: "Choose a valid income category before saving." })
      return
    }
    // Fin del recurrente: "none" = null explícito (sin fin a propósito);
    // sin elección = undefined (default de 3 meses del helper).
    const endsParam =
      freq === "once"
        ? undefined
        : endsMode === "none"
          ? null
          : endsMode === "count"
            ? { occurrences: Math.max(1, Math.floor(Number(endsCount) || 0)) }
            : endsMode === "date"
              ? { endDate: endsDate || "" }
              : undefined
    const saveSchedule = (sched: ScheduledEntry) => {
      try {
        const existing: ScheduledEntry[] = JSON.parse(localStorage.getItem(FINANCE_SCHEDULES_KEY) || "[]")
        const base = Array.isArray(existing) ? existing.filter((s) => s && s.id !== sched.id) : []
        localStorage.setItem(FINANCE_SCHEDULES_KEY, JSON.stringify([...base, sched]))
        window.dispatchEvent(new Event(FINANCE_SYNCED_EVENT))
      } catch {}
    }
    if (direccion === "ingreso") {
      // §131 (Miguel, 2026-12-08): una LISTA de jobs («Ready to Pay»)
      // guarda CADA fila como su propio viaje — identidad por job #,
      // neto impreso de la fila — nunca como un total de período a
      // repartir. La captura del teléfono queda amarrada a la PRIMERA
      // fila (su id es el id del escaneo, §130); las demás nacen con id
      // propio. Si un job ya existe (llegó antes por su foto de despacho
      // o por su popup de ganancias), saveScannedIncome lo ENRIQUECE en
      // vez de duplicarlo: el ingreso se cuenta una vez.
      if (incomeListTrips.length > 0 && platformIncome) {
        let savedCount = 0
        for (let i = 0; i < incomeListTrips.length; i++) {
          const row = incomeListTrips[i]
          const rowDraft = incomeDraftFromListRow({
            platform: incomePlatform,
            platformIdentified: platformIncome.platformIdentified && incomePlatform === platformIncome.platform,
            platformEvidence: platformIncome.platformEvidence,
            row,
          })
          rowDraft.duplicateKey = platformIncomeDuplicateKey({ platform: rowDraft.platform, documentType: rowDraft.documentType, date: rowDraft.date, tripId: rowDraft.tripId, displayedTotal: rowDraft.displayedTotal })
          rowDraft.incomeCategory = categoriaFinal
          rowDraft.reviewedByUser = true
          rowDraft.reviewedAt = new Date().toISOString()
          const ok = onSaveIncome({
            id: i === 0 ? incomeScanIdRef.current || undefined : undefined,
            description: nombre,
            category: categoriaFinal,
            amount: row.netAmount,
            date: row.date || fecha,
            platformIncome: rowDraft,
          })
          if (ok === true || (ok && typeof ok === "object" && ok.ok)) savedCount++
        }
        if (savedCount === 0) {
          setAviso({ tipo: "error", texto: "Income could not be saved on this device. Existing records were left unchanged; please retry." })
          return
        }
        // §131 — extracción máxima: los grupos de día colapsados que la
        // foto SÍ enseñaba (su total y su fecha) tampoco se pierden:
        // aterrizan como registros del inbox en revisión, marcados sin
        // referencia, SIN crear viaje — ningún job # se inventa.
        for (const group of incomeCollapsedGroups) {
          const groupDraft = incomeDraftFromCollapsedGroup({
            platform: incomePlatform,
            platformIdentified: platformIncome.platformIdentified && incomePlatform === platformIncome.platform,
            platformEvidence: platformIncome.platformEvidence,
            group,
          })
          groupDraft.duplicateKey = platformIncomeDuplicateKey({ platform: groupDraft.platform, documentType: groupDraft.documentType, date: groupDraft.date, displayedTotal: groupDraft.displayedTotal })
          groupDraft.incomeCategory = categoriaFinal
          groupDraft.reviewedByUser = true
          groupDraft.reviewedAt = new Date().toISOString()
          onSaveIncome({ description: nombre, category: categoriaFinal, amount: group.total, date: group.date || fecha, platformIncome: groupDraft })
        }
        // La lista confirmada también enseña la huella de su plataforma.
        try {
          saveLearnedIncomeFingerprints(learnIncomeFingerprint(loadLearnedIncomeFingerprints(), { ...platformIncome, platform: incomePlatform }, incomePlatform, new Date().toISOString()))
        } catch {}
        // §132: si la tanda trae más fotos, la siguiente entra sola.
        advanceScanQueueOrClose()
        return
      }
      let incomeSaved = false
      let saveErrorText = ""
      let uploadedEvidencePath = ""
      if (platformIncome) {
        const draft: PlatformIncomeDraft = {
          ...platformIncome,
          detectedPlatform: platformIncome.platform,
          userCorrectedPlatform: incomePlatform !== platformIncome.platform ? incomePlatform : undefined,
          reviewedByUser: true,
          reviewedAt: new Date().toISOString(),
          platform: incomePlatform,
          incomeCategory: categoriaFinal,
          currency: incomeCurrency || undefined,
          platformIdentified: platformIncome.platformIdentified && incomePlatform === platformIncome.platform,
          documentType: incomeDocType,
          date: fecha,
          time: incomeTime || undefined,
          requestTime: incomeRequestTime || undefined,
          timeToPickup: incomeTimeToPickup || undefined,
          pickupTime: incomePickupTime || undefined,
          dropoffTime: incomeDropoffTime || undefined,
          voucherNo: incomeVoucherNo || undefined,
          confirmationNo: incomeConfirmationNo || undefined,
          referenceId: incomeReferenceId || undefined,
          invoiceNo: incomeInvoiceNo.trim() || undefined,
          amountDerivedFromLineItems: incomeAmountDerived || undefined,
          startTime: incomeStartTime || undefined,
          endTime: incomeEndTime || undefined,
          pickup: incomePickup || undefined,
          stops: cleanRouteStops(incomeStops).length ? cleanRouteStops(incomeStops) : undefined,
          dropoff: incomeDropoff || undefined,
          durationMinutes: incomeDuration.trim() ? Number(incomeDuration) : undefined,
          distance: incomeDistance.trim() ? Number(incomeDistance) : undefined,
          distanceUnit: incomeDistanceUnit,
          tripId: incomeTripId.trim() || undefined,
          lineItems: incomeLines,
          grossAmount: incomeGross.trim() ? parseMoneyText(incomeGross) : undefined,
          netAmount: incomeNet.trim() ? parseMoneyText(incomeNet) : undefined,
          deductionsTotal: incomeDeductions.trim() ? parseMoneyText(incomeDeductions) : undefined,
          displayedTotal: incomeDisplayed.trim() ? parseMoneyText(incomeDisplayed) : undefined,
          passengerPayment: platformIncome.passengerPayment,
          yourEarnings: platformIncome.yourEarnings,
          // §130: las marcas de incertidumbre del escáner se CONSERVAN
          // siempre en el registro — la casilla de aceptación se fue del
          // formulario y nada se limpia para fingir certeza; la
          // corrección se hace después, editando el registro.
          uncertainFields: platformIncome.uncertainFields,
          // §262: la nota que Miguel ve/edita en Notes viaja en el registro.
          notes: mergeTollNote(notas, incomeLines, platformIncome.sourceText) || undefined,
        }
        // §131: la marca de «sin referencia» se aplica sobre el borrador
        // FINAL (con el tipo de documento que Miguel dejó en el selector).
        draft.uncertainFields = markVoucherWithoutReference(draft).uncertainFields
        const existing = (() => { try { const x = JSON.parse(localStorage.getItem(FINANCE_SCHEDULES_KEY) || "[]"); return Array.isArray(x) ? x : [] } catch { return [] } })()
        // §132 (regla de Miguel): el candidato anti-duplicado de un
        // VIAJE se identifica por su foto (hash), por su número o por
        // su escaneo — nunca por plataforma+fecha+monto: dos viajes
        // parecidos con número distinto NO son duplicado.
        const dupInput = { platform: draft.platform, documentType: draft.documentType, date: draft.date, tripId: draft.tripId, displayedTotal: draft.displayedTotal ?? draft.netAmount ?? draft.grossAmount, imageHash: fotoHashRef.current || undefined, scanId: incomeScanIdRef.current || undefined }
        const duplicateKey = platformIncomeDuplicateKey(dupInput)
        if (isPlatformIncomeDuplicate(existing.map((x: any) => ({ duplicateKey: x?.platformIncome?.duplicateKey })), dupInput)) {
          setAviso({ tipo: "error", texto: "This platform income screenshot or trip appears to have already been saved. Duplicate blocked." })
          return
        }
        draft.duplicateKey = duplicateKey
        // §130: el id del ítem es el MISMO bajo el que el original ya
        // quedó guardado en este teléfono al escanear — captura y
        // registro nacen amarrados.
        const incomeEntryId = incomeScanIdRef.current || crypto.randomUUID()
        if (incomeEvidenceRequired && incomeCaptureRef.current) {
          const cap = incomeCaptureRef.current
          // La captura en el teléfono manda: si el escaneo no la pudo
          // escribir (almacén no disponible), se reintenta ahora con la
          // copia en memoria. Su estado entra en el registro
          // (localEvidence) y el REGISTER lo enseña: en el teléfono /
          // subida. Nada de esto bloquea el guardado.
          const nowForCapture = new Date()
          let capture: LocalIncomeCapture = newIncomeCapture(
            { entryId: incomeEntryId, originalDataUrl: "", originalMimeType: cap.originalMimeType, originalByteSize: cap.originalByteSize, archiveDataUrl: cap.archiveDataUrl, archiveMimeType: cap.archiveMimeType },
            nowForCapture.toISOString(),
            incomeCaptureDueAt(nowForCapture),
          )
          let onDevice = false
          try { onDevice = await storeLocalIncomeCapture(capture) } catch { onDevice = false }
          draft.localEvidence = { onDevice, cloudUploaded: false, originalMimeType: cap.originalMimeType, originalByteSize: cap.originalByteSize }
          // La copia de la nube (§129) se intenta ahora, como vía
          // rápida — si la plataforma la rechaza o la red cae, el
          // registro SE GUARDA IGUAL: la captura queda pendiente en el
          // teléfono y la subida diferida la procesa al final del día.
          setLeyendo(true)
          setAviso({ tipo: "info", texto: "Saving the screenshot — on this phone first, then to private storage…" })
          try {
            const response = await fetch("/api/crm/platform-income/evidence", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ entryId: incomeEntryId, image: cap.archiveDataUrl, mimeType: cap.archiveMimeType }),
            })
            const result = await response.json().catch(() => null)
            if (!response.ok || !result?.ok || typeof result.path !== "string") {
              // §129: si la respuesta no trae el error de la ruta (la
              // puerta de la plataforma la rechazó antes de ejecutarla),
              // el error guarda su HTTP — el fallo queda diagnosticable
              // en vez de un genérico sin causa.
              throw new Error(result?.error || `Private screenshot archive failed. (HTTP ${response.status})`)
            }
            uploadedEvidencePath = result.path
            draft.evidence = { bucket: "crm-client-photos", path: result.path, sha256: result.sha256, mimeType: result.mimeType, byteSize: result.byteSize, savedAt: result.savedAt }
            draft.localEvidence = { ...draft.localEvidence, cloudUploaded: true }
            if (onDevice) {
              // §262 retención: la copia ya subió a la nube — la imagen
              // temporal sale del teléfono y libera su peso.
              capture = applyIncomeUploadSuccess(capture, result.path, new Date().toISOString())
              try { await deleteLocalIncomeCapture(incomeEntryId) } catch {}
            }
          } catch (error) {
            if (onDevice) {
              capture = applyIncomeUploadFailure(capture, String((error as Error)?.message || error), new Date().toISOString())
              try { await storeLocalIncomeCapture(capture) } catch {}
            }
          } finally {
            setLeyendo(false)
          }
        }
        const saveResult = onSaveIncome({ id: incomeEntryId, description: nombre, category: categoriaFinal, amount: monto, date: fecha, notes: draft.notes, platformIncome: draft })
        incomeSaved = saveResult === true || (typeof saveResult === "object" && saveResult.ok)
        if (typeof saveResult === "object" && saveResult.warning) setAviso({ tipo: "info", texto: saveResult.warning })
        if (typeof saveResult === "object" && saveResult.error) saveErrorText = saveResult.error
        // §128: cada guardado CONFIRMADO enseña la huella de su
        // plataforma — el próximo escaneo de la misma plataforma puebla
        // con más certeza. Solo se aprende de lo que sí se guardó.
        if (incomeSaved) {
          try {
            saveLearnedIncomeFingerprints(learnIncomeFingerprint(loadLearnedIncomeFingerprints(), draft, draft.platform, new Date().toISOString()))
          } catch {}
        }
      } else {
        const saveResult = onSaveIncome({ description: nombre, category: categoriaFinal, amount: monto, date: fecha, notes: notas.trim() || undefined })
        incomeSaved = saveResult === true || (typeof saveResult === "object" && saveResult.ok)
        if (typeof saveResult === "object" && saveResult.error) saveErrorText = saveResult.error
      }
      if (!incomeSaved) {
        // §262: el escaneo NO se pierde — la captura y su copia en la
        // nube se conservan para el reintento (mismo id, sin duplicar)
        // y el aviso dice la causa exacta. La pantalla sigue abierta.
        setAviso({ tipo: "error", texto: saveErrorText || "Income could not be saved on this device. Existing records were left unchanged. Keep this screen open and tap Save again — retrying does not duplicate the trip." })
        return
      }
      if (freq !== "once") {
        saveSchedule({
          id: `sch-${Date.now().toString(36)}`,
          kind: "income",
          description: nombre,
          category: categoriaFinal,
          amount: monto,
          startDate: fecha,
          nextDate: fecha,
          frequency: freq,
          active: true,
          ...resolveScheduleEnds(fecha, endsParam),
        })
      }
      // §132: si la tanda trae más fotos, la siguiente entra sola.
      advanceScanQueueOrClose()
      return
    }
    const expense: Expense = {
      id: crypto.randomUUID(),
      date: fecha,
      vendor: nombre,
      category: categoriaFinal,
      amount: monto,
      // Nunca guardar la foto en notas (era la "basura": un data URL base64 gigante).
      notes: notas.trim() || undefined,
      confidence: confianza ?? undefined,
      isAiGenerated: docTipo === "recibo" || Boolean(foto),
      isEditedByUser: false,
      scheduled: docTipo === "factura" || freq !== "once",
      docType: docTipo || undefined,
      // Identidad por número de invoice (Miguel, 2026-11-03).
      invoiceNo: invoiceNo.trim() || undefined,
      invoiceRefs: invoiceRefs.length ? invoiceRefs : undefined,
      scanned: true,
      // Register/cuenta de donde salió (la indica Miguel; va directo a ese register).
      accountId: cuentaId || undefined,
      savedAt: new Date().toISOString(),
    }
    onSaveExpense(expense)
    // Adjunto de auditoría: la foto queda guardada en la nube y amarrada a
    // este gasto; el register la machea con su transacción del banco.
    const raw = rawFileRef.current
    if (raw) {
      void archiveReceipt({
        expenseId: expense.id,
        vendor: nombre,
        date: fecha,
        amount: monto,
        category: categoriaFinal,
        accountId: cuentaId || undefined,
        image: raw.dataUrl,
        imgHash: fotoHashRef.current || undefined,
        mimeType: raw.mimeType,
      })
    }
    if (freq !== "once") {
      saveSchedule(scheduledEntryFromExpense(expense, freq, undefined, endsParam))
    }
    onClose()
  }

  const teclas = useMemo(
    () => [
      ["1", "2", "3"],
      ["4", "5", "6"],
      ["7", "8", "9"],
      [".", "0", "borrar"],
    ],
    [],
  )

  return (
    <div className="fixed inset-0 z-50 flex flex-col" style={{ background: BG }}>
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) enqueueScanFiles([f])
          e.target.value = ""
        }}
      />
      <input
        ref={uploadRef}
        type="file"
        accept="image/*,application/pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || [])
          if (files.length) enqueueScanFiles(files)
          e.target.value = ""
        }}
      />
      <header className="shrink-0 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]" style={{ background: NAVY }}>
        <div className="flex items-center gap-3">
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-[var(--ink)]/70 hover:bg-[color-mix(in_srgb,_var(--ink)_10%,_transparent)] hover:text-[var(--ink)]">
            <X className="size-5" />
          </button>
          <h1 className="flex-1 text-base font-bold text-white">Scan document{(process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? "") ? <span className="ml-2 text-[11px] font-semibold text-white/50">build {(process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7)}</span> : null}</h1>
          {leyendo && <Loader2 className="size-4 animate-spin text-white/60" />}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <div className="rounded-2xl border p-3.5" style={{ borderColor: LINE, background: CARD }}>
          <div className="grid grid-cols-2 overflow-hidden rounded-xl" style={{ border: `1px solid ${LINE}` }}>
            {(["gasto", "ingreso"] as Direccion[]).map((d) => {
              const activo = direccion === d
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => { setDireccion(d); scanQueueRef.current = []; scanBatchRef.current = null; setScanBatch(null); reviewPendingRef.current = false; setCategoria(d === "ingreso" ? "Other Income" : EXPENSE_CATEGORIES[0]); setNewCategory(""); setModeConfirmed(true); setPlatformIncome(null); setIncomePlatform("unknown"); setIncomeDocType("unknown"); setIncomeListTrips([]); setIncomeCollapsedGroups([]); setRouteTollDetected([]); setRouteTollCheck(""); setIncomeEvidenceRequired(false); setIncomeEvidenceReady(false); incomeCaptureRef.current = null; incomeScanIdRef.current = ""; rawFileRef.current = null; fotoHashRef.current = ""; setFoto(null); setImporte(""); setFecha(localDateKey(new Date())); setIncomeRequestTime(""); setIncomeTimeToPickup(""); setIncomePickupTime(""); setIncomeDropoffTime(""); setIncomeVoucherNo(""); setIncomeConfirmationNo(""); setIncomeReferenceId(""); setIncomeAmountDerived(false) }}
                  className="min-h-[48px] py-2.5 text-[13px] font-bold uppercase tracking-wide"
                  style={{
                    background: activo ? SURFACE : "transparent",
                    color: activo ? INK : SUB,
                  }}
                >
                  {d === "gasto" ? "Expense" : "Income"}
                </button>
              )
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label htmlFor="today-scan-reader" className="text-xs font-bold" style={{ color: INK }}>AI reader</label>
            <select
              id="today-scan-reader"
              value={readerProvider}
              onChange={(event) => {
                const next = event.target.value as ScannerReaderId
                setReaderProvider(next)
                try { localStorage.setItem("copiloto_scanner_reader_provider", next) } catch {}
              }}
              className="min-h-10 flex-1 rounded-lg border px-2 text-sm font-semibold"
              style={{ borderColor: LINE, background: SURFACE, color: INK }}
            >
              {SCANNER_READERS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </div>
          {!modeConfirmed && <p className="mt-2 rounded-lg px-3 py-2 text-center text-xs font-bold" style={{ background: SURFACE, color: INK }}>Choose EXPENSE or INCOME above before taking a photo.</p>}
          <div className="mt-3.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              disabled={leyendo || !modeConfirmed}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl py-3 text-[13px] font-bold disabled:opacity-60"
              style={{ background: SURFACE, color: INK }}
            >
              {leyendo ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
              TAKE PHOTO
            </button>
            <button
              type="button"
              onClick={() => uploadRef.current?.click()}
              disabled={leyendo || !modeConfirmed}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl py-3 text-[13px] font-bold disabled:opacity-60"
              style={{ background: "transparent", border: `1px solid ${LINE}`, color: INK }}
            >
              {leyendo ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
              UPLOAD PHOTO
            </button>
          </div>
          <p className="mt-1.5 text-center text-[10.5px] leading-snug" style={{ color: FAINT }}>
            TAKE PHOTO opens the camera. UPLOAD PHOTO picks a photo, screenshot or PDF bill you already have. For income you can pick SEVERAL photos at once — each one is read separately and saves as its own record, in order; a photo with several trips on it saves one record per trip.
          </p>

          {foto && (
            <div className="mt-2.5 overflow-hidden rounded-xl border" style={{ borderColor: LINE }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={foto} alt="Document" className="max-h-40 w-full object-contain" style={{ background: BG }} />
            </div>
          )}

          {aviso && (
            <p
              className="mt-2.5 rounded-lg px-3 py-2 text-[11.5px] font-semibold leading-snug"
              style={{
                background: aviso.tipo === "ok" ? "color-mix(in srgb, var(--n1-pos) 12%, transparent)" : aviso.tipo === "error" ? "color-mix(in srgb, var(--n1-neg) 12%, transparent)" : "color-mix(in srgb, var(--ink) 7%, transparent)",
                color: aviso.tipo === "ok" ? OK : aviso.tipo === "error" ? ERR : "color-mix(in srgb, var(--ink) 80%, transparent)",
              }}
            >
              {aviso.texto}
            </p>
          )}

          {direccion === "ingreso" && platformIncome && (
            <div className="mt-3 rounded-xl border p-3" style={{ borderColor: LINE, background: BG }}>
              <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: SUB }}>Platform income review</p>
              <p className="mt-1 text-[10px]" style={{ color: FAINT }}>Filled in by the scanner. Check the platform, the date and the amounts, then Save. The record (amounts, breakdown, toll notes, transcription) is saved on this phone. The screenshot image is temporary evidence: it stays on this phone only until its copy uploads to private cloud storage (tried at Save, then at the end of the day), and is then removed from the phone — it does not accumulate. Anything can be fixed later by editing the record.</p>
              {scanBatch && scanBatch.total > 1 && (
                <p className="mt-2 rounded-lg px-3 py-2 text-[11px] font-bold" style={{ background: SURFACE, color: INK }}>
                  Photo {scanBatch.current} of {scanBatch.total} in this batch — each photo saves as its own record.{scanBatch.waiting > 0 ? ` ${scanBatch.waiting} more waiting after this one.` : ""}
                </p>
              )}
              <label className="mt-2 block text-[11px] font-bold" style={{ color: SUB }}>Platform
                <select value={incomePlatform} onChange={(e) => { const nextPlatform = e.target.value as IncomePlatform; setIncomePlatform(nextPlatform); setCategoria(suggestIncomeCategory({ platform: nextPlatform, documentType: incomeDocType, lineItems: incomeLines })) }} className="mt-1 w-full rounded-lg px-3 py-2.5 text-sm" style={{ background: CARD, color: INK, border: `1px solid ${LINE}` }}>
                  <option value="unknown">Choose platform…</option><option value="uber">Uber</option><option value="lyft">Lyft</option><option value="doordash">DoorDash</option><option value="instacart">Instacart</option><option value="classic_ryde">Classic Ryde</option><option value="aventus_ride">Aventus Ride</option><option value="eco_ride">Eco Ride</option><option value="limosys">Limosys</option><option value="throo">Throo</option><option value="aki_technology">AKI Technology</option><option value="jurny">Jurny</option><option value="curb">Curb</option><option value="coop_drive">CO-OP Drive</option><option value="other">Other</option>
                </select>
              </label>
              {incomePlatform !== "unknown" && (
                <div className="mt-2 flex items-center gap-2">
                  <SelectorLogo platform={registerPlatformForIncome(incomePlatform)} width={56} height={30} />
                  <span className="text-[10px]" style={{ color: FAINT }}>This trip saves with this platform and its logo (§128).</span>
                </div>
              )}
              {platformIncome.platformEvidence && <p className="mt-1 text-[10px]" style={{ color: FAINT }}>AI evidence: {platformIncome.platformEvidence}</p>}
              <label className="mt-2 block text-[11px] font-bold" style={{ color: SUB }}>Document type
                <select value={incomeDocType} onChange={(e) => { const nextType = e.target.value as IncomeDocumentType; setIncomeDocType(nextType); setCategoria(suggestIncomeCategory({ platform: incomePlatform, documentType: nextType, lineItems: incomeLines })) }} className="mt-1 w-full rounded-lg px-3 py-2.5 text-sm" style={{ background: CARD, color: INK, border: `1px solid ${LINE}` }}>
                  <option value="unknown">Unknown</option><option value="trip_receipt">Trip receipt</option><option value="trip_summary">Trip summary</option><option value="earnings_summary">Earnings summary</option><option value="weekly_statement">Weekly statement</option><option value="adjustment">Adjustment</option><option value="voucher">Medical / platform voucher</option><option value="trip_list">Trip list — several jobs (earnings)</option>
                </select>
              </label>
              {/* §131: la lista se enseña fila por fila — cada job con su
                  número, su ruta y su Amount Earned — y el total de las
                  filas se contrasta con el total del día que la pantalla
                  imprime. Guardar crea un viaje por fila. */}
              {incomeListTrips.length > 0 && (
                <div className="mt-3">
                  <p className="text-[10px] font-extrabold uppercase" style={{ color: SUB }}>Jobs in this list — each one saves as its own trip</p>
                  {incomeListTrips.map((row) => (
                    <div key={row.tripId} className="mt-1">
                      <div className="flex items-baseline justify-between gap-2 text-[11px]">
                        <span className="min-w-0 truncate" style={{ color: SUB }}>{row.time ? `${row.time} · ` : ""}#{row.tripId}{row.pickup || row.dropoff ? ` · ${row.pickup || "—"} → ${row.dropoff || "—"}` : ""}</span>
                        <span className="shrink-0 font-semibold tabular-nums" style={{ color: INK }}>{row.netAmount.toFixed(2)}</span>
                      </div>
                      {(row.grossAmount != null || row.deductionsTotal != null) && (
                        <p className="text-[10px]" style={{ color: FAINT }}>{[row.grossAmount != null ? `Gross ${row.grossAmount.toFixed(2)}` : "", row.deductionsTotal != null ? `Deductions ${row.deductionsTotal.toFixed(2)}` : "", `Net ${row.netAmount.toFixed(2)}`].filter(Boolean).join(" · ")}</p>
                      )}
                    </div>
                  ))}
                  <p className="mt-2 text-[11px] font-bold" style={{ color: SUB }}>
                    List total {incomeListTrips.reduce((s, row) => s + row.netAmount, 0).toFixed(2)}
                    {platformIncome.displayedTotal != null && Math.abs(platformIncome.displayedTotal - incomeListTrips.reduce((s, row) => s + row.netAmount, 0)) < 0.005 ? " — matches the total printed on the screen." : ""}
                    {platformIncome.displayedTotal != null && Math.abs(platformIncome.displayedTotal - incomeListTrips.reduce((s, row) => s + row.netAmount, 0)) >= 0.005 ? ` — the screen prints a total of ${platformIncome.displayedTotal.toFixed(2)}: difference ${(incomeListTrips.reduce((s, row) => s + row.netAmount, 0) - platformIncome.displayedTotal).toFixed(2)}. The trips save exactly as read — nothing was adjusted to force a match.` : ""}
                  </p>
                  {incomeCollapsedGroups.map((g, i) => (
                    <p key={i} className="mt-1 text-[11px]" style={{ color: SUB }}>Also on this screen: {g.date || "another day"}{g.trips ? ` · ${g.trips} Trip${g.trips === 1 ? "" : "s"}` : ""} · {g.total.toFixed(2)} — its jobs are not visible in this photo, so it saves to the inbox for review with no trip created. Nothing seen is lost.</p>
                  ))}
                </div>
              )}
              {incomeListTrips.length === 0 && (<div className="mt-2 grid grid-cols-2 gap-2">{[["Gross",incomeGross,(v:string)=>{setIncomeGross(v);if(!incomeDisplayed&&!incomeNet)setImporte(v)}],["Deductions",incomeDeductions,setIncomeDeductions],["Net",incomeNet,(v:string)=>{setIncomeNet(v);if(!incomeDisplayed)setImporte(v)}],["Displayed total",incomeDisplayed,(v:string)=>{setIncomeDisplayed(v);setImporte(v)}]].map(([label,value,setter]: any) => <label key={label} className="text-[10px] font-bold" style={{ color: SUB }}>{label}<input value={value} onChange={(e) => setter(sanitizeMoneyText(e.target.value))} inputMode="decimal" className="mt-1 w-full rounded-lg px-2 py-2 text-sm" style={{ background: CARD, color: INK, border: `1px solid ${LINE}` }} /></label>)}</div>)}
              {/* §130 (Miguel, 2026-12-08): EL FORMULARIO SE REVISÓ Y SE
                  QUITÓ LO QUE SOBRA — la moneda editable (el escáner la
                  fija; en la práctica USD), el ID del viaje, la parrilla
                  de horas (solicitud / recogida / dejada / inicio / fin /
                  duración / distancia / unidad) y los números de voucher
                  / confirmación / referencia como CAMPOS: todo eso lo
                  determina el escáner y viaja en el registro sin que
                  Miguel lo toque. Lo que el documento trajo se enseña
                  abajo en una sola línea de lectura, para confirmar de un
                  vistazo — y cualquier corrección se hace después,
                  editando el registro. */}
              {/* §260 (Miguel, 2026-12-14): el formulario correctamente
                  puesto — cada detalle leído en su campo etiquetado y
                  editable: identificadores, ruta, duración y distancia.
                  Lo que el screenshot no traiga queda vacío para que
                  Miguel lo escriba; nunca inventado ni escondido en
                  notas. */}
              {incomeListTrips.length === 0 && (
                <div className="mt-3">
                  <p className="text-[10px] font-extrabold uppercase" style={{ color: SUB }}>Trip details from the screenshot</p>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    {([["Invoice #", incomeInvoiceNo, setIncomeInvoiceNo], ["Reference #", incomeReferenceId, setIncomeReferenceId], ["Trip ID", incomeTripId, setIncomeTripId], ["Voucher #", incomeVoucherNo, setIncomeVoucherNo], ["Confirmation #", incomeConfirmationNo, setIncomeConfirmationNo], ["Pickup time", incomePickupTime, setIncomePickupTime], ["Drop-off time", incomeDropoffTime, setIncomeDropoffTime], ["Duration (min)", incomeDuration, setIncomeDuration], ["Distance (" + (incomeDistanceUnit === "unknown" ? "mi" : incomeDistanceUnit) + ")", incomeDistance, setIncomeDistance]] as Array<[string, string, (v: string) => void]>).map(([label, value, setter]) => (
                      <label key={label} className="text-[10px] font-bold" style={{ color: SUB }}>{label}
                        <input value={value} onChange={(e) => setter(e.target.value)} placeholder="—" className="mt-1 w-full rounded-lg px-2 py-2 text-sm" style={{ background: CARD, color: INK, border: `1px solid ${LINE}` }} />
                      </label>
                    ))}
                  </div>
                  <label className="mt-2 block text-[10px] font-bold" style={{ color: SUB }}>Pickup
                    <input value={incomePickup} onChange={(e) => setIncomePickup(e.target.value)} placeholder="—" className="mt-1 w-full rounded-lg px-2 py-2 text-sm" style={{ background: CARD, color: INK, border: `1px solid ${LINE}` }} />
                  </label>
                  {/* §296: cada parada impresa en su línea, en orden de ruta — el round trip se ve completo. */}
                  {incomeStops.map((stop, i) => (
                    <label key={i} className="mt-2 block text-[10px] font-bold" style={{ color: SUB }}>Stop {i + 1}
                      <input value={stop} onChange={(e) => setIncomeStops(incomeStops.map((s, j) => (j === i ? e.target.value : s)))} placeholder="—" className="mt-1 w-full rounded-lg px-2 py-2 text-sm" style={{ background: CARD, color: INK, border: `1px solid ${LINE}` }} />
                    </label>
                  ))}
                  <label className="mt-2 block text-[10px] font-bold" style={{ color: SUB }}>Drop-off
                    <input value={incomeDropoff} onChange={(e) => setIncomeDropoff(e.target.value)} placeholder="—" className="mt-1 w-full rounded-lg px-2 py-2 text-sm" style={{ background: CARD, color: INK, border: `1px solid ${LINE}` }} />
                  </label>
                </div>
              )}
              {/* §272: el toll detectado por la ruta ya está COLOCADO en
                  el desglose, marcado; Miguel lo corrige en su casilla o
                  lo borra aquí antes de guardar. */}
              {incomeListTrips.length === 0 && routeTollDetected.length > 0 && incomeLines.some((line) => String(line.note || "").startsWith("Detected from route")) && (
                <div className="mt-2 rounded-xl border p-3" style={{ borderColor: "#f59e0b", background: SURFACE }}>
                  {incomeLines.filter((line) => String(line.note || "").startsWith("Detected from route")).map((line) => (
                    <div key={line.id} className="flex items-start gap-2">
                      <p className="flex-1 text-[12px] font-bold leading-snug" style={{ color: INK }}>Detected from route — {line.label} (${Number(line.amount).toFixed(2)} E-ZPass estimate) was added to the breakdown below. Toll added — included in amount due. It is not printed on the document. Correct it in its box, or remove it before saving.</p>
                      <button type="button" onClick={() => removeDetectedToll(line.id)} className="shrink-0 rounded-lg px-3 py-2 text-[12px] font-extrabold active:scale-[0.98]" style={{ background: CARD, color: ERR, border: `1px solid ${LINE}` }}>Remove detected toll</button>
                    </div>
                  ))}
                </div>
              )}
              {incomeListTrips.length === 0 && routeTollCheck && (
                <p className="mt-2 text-[11px] font-bold" style={{ color: SUB }}>{routeTollCheck}</p>
              )}
              {incomeListTrips.length === 0 && (
                <div className="mt-3">
                  <p className="text-[10px] font-extrabold uppercase" style={{ color: SUB }}>Money breakdown — one box per line detected</p>
                  {incomeLines.map((line) => (
                    <div key={line.id} className="mt-1.5 grid grid-cols-[1fr_110px] items-end gap-2">
                      <label className="text-[10px] font-bold" style={{ color: SUB }}>{line.label} <span style={{ color: FAINT }}>· {line.kind.replaceAll("_", " ")}</span>
                        <input value={line.label} onChange={(e) => updateIncomeLine(line.id, { label: e.target.value })} aria-label={`${line.label} label`} className="mt-1 w-full rounded-lg px-2 py-2 text-sm" style={{ background: CARD, color: INK, border: `1px solid ${LINE}` }} />
                      </label>
                      <label className="text-[10px] font-bold" style={{ color: SUB }}>Amount
                        <input value={incomeLineTexts[line.id] ?? moneyTextFromAmount(line.amount)} onChange={(e) => { const text = sanitizeMoneyText(e.target.value); setIncomeLineTexts((prev) => ({ ...prev, [line.id]: text })); updateIncomeLine(line.id, { amount: parseMoneyText(text) }) }} inputMode="decimal" aria-label={`${line.label} amount`} className="mt-1 w-full rounded-lg px-2 py-2 text-right text-sm font-semibold tabular-nums" style={{ background: CARD, color: INK, border: `1px solid ${LINE}` }} />
                      </label>
                    </div>
                  ))}
                  <button type="button" onClick={() => { const id = `line-${Date.now().toString(36)}`; setIncomeLineTexts((prev) => ({ ...prev, [id]: "0" })); applyIncomeLines([...incomeLines, { id, label: "Toll", kind: "toll", amount: 0, note: "Added by you at review — not printed on the document (§277)." }]) }} className="mt-2 rounded-lg px-3 py-2 text-[11px] font-extrabold active:scale-[0.98]" style={{ background: SURFACE, color: INK, border: `1px solid ${LINE}` }}>+ Add a line (tip, toll, fee…)</button>
                  {incomeLines.length > 0 && (() => { const m = scanTollMath(incomeLines, incomePlatform); return <p className="mt-1.5 text-[11px] font-bold tabular-nums" style={{ color: SUB }}>Amount due from platform/company: {m.amountDue.toFixed(2)}{m.tollCase === "added" ? ` — Toll added — included in amount due (${(m.amountDue - m.addedToll).toFixed(2)} + toll ${m.addedToll.toFixed(2)} = ${m.amountDue.toFixed(2)})` : m.tollCase === "included" ? ` — Toll included in document total — not added again (toll ${m.tollPaid.toFixed(2)})` : ""}{m.tollPaid > 0 ? ` · Toll you paid: ${m.tollPaid.toFixed(2)} · Net earning: ${m.netEarning.toFixed(2)}` : ""}</p> })()}
                </div>
              )}
              {incomeListTrips.length === 0 && incomeSuspicious.length > 0 && <p className="mt-2 rounded-lg p-2 text-[11px] font-bold" style={{ background: "color-mix(in srgb, var(--n1-neg) 12%, transparent)", color: ERR }}>REVIEW: {incomeSuspicious.map((line) => `${line.label} $${Number(line.amount).toFixed(2)}`).join(", ")} is larger than the whole fare. Check the decimal before saving.</p>}
              {incomeListTrips.length === 0 && incomeCheck && incomeSuspicious.length === 0 && <p className="mt-2 rounded-lg p-2 text-[11px] font-bold" style={{ background: incomeCheck.status === "discrepancy" ? "color-mix(in srgb, var(--n1-neg) 12%, transparent)" : incomeCheck.status === "balanced" && detectedTollSum > 0 ? "color-mix(in srgb, #f59e0b 16%, transparent)" : incomeCheck.status === "balanced" ? "color-mix(in srgb, var(--n1-pos) 12%, transparent)" : SURFACE, color: incomeCheck.status === "discrepancy" ? ERR : incomeCheck.status === "balanced" && detectedTollSum > 0 ? "#f59e0b" : incomeCheck.status === "balanced" ? OK : SUB }}>{incomeCheck.status === "balanced" && detectedTollSum > 0 ? `Document lines reconcile to ${((incomeCheck.expectedCents ?? 0) / 100).toFixed(2)}. Toll added — included in amount due: ${((incomeCheck.expectedCents ?? 0) / 100).toFixed(2)} + toll ${detectedTollSum.toFixed(2)} = ${(sumMoneyLines(incomeLines)).toFixed(2)} they will pay you. Toll you paid: ${detectedTollSum.toFixed(2)} · Net earning: ${((incomeCheck.expectedCents ?? 0) / 100).toFixed(2)}. Remove a detected toll if the route did not cross it.` : incomeCheck.status === "balanced" ? `✓ Line items reconcile exactly: they add to ${((incomeCheck.expectedCents ?? 0) / 100).toFixed(2)}.` : incomeCheck.status === "discrepancy" ? `REVIEW: the lines above add to ${(incomeCheck.lineItemsCents / 100).toFixed(2)} but the document total is ${((incomeCheck.expectedCents ?? 0) / 100).toFixed(2)} — ${incomeCheck.differenceCents! < 0 ? `missing ${Math.abs(incomeCheck.differenceCents! / 100).toFixed(2)}` : `${(incomeCheck.differenceCents! / 100).toFixed(2)} over`}. Add or fix a line in the breakdown; Save still works with the amounts shown.` : "No explicit comparable total — review source values."}</p>}
              {incomeListTrips.length === 0 && incomeAmountDerived && <p className="mt-2 rounded-lg p-2 text-[10px] font-bold" style={{ background: SURFACE, color: ERR }}>No source total was visible. Ledger amount is calculated from the visible line items; verify it before saving.</p>}
              {platformIncome.uncertainFields.length > 0 && <p className="mt-2 text-[10px]" style={{ color: ERR }}>Uncertain: {platformIncome.uncertainFields.join(", ")}</p>}
              {platformIncome.unrecognizedFields.length > 0 && <p className="mt-1 text-[10px]" style={{ color: FAINT }}>Other visible details: {platformIncome.unrecognizedFields.join(" · ")}</p>}
              {platformIncome.sourceText && <p className="mt-1 text-[10px] leading-snug" style={{ color: FAINT }}>Source transcription: {platformIncome.sourceText}</p>}
            </div>
          )}

          <div className="mt-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: SUB }}>Amount</p>
            <div className="mt-1 flex items-baseline gap-1 rounded-xl px-3 py-2" style={{ background: BG, border: `1px solid ${LINE}` }}>
              <span className="text-xl font-bold" style={{ color: SUB }}>{direccion === "ingreso" && platformIncome ? (incomeCurrency || "Currency") : "$"}</span>
              <span className="font-barlow-condensed flex-1 text-right text-3xl font-extrabold tabular-nums" style={{ color: importe ? INK : FAINT }}>
                {importe || "0"}
              </span>
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {teclas.flat().map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setImporte((v) => aplicarTecla(v, t))}
                className="rounded-xl py-3 text-xl font-bold"
                style={{ background: BG, border: `1px solid ${LINE}`, color: INK }}
              >
                {t === "borrar" ? "⌫" : t}
              </button>
            ))}
          </div>

          <label className="mt-3.5 block">
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: SUB }}>Vendor</span>
            <input
              type="text"
              value={comercio}
              onChange={(e) => setComercio(e.target.value)}
              placeholder="Who charged"
              className="mt-1 w-full rounded-xl px-3 py-2.5 text-sm font-semibold outline-none"
              style={{ background: BG, border: `1px solid ${LINE}`, color: INK }}
            />
          </label>

          <div className="mt-3">
            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: SUB }}>Category</p>
            <button
              type="button"
              onClick={() => setVerCategorias((v) => !v)}
              className="mt-1 flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold"
              style={{ background: BG, border: `1px solid ${LINE}`, color: INK }}
            >
              {categoria === "__new__" ? "+ New category…" : categoria}
              {direccion === "ingreso" && <span className="ml-2 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold uppercase" style={{ background: SURFACE, color: SUB }}>Income</span>}
              <span style={{ color: FAINT }}>{verCategorias ? "▲" : "▼"}</span>
            </button>
            {verCategorias && (
              <div className="mt-1 overflow-hidden rounded-xl" style={{ border: `1px solid ${LINE}` }}>
                {(direccion === "ingreso" ? [...INCOME_CATEGORIES, ...incomeCustomCategories] : [...EXPENSE_CATEGORIES, ...customCategories]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setCategoria(c)
                      setVerCategorias(false)
                    }}
                    className="flex w-full items-center justify-between px-3 py-2.5 text-left text-[13px] font-medium"
                    style={{ background: c === categoria ? "color-mix(in srgb, var(--ink) 8%, transparent)" : CARD, color: INK, borderTop: `1px solid ${LINE}` }}
                  >
                    {c}
                    {c === categoria && <Check className="size-3.5" style={{ color: INK }} />}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setCategoria("__new__")
                    setVerCategorias(false)
                  }}
                  className="flex w-full items-center px-3 py-2.5 text-left text-[13px] font-bold"
                  style={{ background: CARD, color: INK, borderTop: `1px solid ${LINE}` }}
                >
                  + New category…
                </button>
              </div>
            )}
            {categoria === "__new__" && (
              <div className="mt-1.5 flex gap-2">
                <input
                  autoFocus
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder={direccion === "ingreso" ? "New income category" : "New expense category"}
                  className="min-w-0 flex-1 rounded-xl px-3 py-2.5 text-sm font-semibold outline-none"
                  style={{ background: BG, border: `1px solid ${LINE}`, color: INK }}
                />
                <button
                  type="button"
                  onClick={addCustomCategory}
                  className="min-h-[44px] shrink-0 rounded-xl px-4 py-2.5 text-[13px] font-extrabold"
                  style={{ background: SURFACE, color: INK }}
                >
                  Add
                </button>
              </div>
            )}
          </div>

          <label className="mt-3 block">
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: SUB }}>Date</span>
            <input
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="mt-1 w-full rounded-xl px-3 py-2.5 text-sm font-semibold outline-none"
              style={{ background: BG, border: `1px solid ${LINE}`, color: INK }}
            />
          </label>

          {/* REQUIRED dropdown: Factura = por pagar | Recibo = ya pagado */}
          <div className="mt-3">
            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: SUB }}>
              Document type
            </p>
            <select
              value={docTipo}
              onChange={(e) => setDocTipo(e.target.value as ExpenseDocType | "")}
              className="mt-1.5 w-full rounded-xl px-3 py-3 text-[14px] font-bold outline-none"
              style={{
                background: BG,
                border: `2px solid ${docTipo ? LINE : "color-mix(in srgb, var(--ink) 45%, transparent)"}`,
                color: INK,
              }}
            >
              <option value="">— Choose the type —</option>
              <option value="factura">Bill — payable (Easy Pass, Tower, invoice)</option>
              <option value="recibo">Receipt (Receipt) — already paid</option>
            </select>
            <p className="mt-1.5 text-[10px] leading-snug" style={{ color: FAINT }}>
              {docTipo === "factura"
                ? "Saved as Scanned · Bill: goes to Projected (payable) and doesn't touch the bank yet."
                : docTipo === "recibo"
                  ? "Saved as Scanned · Receipt: goes to Bank as Posted (already paid)."
                  : sugerirTipoDoc(comercio, notas) === "factura"
                    ? "Suggested: Bill (looks like a toll or a payable account). Your call."
                    : "Tolls (Easy Pass, SunPass, Tower) are almost always Bills, not receipts."}
            </p>
          </div>

          {/* ¿De qué cuenta salió? Dropdown compacto: el recibo no dice la
              cuenta, Miguel la indica y el gasto va directo a ese register. */}
          {direccion === "gasto" && orderedRegisters.length > 0 && (
            <div className="mt-3">
              <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: SUB }}>
                Which account did it come from? <span style={{ color: SUB }}>*</span>
              </p>
              <select
                value={cuentaId}
                onChange={(e) => setCuentaId(e.target.value)}
                className="mt-1.5 w-full rounded-xl px-3 py-3 text-[14px] font-bold outline-none"
                style={{ background: BG, border: `1px solid ${LINE}`, color: INK }}
              >
                {orderedRegisters.map((r) => {
                  const b = balances[r.id]
                  return (
                    <option key={r.id} value={r.id}>
                      {accountDisplayName(r.name).title}
                      {r.isMain ? " ★" : ""} · {typeof b === "number" ? money(b) : "—"}
                    </option>
                  )
                })}
              </select>
            </div>
          )}

          {/* ¿Se repite? + ¿hasta cuándo? (Miguel, 2026-10-29): igual que en
              Gastos y Proyecciones. Sin indicación, dura 3 meses. */}
          <div className="mt-3">
            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: SUB }}>Repeats</p>
            <select
              value={freq}
              onChange={(e) => setFreq(e.target.value as ScheduleFrequency)}
              className="mt-1.5 w-full rounded-xl px-3 py-3 text-[14px] font-bold outline-none"
              style={{ background: BG, border: `1px solid ${LINE}`, color: INK }}
            >
              <option value="once">Once</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="biweekly">Every 2 weeks</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>
          {freq !== "once" && (
            <div className="mt-3">
              <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: SUB }}>Ends</p>
              <select
                value={endsMode}
                onChange={(e) => setEndsMode(e.target.value as typeof endsMode)}
                className="mt-1.5 w-full rounded-xl px-3 py-3 text-[14px] font-bold outline-none"
                style={{ background: BG, border: `1px solid ${LINE}`, color: INK }}
              >
                <option value="3months">After 3 months (default)</option>
                <option value="date">On a date</option>
                <option value="count">After X times</option>
                <option value="none">No end</option>
              </select>
              {endsMode === "date" && (
                <input
                  type="date"
                  value={endsDate}
                  onChange={(e) => setEndsDate(e.target.value)}
                  className="mt-1.5 w-full rounded-xl px-3 py-2.5 text-sm font-semibold outline-none"
                  style={{ background: BG, border: `1px solid ${LINE}`, color: INK }}
                />
              )}
              {endsMode === "count" && (
                <input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={endsCount}
                  onChange={(e) => setEndsCount(e.target.value)}
                  placeholder="How many times? e.g. 6"
                  className="mt-1.5 w-full rounded-xl px-3 py-2.5 text-sm font-semibold outline-none"
                  style={{ background: BG, border: `1px solid ${LINE}`, color: INK }}
                />
              )}
              <p className="mt-1.5 text-[10px] leading-snug" style={{ color: FAINT }}>
                {endsMode === "3months"
                  ? "Stops 3 months after the start date."
                  : endsMode === "none"
                    ? "Repeats until you delete it."
                    : endsMode === "count"
                      ? "Stops after that many payments."
                      : "Last repetition on or before that date."}
              </p>
            </div>
          )}

          <label className="mt-3 block">
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: SUB }}>Notes</span>            <textarea
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              rows={2}
              placeholder="Optional notes"
              className="mt-1 w-full resize-none rounded-xl px-3 py-2.5 text-sm outline-none"
              style={{ background: BG, border: `1px solid ${LINE}`, color: INK }}
            />
          </label>

          {direccion === "gasto" && (
            <label className="mt-3 block">
              <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: SUB }}>Invoice #</span>
              <input
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                placeholder="CBL-1263590 — if the document shows a number"
                className="mt-1 w-full rounded-xl px-3 py-2.5 text-sm outline-none"
                style={{ background: BG, border: `1px solid ${LINE}`, color: INK }}
              />
              {invoiceRefs.length > 0 && (
                <span className="mt-1 block text-[10px] leading-snug" style={{ color: FAINT }}>
                  This payment covers invoice{invoiceRefs.length > 1 ? "s" : ""}: {invoiceRefs.join(", ")}
                </span>
              )}
            </label>
          )}

          {faltaParaGuardar && (
            <p className="mt-3 rounded-lg px-3 py-2 text-[11.5px] font-bold leading-snug" style={{ background: "color-mix(in srgb, var(--n1-neg) 12%, transparent)", color: ERR }}>{faltaParaGuardar}</p>
          )}
          {aviso && aviso.tipo === "error" && (
            <p className="mt-3 rounded-lg px-3 py-2 text-[11.5px] font-bold leading-snug" style={{ background: "color-mix(in srgb, var(--n1-neg) 12%, transparent)", color: ERR }}>{aviso.texto}</p>
          )}
          <button
            type="button"
            onClick={guardar}
            disabled={leyendo}
            className="mt-3.5 min-h-[44px] w-full rounded-xl py-3.5 text-[14px] font-extrabold uppercase tracking-wide disabled:opacity-40"
            style={{ background: ACCENT, color: "var(--s0)" }}
          >
            Save {direccion === "gasto" ? "expense" : "income"}
          </button>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 px-1 text-center">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: FAINT }}>Income</p>
            <p className="font-barlow-condensed text-base font-bold" style={{ color: SUB }}>{money(totales.ingresos)}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: FAINT }}>Expenses</p>
            <p className="font-barlow-condensed text-base font-bold" style={{ color: SUB }}>{money(totales.gastos)}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: FAINT }}>Balance</p>
            <p className="font-barlow-condensed text-base font-bold" style={{ color: balance >= 0 ? SUB : ERR }}>{money(balance)}</p>
          </div>
        </div>

        <p className="mt-2 px-1 pb-4 text-center text-[10.5px] leading-snug" style={{ color: FAINT }}>
          Photo is sent to the server for AI reading. If it fails, fill fields manually —
          <strong style={{ color: "color-mix(in srgb, var(--ink) 65%, transparent)" }}> amounts are never invented</strong>.
        </p>
      </div>
    </div>
  )
}
