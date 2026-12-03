"use client"

// DUAL REGISTER per account — one register per bank/card.
// Home: health strip + projected cash flow + account grid.
// Detail: that account's register. Flat navigation, editable rows.

import { useState, useMemo, useEffect, useCallback, useRef } from "react"
import { txApp } from "@/lib/app-lang"
import { RefreshCw, X } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  LEDGER_KEY,
  ETIQUETA_ORIGEN,
  etiquetaCombinada,
  marcarCobroBorrado,
  normalizarLibro,
  origenDe,
  sinSemillas,
} from "./cash-flow-store"
import {
  money,
  migrateCategory,
  resolveSplitsForSave,
  type CashFlowEntry,
  type CashFlowOrigin,
  type CashFlowSource,
  type CashFlowStatus,
  type CashFlowType,
} from "./types"
import { SplitEditor } from "./split-editor"
import {
  buildRegisters,
  accountBalance,
  accountIdFor,
  last4Of,
  esFondoPermitido,
  addManualAccount,
  deleteManualAccount,
  setManualBalance,
  setDueDay,
  upcomingDues,
  type RegisterAccount,
} from "./registers-store"
import {
  ACCOUNT_FLAGS_EVENT,
  clearOpenAccount,
  peekOpenAccount,
  resolveAccountFlags,
  setPrimaryAccount,
} from "./account-flags"
import { matchTransfers, looksLikeTransfer, type TransferReport } from "./transfer-matcher"
import { LiabilitiesEntryCard, LiabilitiesScreen } from "./liabilities-screen"
import { SHOTS_CHANGED_EVENT, loadShotTxs, pendingShotsSum } from "./screenshot-txs"
import { AI_CLASS_LAST_KEY, aiApuntesForFindings } from "./ai-daily-classification"
import {
  runReconciliationCheck,
  loadDecisions,
  saveDecision,
  RECON_LAST_AUTO_KEY,
  type ReconReport,
  type ReconFinding,
} from "./reconciliation-check"
import {
  RegistersHome,
  RegisterDetail,
  BankTxEdit,
  AddAccountModal,
  TransfersReport,
  type BankTx,
} from "./account-registers"
import { FINANCE_SYNCED_EVENT } from "./finance-sync"
import {
  fetchBankSnapshot,
  isFeedDownSnapshot,
  loadBankSnapshotCache,
  saveBankSnapshotCache,
  snapshotDateLabel,
} from "./bank-snapshot-cache"

interface CashFlowRegisterProps {
  startingActualBalance: number
  onUpdateStartingBalance?: (newBal: number) => void
  /** Escanear factura/recibo desde un register: abre el escáner AI de la app. */
  onOpenScanner?: (docTipo?: string) => void
}

interface SnapshotAccount {
  name?: string
  current_balance?: number
  institution?: string | null
}

interface AutoRecon {
  billId: string
  detail: string
  amount: number
  date: string
}

