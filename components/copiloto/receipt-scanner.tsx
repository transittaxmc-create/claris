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
type Totales = { ingresos: number; gastos: number; presupuesto: number }

const money = (n: number) =>
  (n < 0 ? "-" : "") +
  "$" +
  Math.abs(Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function reducir(file: File, maxDim = 1600): Promise<{ image: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      const img = new Image()
      img.onload = () => {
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
        if (!ctx) {
          reject(new Error("Could not prepare image"))
          return
        }
        ctx.drawImage(img, 0, 0, width, height)
        resolve({ image: c.toDataURL("image/jpeg", 0.82), mimeType: "image/jpeg" })
      }
      img.onerror = () => reject(new Error("Could not read photo"))
      img.src = e.target?.result as string
    }
    reader.onerror = () => reject(new Error("Could not open file"))
    reader.readAsDataURL(file)
  })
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
  onClose,
  onSaveExpense,
  onSaveIncome,
  totales,
}: {
  /** Preselección de tipo de documento al abrir desde un register (factura/recibo). */
  initialDocTipo?: ExpenseDocType | ""
  /** Foto que llega del buzón (atajo de iOS): se escanea una sola vez al abrir. */
  initialFile?: File | null
  onClose: () => void
  onSaveExpense: (e: Expense) => void
  onSaveIncome: (e: { description: string; category: string; amount: number; date: string; notes?: string }) => void
  totales: Totales
}) {
  const [direccion, setDireccion] = useState<Direccion>("gasto")
  const [foto, setFoto] = useState<string | null>(null)
  const [leyendo, setLeyendo] = useState(false)
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error" | "info"; texto: string } | null>(null)
  const [confianza, setConfianza] = useState<number | null>(null)
  const [importe, setImporte] = useState("")
  const [comercio, setComercio] = useState("")
  const [categoria, setCategoria] = useState<string>(EXPENSE_CATEGORIES[0])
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
  const [newCategory, setNewCategory] = useState("")
  const cameraRef = useRef<HTMLInputElement>(null)
  const uploadRef = useRef<HTMLInputElement>(null)
  // Huella de la foto (para el anti-duplicado de recibos adjuntos).
  const fotoHashRef = useRef<string>("")
  // Datos crudos del archivo (para archivar PDFs de statements).
  const rawFileRef = useRef<{ dataUrl: string; mimeType: string } | null>(null)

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
    if ([...EXPENSE_CATEGORIES, ...customCategories].some((c) => c.toLowerCase() === name.toLowerCase())) {
      setCategoria(name)
      setNewCategory("")
      return
    }
    const next = [...customCategories, name]
    setCustomCategories(next)
    try {
      localStorage.setItem("claris_custom_categories", JSON.stringify(next))
    } catch {}
    setCategoria(name)
    setNewCategory("")
  }

  const balance = totales.ingresos - totales.gastos
  // El tipo se sugiere solo; si no hay sugerencia Miguel lo elige — nunca bloquea guardar.
  const listo = importe !== "" && Number(importe) > 0

  const escanear = useCallback(async (file: File) => {
    setLeyendo(true)
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
    setAviso({ tipo: "info", texto: isPdf ? "Processing PDF…" : "Processing image…" })
    try {
      let image: string
      let mimeType: string
      if (isPdf) {
        // PDF: leer como base64 y enviar directo (el API ya sabe tratar statements de bill)
        image = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result || ""))
          reader.onerror = () => reject(new Error("Could not read PDF"))
          reader.readAsDataURL(file)
        })
        mimeType = "application/pdf"
        rawFileRef.current = { dataUrl: image, mimeType }
        setFoto(null) // no preview de imagen para PDF
      } else {
        const reduced = await reducir(file)
        image = reduced.image
        mimeType = reduced.mimeType
        rawFileRef.current = { dataUrl: image, mimeType }
        setFoto(image)
      }
      fotoHashRef.current = ""
      if (!isPdf) {
        hashImage(image).then((h) => {
          fotoHashRef.current = h
        })
      }
      setDocTipo("")
      setAviso({ tipo: "info", texto: "Reading document with AI…" })
      // Reintento (Miguel, 2026-10-29): una caída de conexión o un 5xx
      // pasajero no debe tumbar el escaneo — se intenta hasta 2 veces.
      let res: Response | null = null
      let json: any = null
      for (let intento = 1; intento <= 2; intento++) {
        try {
          res = await fetch("/api/scan-receipt", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ image, mimeType, ...(isPdf ? { kind: "bill" } : {}) }),
          })
          json = await res.json().catch(() => null)
        } catch {
          res = null
          json = null
        }
        if (res && res.ok && json?.success) break
        if (res && res.status >= 400 && res.status < 500) break // error real: no reintentar
        if (intento < 2) setAviso({ tipo: "info", texto: "Connection dropped — retrying…" })
      }
      if (!res || !res.ok || !json?.success) throw new Error(json?.error || "Could not analyze document")
      const r = json.result || {}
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
      setAviso({ tipo: "ok", texto: "Document read. Review the data and save." })
    } catch (err) {
      setAviso({ tipo: "error", texto: String((err as Error)?.message || err) })
    } finally {
      setLeyendo(false)
    }
  }, [])

  // Foto del buzón (atajo de iOS): se procesa una sola vez, al montar.
  const initialFileHandled = useRef(false)
  useEffect(() => {
    if (initialFile && !initialFileHandled.current) {
      initialFileHandled.current = true
      escanear(initialFile)
    }
  }, [initialFile, escanear])

  function guardar() {
    if (!listo) return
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
    // Categoría: si quedó en "__new__" sin completar, usar la primera.
    const categoriaFinal = categoria === "__new__" ? EXPENSE_CATEGORIES[0] : categoria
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
      onSaveIncome({ description: nombre, category: categoriaFinal, amount: monto, date: fecha, notes: notas.trim() || undefined })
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
      onClose()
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
          if (f) escanear(f)
          e.target.value = ""
        }}
      />
      <input
        ref={uploadRef}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) escanear(f)
          e.target.value = ""
        }}
      />
      <header className="shrink-0 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]" style={{ background: NAVY }}>
        <div className="flex items-center gap-3">
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-[var(--ink)]/70 hover:bg-[color-mix(in_srgb,_var(--ink)_10%,_transparent)] hover:text-[var(--ink)]">
            <X className="size-5" />
          </button>
          <h1 className="flex-1 text-base font-bold text-white">Scan document</h1>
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
                  onClick={() => setDireccion(d)}
                  className="py-2.5 text-[13px] font-bold uppercase tracking-wide"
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

          <div className="mt-3.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              disabled={leyendo}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl py-3 text-[13px] font-bold disabled:opacity-60"
              style={{ background: SURFACE, color: INK }}
            >
              {leyendo ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
              TAKE PHOTO
            </button>
            <button
              type="button"
              onClick={() => uploadRef.current?.click()}
              disabled={leyendo}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl py-3 text-[13px] font-bold disabled:opacity-60"
              style={{ background: "transparent", border: `1px solid ${LINE}`, color: INK }}
            >
              {leyendo ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
              UPLOAD PHOTO
            </button>
          </div>
          <p className="mt-1.5 text-center text-[10.5px] leading-snug" style={{ color: FAINT }}>
            TAKE PHOTO opens the camera. UPLOAD PHOTO picks a photo, screenshot or PDF bill you already have.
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

          <div className="mt-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: SUB }}>Amount</p>
            <div className="mt-1 flex items-baseline gap-1 rounded-xl px-3 py-2" style={{ background: BG, border: `1px solid ${LINE}` }}>
              <span className="text-xl font-bold" style={{ color: SUB }}>$</span>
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
              <span style={{ color: FAINT }}>{verCategorias ? "▲" : "▼"}</span>
            </button>
            {verCategorias && (
              <div className="mt-1 overflow-hidden rounded-xl" style={{ border: `1px solid ${LINE}` }}>
                {[...EXPENSE_CATEGORIES, ...customCategories].map((c) => (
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
                  placeholder="New category name"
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

          <button
            type="button"
            onClick={guardar}
            disabled={!listo}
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