const RECON_KEY = "claris_autorecon_v1"

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function CashFlowRegister({
  startingActualBalance,
  onUpdateStartingBalance,
  onOpenScanner,
}: CashFlowRegisterProps) {
  const [entries, setEntries] = useState<CashFlowEntry[]>([])
  const [isLoaded, setIsLoaded] = useState(false)
  const [editingEntry, setEditingEntry] = useState<CashFlowEntry | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [viewingReceipt, setViewingReceipt] = useState<string | null>(null)
  const [bankTxEdit, setBankTxEdit] = useState<BankTx | null>(null)

  const [view, setView] = useState<
    { kind: "home" } | { kind: "account"; id: string } | { kind: "transfers" } | { kind: "liabilities" }
  >({ kind: "home" })
  const [showAddAccount, setShowAddAccount] = useState(false)
  const [autoRecon, setAutoRecon] = useState<AutoRecon[]>(() =>
    typeof window === "undefined" ? [] : loadJson<AutoRecon[]>(RECON_KEY, []),
  )

  const [bankAccounts, setBankAccounts] = useState<SnapshotAccount[]>([])
  const [bankTxs, setBankTxs] = useState<BankTx[]>([])
  const [bankTotal, setBankTotal] = useState<number | null>(null)
  const [bankLoading, setBankLoading] = useState(false)
  const [bankError, setBankError] = useState(false)
  // El POST del botón SYNC no fue aceptado (401/403/503/502): el fallo
  // se VE en un aviso propio — los datos pintados no son una bajada nueva.
  const [syncRequestFailed, setSyncRequestFailed] = useState(false)
  const [bankUpdatedAt, setBankUpdatedAt] = useState<string | null>(null)
  // Feed caído pintando la última copia buena: fecha de esos datos.
  const [bankStaleFrom, setBankStaleFrom] = useState<string | null>(null)
  // La primera lectura del banco ya terminó (bien o mal): recién ahí se
  // puede juzgar si un pedido de abrir cuenta es imposible de cumplir.
  const [bankSettled, setBankSettled] = useState(false)
  // Pedido de abrir una cuenta que no se pudo cumplir: aviso visible.
  const [openMiss, setOpenMiss] = useState(false)

  // Reconciliación diaria: reporte + aprobación de Miguel. Nada se aplica solo.
  const [reconReport, setReconReport] = useState<ReconReport | null>(null)
  const [reconLoading, setReconLoading] = useState(false)
  const reconAutoRan = useRef(false)

  const fetchBank = useCallback(async () => {
    setBankLoading(true)
    setBankError(false)
    try {
      // Con timeout (nunca cuelga) y distinguiendo "feed caído" de "sin
      // cuentas": la ruta avisa feedDown cuando todas sus fuentes fallan.
      const j = await fetchBankSnapshot(15000)
      if (isFeedDownSnapshot(j)) throw new Error("bank feed down")
      setBankTotal(typeof j.total_balance === "number" ? j.total_balance : null)
      setBankAccounts(Array.isArray(j.accounts) ? j.accounts : [])
      setBankTxs(Array.isArray(j.transactions) ? j.transactions : [])
      setBankUpdatedAt(typeof j.as_of === "string" ? j.as_of : new Date().toISOString())
      setBankStaleFrom(null)
      // Esta es la última copia BUENA: queda guardada en el teléfono.
      saveBankSnapshotCache(j)
    } catch {
      // Feed caído: pintar la última copia buena, marcada con su fecha,
      // en vez de dejar las cuentas del banco fuera de toda lista
      // (Miguel, 2026-11-28: la lista "trabada" era este 500).
      const cache = loadBankSnapshotCache()
      if (cache) {
        setBankTotal(cache.total_balance)
        setBankAccounts(cache.accounts as SnapshotAccount[])
        setBankTxs(cache.transactions as BankTx[])
        setBankUpdatedAt(cache.as_of || cache.savedAt)
        setBankStaleFrom(cache.as_of || cache.savedAt)
      }
      setBankError(true)
    } finally {
      setBankLoading(false)
      setBankSettled(true)
    }
  }, [])

  // Solicita una descarga REAL de Plaid, no solo una lectura de Supabase.
  // Evita duplicar solicitudes si iOS dispara varios eventos al volver al frente.
  const lastPlaidRequestAt = useRef(0)
  const requestPlaidSync = useCallback(async (force = false) => {
    const now = Date.now()
    if (!force && now - lastPlaidRequestAt.current < 90_000) return false
    lastPlaidRequestAt.current = now
    try {
      const r = await fetch("/api/bank/sync-request", {
        method: "POST",
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      })
      if (!r.ok) throw new Error("Plaid sync request failed")
      return true
    } catch {
      lastPlaidRequestAt.current = 0
      return false
    }
  }, [])

  // SYNC manual: solicita Plaid, consulta enseguida y vuelve a consultar
  // cuando el worker normalmente ya habrá procesado la solicitud.
  // Si el POST no confirma (requestPlaidSync devuelve false), el fallo
  // queda VISIBLE y no se pollea el snapshot como si la bajada viniera
  // en camino: sin marca aceptada no hay bajada nueva que esperar.
  const syncNow = useCallback(async () => {
    const requested = await requestPlaidSync(true)
    setSyncRequestFailed(!requested)
    await fetchBank()
    if (requested) {
      window.setTimeout(() => void fetchBank(), 25000)
      window.setTimeout(() => void fetchBank(), 60000)
    }
  }, [fetchBank, requestPlaidSync])

  useEffect(() => {
    // Cada apertura/recarga y cada regreso a primer plano solicita una bajada
    // fresca. Si iOS suspende la app, al volver se dispara visibilitychange.
    void requestPlaidSync()
    void fetchBank()
    const refresh = window.setInterval(fetchBank, 5 * 60 * 1000)
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void requestPlaidSync()
        void fetchBank()
        window.setTimeout(() => void fetchBank(), 25000)
      }
    }
    document.addEventListener("visibilitychange", onVisible)
    window.addEventListener("pageshow", onVisible)
    return () => {
      window.clearInterval(refresh)
      document.removeEventListener("visibilitychange", onVisible)
      window.removeEventListener("pageshow", onVisible)
    }
  }, [fetchBank, requestPlaidSync])

  const loadLedger = useCallback(() => {
    try {
      const raw = localStorage.getItem(LEDGER_KEY)
      const parsed = raw ? JSON.parse(raw) : []
      const lista: CashFlowEntry[] = Array.isArray(parsed) ? parsed : []
      const sinSem = sinSemillas(lista)
      // Etiquetas viejas ("Recibo escaneado") → origen + tipo por separado.
      const { lista: limpio, cambio } = normalizarLibro(sinSem)
      // Migración a inglés (2026-10-18): normalizar categorías viejas.
      let migro = false
      for (const e of limpio) {
        const c = (e as any)?.category
        if (typeof c === "string") {
          const m = migrateCategory(c)
          if (m !== c) {
            ;(e as any).category = m
            migro = true
          }
        }
      }
      setEntries(limpio)
      if (cambio || migro || sinSem.length !== lista.length) {
        try {
          localStorage.setItem(LEDGER_KEY, JSON.stringify(limpio))
        } catch {}
      }
    } catch {
      setEntries([])
    }
    setIsLoaded(true)
  }, [])

  useEffect(() => {
    loadLedger()
  }, [loadLedger])

  // Sync con Supabase trajo cambios de otro teléfono: releer libro, cuentas y
  // otros fondos (registers se recalcula porque depende de `entries`).
  useEffect(() => {
    const onSynced = () => {
      loadLedger()
    }
    window.addEventListener(FINANCE_SYNCED_EVENT, onSynced)
    return () => window.removeEventListener(FINANCE_SYNCED_EVENT, onSynced)
  }, [loadLedger])

  const saveEntries = (next: CashFlowEntry[]) => {
    setEntries(next)
    try {
      localStorage.setItem(LEDGER_KEY, JSON.stringify(next))
    } catch {}
  }

  const registers = useMemo(
    () => buildRegisters(bankAccounts as any),
    [bankAccounts, showAddAccount, entries],
  )

  // Switches de cuentas (Miguel, 2026-11-13): cuáles cuentas están ACTIVAS
  // (aparecen en MONEY y cuentan en Proyecciones) y cuál es la PRIMARIA
  // viven en las banderas de account-flags.ts, que él mueve en
  // DATA → ACCOUNTS. Aquí solo se leen.
  const [flagsTick, setFlagsTick] = useState(0)
  useEffect(() => {
    const onFlags = () => setFlagsTick((t) => t + 1)
    window.addEventListener(ACCOUNT_FLAGS_EVENT, onFlags)
    window.addEventListener("storage", onFlags)
    return () => {
      window.removeEventListener(ACCOUNT_FLAGS_EVENT, onFlags)
      window.removeEventListener("storage", onFlags)
    }
  }, [])
  const accountFlags = useMemo(
    () => resolveAccountFlags(registers),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [registers, flagsTick],
  )
  /** Fondos que suman a la proyección además de la primaria: las cuentas
   *  activas. Es lo que antes era "otros fondos", ahora mandado por los
   *  switches — la matemática de startingBalance no cambia. */
  const forecastFunds = useMemo(
    () => accountFlags.activeIds.filter((id) => id !== accountFlags.primaryId),
    [accountFlags],
  )

  // Pedido de abrir un register desde DATA → ACCOUNTS: se consume cuando
  // la cuenta ya existe en la lista (el snapshot pudo tardar más). Si la
  // primera lectura del banco ya terminó y la cuenta NO está (vino del
  // feed y el feed está caído, sin copia que la traiga), el toque NUNCA
  // muere en silencio: se avisa en pantalla y el pedido se limpia
  // (Miguel, 2026-11-28 — antes el toque no hacía nada y la lista se
  // sentía "trabada").
  useEffect(() => {
    const openId = peekOpenAccount()
    if (!openId) return
    if (registers.some((r) => r.id === openId)) {
      clearOpenAccount()
      setOpenMiss(false)
      setView({ kind: "account", id: openId })
    } else if (bankSettled) {
      clearOpenAccount()
      setOpenMiss(true)
    }
  }, [registers, bankSettled])

  // Plan B (Miguel, 2026-10-25): el balance de cada cuenta del banco se
  // CALCULA — Plaid + los provisionales de screenshot que Plaid aún no
  // trae. Nada se teclea: el número sale de sumar los movimientos, y es
  // el mismo balance que alimenta MONEY, el register y el SALDO INICIAL
  // de Proyecciones. Cuando Plaid baja el real, el provisional sale y el
  // total no se mueve (continuidad al centavo).
  const [shotsTick, setShotsTick] = useState(0)
  useEffect(() => {
    const onShots = () => setShotsTick((t) => t + 1)
    window.addEventListener(SHOTS_CHANGED_EVENT, onShots)
    return () => window.removeEventListener(SHOTS_CHANGED_EVENT, onShots)
  }, [])

  const balances = useMemo(() => {
    const out: Record<string, number | null> = {}
    const allShots = loadShotTxs()
    for (const r of registers) {
      let b = accountBalance(r, bankAccounts as any)
      if (b != null && allShots.length > 0) {
        if (r.source !== "manual") {
          const exact = bankTxs.filter((t) => accountIdFor(String(t.bank_account || "")) === r.id)
          const txs =
            exact.length > 0
              ? exact
              : bankTxs.filter((t) => last4Of(String(t.bank_account || "")) === last4Of(r.name))
          const adj = pendingShotsSum(allShots, r.id, txs)
          if (adj) b = Math.round((b + adj) * 100) / 100
        } else {
          // Cuentas manuales con escáner (Lyft): el balance se CALCULA
          // igual — base manual + movimientos escaneados. Sin feed, ningún
          // escaneado se reemplaza: todos siguen vigentes.
          const adj = pendingShotsSum(allShots, r.id, [])
          if (adj) b = Math.round((b + adj) * 100) / 100
        }
      }
      out[r.id] = b
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registers, bankAccounts, bankTxs, shotsTick])

  // Vencimientos que entran a la proyección: SOLO de cuentas activas —
  // una cuenta apagada no aporta ni su balance ni sus pagos proyectados.
  const dues = useMemo(
    () => upcomingDues(registers).filter((d) => accountFlags.activeIds.includes(d.accountId)),
    [registers, accountFlags],
  )

  const transferReport: TransferReport = useMemo(() => {
    const txs = bankTxs.map((t) => ({
      date: t.date,
      bank_account: t.bank_account,
      detail: t.detail,
      amount: t.amount,
    }))
    return matchTransfers(txs)
  }, [bankTxs])

  // Chequeo de reconciliación: por cuenta, en orden. Solo genera el reporte;
  // cada hallazgo se aplica únicamente cuando Miguel lo aprueba.
  const runRecon = useCallback(() => {
    setReconLoading(true)
    try {
      const report = runReconciliationCheck({
        registers: registers.map((r) => ({
          id: r.id,
          name: r.name,
          kind: r.kind,
          source: r.source,
          isMain: r.isMain,
        })),
        balances,
        entries: entries.map((e) => ({
          id: e.id,
          date: String(e.date || "").slice(0, 10),
          description: e.description || e.category || "",
          amount: Number(e.amount) || 0,
          type: e.type,
          status: e.status,
          accountId: (e as CashFlowEntry & { accountId?: string }).accountId,
        })),
        bankTxs: bankTxs.map((t) => ({
          date: String(t.date || "").slice(0, 10),
          bank_account: String(t.bank_account || ""),
          detail: String(t.detail || ""),
          amount: Number(t.amount) || 0,
          daily_balance:
            t.daily_balance !== null && t.daily_balance !== undefined && Number.isFinite(Number(t.daily_balance))
              ? Number(t.daily_balance)
              : null,
        })),
        transfers: transferReport,
        bankOk: !bankError && bankAccounts.length > 0,
        decisions: loadDecisions(),
      })
      setReconReport(report)
      try {
        localStorage.setItem(RECON_LAST_AUTO_KEY, new Date().toISOString().slice(0, 10))
      } catch {}
    } finally {
      setReconLoading(false)
    }
  }, [registers, balances, bankTxs, bankError, bankAccounts.length, entries, transferReport])

  // Automático una vez al día, después del sync del banco. Si no hay datos
  // del banco, el reporte lo dice en voz alta (nunca un falso "todo bien").
  useEffect(() => {
    if (reconAutoRan.current || bankLoading || !isLoaded) return
    reconAutoRan.current = true
    runRecon()
  }, [bankLoading, isLoaded, runRecon])

  // AI · CLASIFICACIÓN DIARIA — una vez al día, con el banco y el libro listos:
  // la AI toma los movimientos "sin clasificar" del chequeo y crea los apuntes
  // YA categorizados (reglas + lo aprendido). Miguel solo revisa en REPORTES.
  const aiDailyRan = useRef(false)
  useEffect(() => {
    if (aiDailyRan.current || bankLoading || !isLoaded || !reconReport) return
    aiDailyRan.current = true
    if (!reconReport.ok) return
    const today = new Date().toISOString().slice(0, 10)
    let last = ""
    try {
      last = localStorage.getItem(AI_CLASS_LAST_KEY) || ""
    } catch {}
    if (last === today) return
    const nuevos = aiApuntesForFindings(reconReport.accounts.flatMap((a) => a.findings))
    if (nuevos.length > 0) {
      setEntries((prev) => {
        const next = [...nuevos, ...prev]
        try {
          localStorage.setItem(LEDGER_KEY, JSON.stringify(next))
        } catch {}
        return next
      })
    }
    try {
      localStorage.setItem(AI_CLASS_LAST_KEY, today)
    } catch {}
  }, [bankLoading, isLoaded, reconReport])

  const dropFinding = useCallback((key: string) => {
    setReconReport((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        accounts: prev.accounts.map((a) => ({
          ...a,
          findings: a.findings.filter((f) => f.key !== key),
        })),
      }
    })
  }, [])

  // Aprobaciones con updates funcionales: seguro en "Aprobar todo" y clics rápidos.
  const handleApproveFinding = useCallback(
    (f: ReconFinding) => {
      saveDecision(f.key, "a")
      const act = f.proposedAction
      if (act.kind === "eliminar-duplicado" && act.entryId) {
        const delId = act.entryId
        setEntries((prev) => {
          const next = prev.filter((e) => e.id !== delId)
          try {
            localStorage.setItem(LEDGER_KEY, JSON.stringify(next))
          } catch {}
          return next
        })
      } else if (act.kind === "crear-apunte" && f.bankTx) {
        const amt = Number(f.bankTx.amount) || 0
        // Regla de transfers JAMAS inflan ingresos: si el movimiento tiene
        // pinta de transferencia interna (Zelle, transfer, wire...) se crea
        // con origen "transfer" y etiqueta "Internal transfer", no como un
        // ingreso bancario mas. El mismo dolar movido no es ingreso nuevo.
        const esTransfer = looksLikeTransfer(String(f.bankTx.detail || ""))
        const nuevo = {
          id: `bank-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
          date: f.bankTx.date,
          description: f.bankTx.detail,
          amount: Math.abs(amt),
          type: amt < 0 ? "expense" : "income",
          status: "actual",
          source: "bank",
          origin: esTransfer ? "transfer" : "bank",
          sourceLabel: esTransfer ? "Internal transfer" : "Bank",
          category: "",
          notes: "",
          accountId: f.accountId,
        } as CashFlowEntry
        setEntries((prev) => {
          const next = [nuevo, ...prev]
          try {
            localStorage.setItem(LEDGER_KEY, JSON.stringify(next))
          } catch {}
          return next
        })
      }
      dropFinding(f.key)
    },
    [dropFinding],
  )

  const handleRejectFinding = useCallback(
    (f: ReconFinding) => {
      saveDecision(f.key, "r")
      dropFinding(f.key)
    },
    [dropFinding],
  )

  const handleEditFinding = useCallback(
    (f: ReconFinding) => {
      if (f.entryId) {
        const e = entries.find((x) => x.id === f.entryId)
        if (e) {
          setEditingEntry(e)
          setIsModalOpen(true)
          return
        }
      }
      if (f.bankTx) {
        const amt = Number(f.bankTx.amount) || 0
        setEditingEntry({
          id: `tmp-${Date.now()}`,
          date: f.bankTx.date,
          description: f.bankTx.detail,
          amount: Math.abs(amt),
          type: amt < 0 ? "expense" : "income",
          status: "actual",
          source: "bank",
          origin: "bank",
          sourceLabel: "Bank",
          category: "",
          notes: "",
          accountId: f.accountId,
        } as CashFlowEntry)
        setIsModalOpen(true)
      }
    },
    [entries],
  )

  const handleApproveAllFindings = useCallback(() => {
    const all = (reconReport?.accounts || []).flatMap((a) => a.findings)
    for (const f of all) handleApproveFinding(f)
  }, [reconReport, handleApproveFinding])

  const handleOpenAddModal = (type: CashFlowType, status: CashFlowStatus, dateIso?: string) => {
    const iso =
      dateIso ||
      (() => {
        const today = new Date()
        return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`
      })()
    setEditingEntry({
      id: `tmp-${Date.now()}`,
      date: iso,
      description: "",
      amount: 0,
      type,
      status,
      source: status === "projected" ? "projection" : "manual",
      origin: "manual",
      sourceLabel: etiquetaCombinada(
        "manual",
        type === "expense" ? (status === "projected" ? "factura" : "recibo") : null,
      ),
      category: "",
      notes: "",
    } as CashFlowEntry)
    setIsModalOpen(true)
  }

  const handleDelete = (id: string) => {
    if (!window.confirm("Delete this entry?")) return
    // Lápida (2026-11-15): si era un cobro de Earnings, que el auto no lo
    // regenere; solo el botón "Update receivables → Money" lo trae de vuelta.
    if (String(id).startsWith("claris:cobro:")) marcarCobroBorrado(id)
    saveEntries(entries.filter((e) => e.id !== id))
  }

  // Proyectado → "Sí, pagado": la factura/ingreso pasa a real con la fecha del
  // banco. Funcional para no pisar cambios recientes del estado.
  const handleMarkPaid = useCallback((entry: CashFlowEntry, paidDate: string) => {
    setEntries((prev) => {
      const next = prev.map((e) =>
        e.id === entry.id
          ? { ...e, status: "actual" as CashFlowStatus, date: paidDate || e.date, isManuallyEdited: true }
          : e,
      )
      try {
        localStorage.setItem(LEDGER_KEY, JSON.stringify(next))
      } catch {}
      return next
    })
  }, [])

  // Match confirmado con ajuste: marca el original como pagado y crea un
  // asiento de ajuste por la diferencia (ej. fee de plataforma). El día
  // queda cuadrado: proyectado = banco + ajuste.
  const handleConfirmWithAdjustment = useCallback(
    (entry: CashFlowEntry, paidDate: string, adjustmentAmount: number, reason: string) => {
      const diff = Math.round(Number(adjustmentAmount || 0) * 100) / 100
      if (Math.abs(diff) < 0.011) {
        handleMarkPaid(entry, paidDate)
        return
      }
      const now = new Date().toISOString()
      const adj: CashFlowEntry = {
        id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `adj-${Date.now()}`,
        date: paidDate || entry.date,
        description: `Adjustment: ${reason}`,
        source: "manual",
        sourceLabel: "Match adjustment",
        type: diff < 0 ? "expense" : "income",
        status: "actual",
        amount: Math.abs(diff),
        category: /fee/i.test(reason) ? "Bank fees" : "Adjustment",
        notes: `Balances "${entry.description || "entry"}": bank vs projected diff ${diff < 0 ? "-" : "+"}$${Math.abs(diff).toFixed(2)}`,
        createdAt: now,
        isManuallyEdited: true,
      }
      setEntries((prev) => {
        const next = prev.map((e) =>
          e.id === entry.id
            ? { ...e, status: "actual" as CashFlowStatus, date: paidDate || e.date, isManuallyEdited: true }
            : e,
        )
        next.unshift(adj)
        try {
          localStorage.setItem(LEDGER_KEY, JSON.stringify(next))
        } catch {}
        return next
      })
    },
    [handleMarkPaid],
  )

  const handleSaveEntry = (finalEntry: CashFlowEntry) => {
    const exists = entries.some((e) => e.id === finalEntry.id)
    saveEntries(exists ? entries.map((e) => (e.id === finalEntry.id ? finalEntry : e)) : [finalEntry, ...entries])
    setIsModalOpen(false)
    setEditingEntry(null)
  }

  // Edición inline desde el registro proyectado (monto/fecha): guarda en el libro.
  const handlePatchEntry = useCallback(
    (id: string, patch: Partial<CashFlowEntry>) => {
      setEntries((prev) => {
        const next = prev.map((e) => (e.id === id ? { ...e, ...patch, isManuallyEdited: true } : e))
        try {
          localStorage.setItem(LEDGER_KEY, JSON.stringify(next))
        } catch {}
        return next
      })
    },
    [],
  )

  const handleAddAccount = (input: {
    name: string
    kind: "bank" | "card"
    limit?: number | null
    dueDay?: number | null
    balance?: number | null
  }) => {
    addManualAccount(input as any)
    setShowAddAccount(false)
    setBankAccounts((prev) => [...prev])
  }

  const entriesForAccount = useCallback(
    (reg: RegisterAccount): CashFlowEntry[] =>
      entries.filter((e) => {
        const aid = (e as CashFlowEntry & { accountId?: string }).accountId
        if (aid) return aid === reg.id
        return reg.isMain
      }),
    [entries],
  )

  const txsForAccount = useCallback(
    (reg: RegisterAccount): BankTx[] => {
      // 1. Match exacto por ID
      const exact = bankTxs.filter((t) => accountIdFor(String(t.bank_account || "")) === reg.id)
      if (exact.length > 0) return exact
      // 2. Fallback por últimos 4 dígitos (Plaid cambia nombres)
      const want4 = last4Of(reg.name)
      if (want4) {
        return bankTxs.filter((t) => last4Of(String(t.bank_account || "")) === want4)
      }
      return exact
    },
    [bankTxs],
  )

  if (!isLoaded) {
    return (
      <div className="flex items-center justify-center py-12 text-sm text-[var(--ink)]/40">Loading ledger…</div>
    )
  }

  const activeAccount = view.kind === "account" ? registers.find((r) => r.id === view.id) || null : null

  return (
    <div
      className="flex w-full flex-col overflow-x-hidden px-4 font-barlow"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      {/* Feed del banco (diseño MONEY): estado en vivo + sincronizar. */}
      <div className="sticky top-0 z-20 border-b border-[var(--s-neutral)] bg-[var(--bg-app)]/95 px-3 py-1.5 backdrop-blur-md">
        <div className="flex items-center justify-center gap-2 px-1 text-[10px] font-bold text-[var(--ink)]/60">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={cn(
                "inline-block size-2 rounded-full",
                bankError ? "bg-[var(--n1-neg)]" : bankLoading ? "animate-pulse bg-[var(--n1-warn)]" : "bg-[var(--n1-pos-2)]",
              )}
            />
            <span className="tracking-wider text-[var(--n1-v-0a7cff)]">PLAID</span>
            <span className="text-[var(--ink)]">Bank feed</span>
          </span>
          <span
            className={cn(
              "rounded border px-2 py-1 text-xs",
              bankError
                ? "border-[var(--n1-neg)] bg-transparent text-[var(--n1-neg)]"
                : "border-emerald-800 bg-emerald-950 text-emerald-300",
            )}
          >
            {bankError ? "OFFLINE" : "LIVE"}
          </span>
          <button
            type="button"
            onClick={syncNow}
            disabled={bankLoading}
            title={bankUpdatedAt ? `Bank synced ${bankUpdatedAt}` : "Sync bank"}
            className="flex h-11 items-center rounded border border-[var(--s-neutral)] bg-[var(--s1)] px-2 text-xs font-bold text-[var(--ink)] active:scale-95 disabled:opacity-50"
          >
            <span className="inline-flex items-center gap-1">
              <RefreshCw className={cn("size-2.5", bankLoading && "animate-spin")} />
              {bankLoading ? "SYNCING" : bankError ? "RETRY" : "SYNC"}
            </span>
          </button>
        </div>
      </div>

      {bankStaleFrom && (
        <p className="mx-2 mt-2 rounded-lg border border-[var(--n1-neg)] bg-transparent px-2.5 py-1.5 text-[10px] font-semibold leading-tight text-[var(--n1-neg)]">
          Showing last bank data from {snapshotDateLabel(bankStaleFrom)} — bank feed is down.
        </p>
      )}

      {syncRequestFailed && (
        <div className="mx-2 mt-2 flex items-start gap-2 rounded-lg border border-[var(--n1-neg)] bg-transparent px-2.5 py-1.5">
          <p className="flex-1 text-[10px] font-semibold leading-tight text-[var(--n1-neg)]">
            The sync request was not accepted, so the bank data below was not refreshed. Tap SYNC
            to try again.
          </p>
          <button
            type="button"
            onClick={() => setSyncRequestFailed(false)}
            aria-label="Dismiss"
            className="shrink-0 rounded p-0.5 text-[var(--n1-neg)] active:scale-90"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {openMiss && (
        <div className="mx-2 mt-2 flex items-start gap-2 rounded-lg border border-[var(--n1-neg)] bg-transparent px-2.5 py-1.5">
          <p className="flex-1 text-[10px] font-semibold leading-tight text-[var(--n1-neg)]">
            That account comes from the bank and the bank feed is down right now — it can&apos;t be
            opened until the feed returns.
          </p>
          <button
            type="button"
            onClick={() => setOpenMiss(false)}
            aria-label="Dismiss"
            className="shrink-0 rounded p-0.5 text-[var(--n1-neg)] active:scale-90"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      <div className="mt-2">
        {view.kind === "home" && (
          <RegistersHome
            registers={registers}
            balances={balances}
            onOpenScanner={onOpenScanner}
            bankTxs={bankTxs}
            bankOk={!bankError && bankAccounts.length > 0}
            onSyncBank={fetchBank}
            otherFunds={forecastFunds}
            activeIds={accountFlags.activeIds}
            onMarkPaid={handleMarkPaid}
            onConfirmWithAdjustment={handleConfirmWithAdjustment}
            dues={dues}
            pairCount={transferReport.pairs.length}
            looseCount={transferReport.unmatchedOut.length + transferReport.unmatchedIn.length}
            entries={entries}
            reconReport={reconReport}
            reconLoading={reconLoading}
            onRunRecon={runRecon}
            onApproveFinding={handleApproveFinding}
            onRejectFinding={handleRejectFinding}
            onEditFinding={handleEditFinding}
            onApproveAllFindings={handleApproveAllFindings}
            onEditEntry={(e) => {
              setEditingEntry(e)
              setIsModalOpen(true)
            }}
            onPatchEntry={handlePatchEntry}
            onAddEntry={(dateIso) => handleOpenAddModal("expense", "projected", dateIso)}
            onOpenAccount={(id) => setView({ kind: "account", id })}
            onSaveManualBalance={(id, v) => {
              setManualBalance(id, v)
              setBankAccounts((prev) => [...prev])
            }}
            onAddAccount={() => setShowAddAccount(true)}
            onOpenTransfers={() => setView({ kind: "transfers" })}
          />
        )}

        {view.kind === "home" && (
          <div className="mt-3 px-2">
            <LiabilitiesEntryCard onOpen={() => setView({ kind: "liabilities" })} />
          </div>
        )}

        {view.kind === "liabilities" && (
          <LiabilitiesScreen bankTxs={bankTxs} onBack={() => setView({ kind: "home" })} />
        )}

        {view.kind === "account" && activeAccount && bankTxEdit && (
          <BankTxEdit
            tx={bankTxEdit}
            onBack={() => setBankTxEdit(null)}
            onSaved={() => {
              setBankTxEdit(null)
              fetchBank()
            }}
          />
        )}

        {view.kind === "account" && activeAccount && !bankTxEdit && (
          <RegisterDetail
            account={activeAccount}
            balance={balances[activeAccount.id] ?? null}
            bankTxs={txsForAccount(activeAccount)}
            allBankTxs={bankTxs}
            accountNames={Object.fromEntries(registers.map((r) => [r.id, r.name]))}
            entries={entriesForAccount(activeAccount)}
            otherFunds={
              activeAccount.isMain
                ? (() => {
                    // Candidatas históricas a fondos de proyección. Si hay
                    // duplicados por nombre, se muestra el vivo (mayor
                    // |balance|). "checked" = la cuenta está ACTIVA en los
                    // switches de DATA → ACCOUNTS (ahí se manda ahora).
                    const cands = registers.filter(
                      (r) => r.id !== activeAccount.id && r.kind === "bank" && esFondoPermitido(r),
                    )
                    const byBase = new Map<string, typeof cands>()
                    for (const r of cands) {
                      const nm = r.name || ""
                      const base = /lyft/i.test(nm)
                        ? "lyft"
                        : /uber/i.test(nm)
                          ? "uber"
                          : /branch/i.test(nm)
                            ? "branch"
                            : /paypal/i.test(nm)
                              ? "paypal"
                              : r.id
                      byBase.set(base, [...(byBase.get(base) ?? []), r])
                    }
                    const picked: typeof cands = []
                    for (const arr of byBase.values()) {
                      const sorted = [...arr].sort(
                        (a, b) => Math.abs(balances[b.id] ?? 0) - Math.abs(balances[a.id] ?? 0),
                      )
                      if (sorted[0]) picked.push(sorted[0])
                    }
                    return picked.map((r) => ({
                      reg: r,
                      balance: balances[r.id] ?? null,
                      checked: forecastFunds.includes(r.id),
                    }))
                  })()
                : []
            }
            onOpenScanner={onOpenScanner ? () => onOpenScanner() : undefined}
            onBack={() => setView({ kind: "home" })}
            onAddBill={() => handleOpenAddModal("expense", "projected")}
            onAddPost={() => handleOpenAddModal("expense", "actual")}
            onAddAdjust={() => {
              // El ajuste de balance se hace AHORA como una entrada del register:
              // una apunte con propósito de balancear (no hay pantalla de ajuste).
              const today = new Date()
              const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`
              setEditingEntry({
                id: `tmp-adj-${Date.now()}`,
                date: iso,
                description: "Balance adjustment",
                amount: 0,
                type: "income",
                status: "actual",
                source: "manual",
                origin: "manual",
                sourceLabel: txApp("Adjustment"),
                category: txApp("Adjustment"),
                notes: "Entry to balance the register",
                accountId: activeAccount.id,
              } as CashFlowEntry)
              setIsModalOpen(true)
            }}
            onEditBankTx={(t) => setBankTxEdit(t)}
            onEditEntry={(e) => {
              setEditingEntry(e)
              setIsModalOpen(true)
            }}
            onDeleteEntry={handleDelete}
            onSetDocKind={(id, kind) => {
              saveEntries(
                entries.map((e) => {
                  if (e.id !== id) return e
                  const origin = origenDe(e)
                  if (kind === "bill") {
                    return {
                      ...e,
                      status: "projected" as CashFlowStatus,
                      source: "projection" as CashFlowSource,
                      origin,
                      sourceLabel: etiquetaCombinada(origin, "factura"),
                      isManuallyEdited: true,
                    }
                  }
                  return {
                    ...e,
                    status: "actual" as CashFlowStatus,
                    source: "receipt" as CashFlowSource,
                    origin,
                    sourceLabel: etiquetaCombinada(origin, "recibo"),
                    isManuallyEdited: true,
                  }
                }),
              )
            }}
            onInlineAmount={(id, raw) => {
              const n = parseFloat(raw)
              if (!Number.isFinite(n)) return
              saveEntries(entries.map((e) => (e.id === id ? { ...e, amount: n } : e)))
            }}
            onSetMain={(id) => {
              // La ★ vive en las banderas (DATA → ACCOUNTS): moverla aquí
              // es el mismo ajuste, y buildRegisters la lee de ahí.
              setPrimaryAccount(id, registers)
              setBankAccounts((prev) => [...prev])
            }}
            onSaveDueDay={(id, day) => {
              setDueDay(id, day)
              setBankAccounts((prev) => [...prev])
            }}
            onSaveManualBalance={(id, v) => {
              setManualBalance(id, v)
              setBankAccounts((prev) => [...prev])
            }}
            onDeleteManual={(id) => {
              deleteManualAccount(id)
              setBankAccounts((prev) => [...prev])
              setView({ kind: "home" })
            }}
          />
        )}

        {view.kind === "transfers" && (
          <TransfersReport report={transferReport} onBack={() => setView({ kind: "home" })} />
        )}
      </div>

      {showAddAccount && (
        <AddAccountModal onClose={() => setShowAddAccount(false)} onSave={handleAddAccount} />
      )}

      {isModalOpen && editingEntry && (
        <EntryModal
          editingEntry={editingEntry}
          setEditingEntry={setEditingEntry}
          entries={entries}
          onSave={handleSaveEntry}
          onClose={() => {
            setIsModalOpen(false)
            setEditingEntry(null)
          }}
        />
      )}

      {viewingReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setViewingReceipt(null)}
        >
          <img src={viewingReceipt} alt="Receipt" className="max-h-[80vh] w-full object-contain" />
        </div>
      )}
    </div>
  )
}

export function EntryModal(props: {
  editingEntry: CashFlowEntry
  setEditingEntry: (e: CashFlowEntry) => void
  entries: CashFlowEntry[]
  onSave: (e: CashFlowEntry) => void
  onClose: () => void
}) {
  const { editingEntry, setEditingEntry, entries, onSave, onClose } = props
  const [splitError, setSplitError] = useState("")
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center" onClick={onClose}>
      <div
        className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-neutral-700 bg-[var(--s1)] p-4 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="font-barlow-condensed text-sm font-extrabold text-white">
          {entries.some((e) => e.id === editingEntry.id) ? "Edit entry" : "New entry"}
        </h3>
        <p className="mb-3 text-[10px] text-[var(--ink)]/40">All fields editable · corrections always allowed</p>
        <div className="space-y-3">
          <div>
            <label className="text-[10px] font-bold uppercase text-[var(--ink)]/60">Description</label>
            <input
              type="text"
              value={editingEntry.description || ""}
              onChange={(e) => setEditingEntry({ ...editingEntry, description: e.target.value })}
              className="mt-1 w-full rounded-xl border border-[var(--n1-border)] bg-[var(--s1)] px-3 py-2.5 text-sm text-white outline-none focus:border-[var(--yellow)]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-bold uppercase text-[var(--ink)]/60">Amount</label>
              <input
                type="number"
                inputMode="decimal"
                value={editingEntry.amount || ""}
                onChange={(e) =>
                  setEditingEntry({ ...editingEntry, amount: parseFloat(e.target.value) || 0 })
                }
                className="mt-1 w-full rounded-xl border border-[var(--n1-border)] bg-[var(--s1)] px-3 py-2.5 text-sm text-white outline-none focus:border-[var(--yellow)]"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-[var(--ink)]/60">Date</label>
              <input
                type="date"
                value={(editingEntry.date || "").slice(0, 10)}
                onChange={(e) => setEditingEntry({ ...editingEntry, date: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[var(--n1-border)] bg-[var(--s1)] px-3 py-2.5 text-sm text-white outline-none [color-scheme:dark] focus:border-[var(--yellow)]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-bold uppercase text-[var(--ink)]/60">Type</label>
              <select
                value={editingEntry.type}
                onChange={(e) =>
                  setEditingEntry({ ...editingEntry, type: e.target.value as CashFlowType })
                }
                className="mt-1 w-full rounded-xl border border-[var(--n1-border)] bg-[var(--s1)] px-3 py-2.5 text-sm text-white outline-none"
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-[var(--ink)]/60">Bill o Receipt</label>
              <select
                value={editingEntry.status}
                onChange={(e) => {
                  const st = e.target.value as CashFlowStatus
                  const isBill = st === "projected"
                  const origin = origenDe(editingEntry)
                  setEditingEntry({
                    ...editingEntry,
                    status: st,
                    source: isBill ? "projection" : "receipt",
                    origin,
                    sourceLabel: etiquetaCombinada(
                      origin,
                      editingEntry.type === "expense" ? (isBill ? "factura" : "recibo") : null,
                    ),
                    isManuallyEdited: true,
                  })
                }}
                className="mt-1 w-full rounded-xl border border-[var(--n1-border)] bg-[var(--s1)] px-3 py-2.5 text-sm text-white outline-none"
              >
                <option value="projected">Bill — payable</option>
                <option value="actual">Receipt (Receipt) — already paid</option>
              </select>
            </div>
          </div>
          {editingEntry.type === "income" && (
            <div>
              <label className="text-[10px] font-bold uppercase text-[var(--ink)]/60">Income source</label>
              <select
                value={origenDe(editingEntry)}
                onChange={(e) => {
                  const o = e.target.value as CashFlowOrigin
                  setEditingEntry({
                    ...editingEntry,
                    origin: o,
                    sourceLabel: etiquetaCombinada(o, null),
                  })
                }}
                className="mt-1 w-full rounded-xl border border-[var(--n1-border)] bg-[var(--s1)] px-3 py-2.5 text-sm text-white outline-none"
              >
                {(Object.keys(ETIQUETA_ORIGEN) as CashFlowOrigin[]).map((o) => (
                  <option key={o} value={o}>
                    {ETIQUETA_ORIGEN[o]}
                  </option>
                ))}
              </select>
            </div>
          )}
          {!editingEntry.splits && (
            <div>
              <label className="text-[10px] font-bold uppercase text-[var(--ink)]/60">Category</label>
              <input
                type="text"
                value={editingEntry.category || ""}
                onChange={(e) => setEditingEntry({ ...editingEntry, category: e.target.value })}
                placeholder="e.g. Fuel, EZPass, Insurance"
                className="mt-1 w-full rounded-xl border border-[var(--n1-border)] bg-[var(--s1)] px-3 py-2.5 text-sm text-white outline-none focus:border-[var(--yellow)]"
              />
            </div>
          )}
          {/* División por categorías estilo Quicken (Miguel, 2026-11-09):
              la misma entrada repartida en varias categorías. */}
          <SplitEditor
            key={editingEntry.id}
            kind={editingEntry.type}
            total={Math.abs(editingEntry.amount || 0)}
            initialCategory={editingEntry.category || ""}
            splits={editingEntry.splits ?? null}
            onChange={(s) => setEditingEntry({ ...editingEntry, splits: s ?? undefined })}
          />
          {splitError && <p className="text-[12px] font-semibold text-[var(--n1-neg)]">{splitError}</p>}
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-neutral-700 py-2.5 text-xs font-bold text-neutral-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                // División por categorías (Quicken split): debe cuadrar
                // a $0.00 de diferencia para guardar.
                const resolved = resolveSplitsForSave(
                  editingEntry.splits ?? null,
                  Math.abs(editingEntry.amount || 0),
                  (editingEntry.category || "").trim() || "Other",
                )
                if (!resolved.ok) {
                  setSplitError(resolved.error)
                  return
                }
                setSplitError("")
                const finalEntry: CashFlowEntry = {
                  ...editingEntry,
                  category: resolved.category,
                  splits: resolved.splits,
                }
                // Una categoría escrita a mano entra a la lista compartida
                // (claris_custom_categories): queda disponible en TODOS
                // los formularios de entrada, no solo en este.
                const catsToRegister = [
                  ...(resolved.category !== "Split" ? [resolved.category] : []),
                  ...((resolved.splits ?? []).map((s) => s.category) as string[]),
                ]
                try {
                  const rawCats = JSON.parse(localStorage.getItem("claris_custom_categories") || "[]")
                  const list: string[] = Array.isArray(rawCats) ? rawCats : []
                  const nextCats = [...list]
                  for (const cat of catsToRegister) {
                    if (cat && !nextCats.some((c) => String(c).toLowerCase() === cat.toLowerCase())) {
                      nextCats.push(cat)
                    }
                  }
                  if (nextCats.length !== list.length) {
                    localStorage.setItem("claris_custom_categories", JSON.stringify(nextCats))
                    window.dispatchEvent(new Event(FINANCE_SYNCED_EVENT))
                  }
                } catch {}
                onSave(finalEntry)
              }}
              className="flex-1 rounded-xl bg-[var(--yellow)] py-2.5 text-xs font-black text-black"
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
