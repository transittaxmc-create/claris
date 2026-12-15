"use client"

import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from "react"
import { L } from "@/lib/app-lang"
import { cn } from "@/lib/utils"
import { money, EXPENSE_CATEGORIES, categoryAmountsOf, resolveSplitsForSave, type CashFlowEntry, type TxSplit } from "./types"
import { SplitEditor } from "./split-editor"
import { fmtFecha, fmtWeekday, catIcon } from "./proyeccion-shared"
import type { RegisterAccount, DueItem } from "./registers-store"
import { accountDisplayName, last4Of, accountIdFor } from "./registers-store"
import type { TransferReport } from "./transfer-matcher"
import type { ReconReport, ReconFinding } from "./reconciliation-check"
import { DineroProyeccion, useForecastInputs } from "./dinero-proyeccion"
import { ProyeccionFoto1 } from "./proyeccion-foto1"
import { ProyeccionFoto2 } from "./proyeccion-foto2"
import { buildForecast, daysToEndOfMonth, startingBalance, todayKey } from "./dinero-forecast"
import { movementCounts, bankBrandOf } from "./bank-brand"
import { MoneyAccountCard, MoneyHeader, MoneySectionTitle, MoneyStrip, MoneyTabs } from "./money-ui"
import { Plus, ArrowLeftRight } from "lucide-react"
import { PlaidConnectButton } from "./plaid-connect"
import { AccountSettings } from "./account-settings"
import {
  clearShotAudit,
  filterExtracted,
  findCrossAccountMatches,
  loadShotAudits,
  loadShotTxs,
  filterReconciledShots,
  reconcileShots,
  saveShotAudit,
  saveShotTxs,
  type CrossPoolItem,
  type ShotAudit,
  type ShotTx,
} from "./screenshot-txs"
import {
  loadReceipts,
  matchReceiptsForAccount,
  saveReceipts,
  RECEIPTS_CHANGED_EVENT,
  type ReceiptMeta,
} from "./receipts"
import { FINANCE_SYNCED_EVENT } from "./finance-sync"
import { T } from "@/lib/theme-tokens"

export interface BankTx {
  date: string
  bank_account: string
  detail: string
  category: string | null
  amount: number
  daily_balance: number | null
  pending?: boolean
  transaction_id?: string
  pending_transaction_id?: string | null
  /** Comentario de origen/destino (auditoría): lo escribe Miguel o la AI al reconciliar. */
  notes?: string
  /** División por categorías estilo Quicken (ver TxSplit en types). */
  splits?: TxSplit[]
  /** Hora real del movimiento que reporta el banco (Plaid datetime, UTC). */
  ts?: string
}

function PendingBadge({ pending }: { pending?: boolean }) {
  if (!pending) return null
  return (
    <span className="ml-1 inline-block rounded border border-[var(--ink)]/30 bg-transparent px-1 py-px text-[9px] font-bold uppercase tracking-wide text-[var(--ink)]">
      Pending
    </span>
  )
}

/** Etiqueta de movimiento provisional de screenshot (Plan B). */
function ShotBadge() {
  return (
    <span className="ml-1 inline-block rounded border border-[var(--ink)]/30 bg-transparent px-1 py-px text-[9px] font-bold uppercase tracking-wide text-[var(--ink)]">
      Screenshot
    </span>
  )
}

// Redimensiona la imagen del banco para el OCR (mismo patrón que BankAuditSheet).
async function resizeShotImage(file: File, maxDim = 1400): Promise<{ base64: string; mimeType: string }> {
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
        const canvas = document.createElement("canvas")
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext("2d")
        if (!ctx) {
          reject(new Error(L("The image could not be prepared", "The image could not be prepared")))
          return
        }
        ctx.drawImage(img, 0, 0, width, height)
        resolve({ base64: canvas.toDataURL("image/jpeg", 0.85), mimeType: "image/jpeg" })
      }
      img.onerror = () => reject(new Error(L("The image could not be read", "The image could not be read")))
      img.src = e.target?.result as string
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export function RegistersHome(props: {
  registers: RegisterAccount[]
  balances: Record<string, number | null>
  dues: DueItem[]
  pairCount: number
  looseCount: number
  entries?: CashFlowEntry[]
  onOpenAccount: (id: string) => void
  onAddAccount: () => void
  onOpenScanner?: () => void
  onOpenTransfers: () => void
  onEditEntry?: (e: CashFlowEntry) => void
  reconReport?: ReconReport | null
  reconLoading?: boolean
  onRunRecon?: () => void
  onApproveFinding?: (f: ReconFinding) => void
  onRejectFinding?: (f: ReconFinding) => void
  onEditFinding?: (f: ReconFinding) => void
  onApproveAllFindings?: () => void
  bankTxs?: BankTx[]
  bankOk?: boolean
  onSyncBank?: () => void
  otherFunds?: string[]
  onToggleOtherFund?: (id: string) => void
  /** Saldo manual editable desde la tarjeta (Miguel, 2026-11-18): la
   *  tarjeta llama a esta prop; sin ella el guardado era un no-op. */
  onSaveManualBalance?: (...args: any[]) => void
  /** Switches de DATA → ACCOUNTS (2026-11-13): la lista de MONEY muestra
   *  SOLO las cuentas activas. Sin la prop, se muestran todas (como antes). */
  activeIds?: string[]
  onMarkPaid?: (e: CashFlowEntry, paidDate: string) => void
  onPatchEntry?: (id: string, patch: Partial<CashFlowEntry>) => void
  onAddEntry?: (dateIso: string) => void
  onConfirmWithAdjustment?: (e: CashFlowEntry, paidDate: string, adj: number, reason: string) => void
}) {
  const { registers, balances, dues, pairCount, looseCount } = props
  const [vista, setVista] = useState(0)

  // Cuentas VISIBLES en MONEY: solo las activas de los switches. El resto
  // de la pantalla (forecast, conteos) sigue trabajando con la lista
  // completa — una cuenta apagada conserva su register y sus datos.
  const activeSet = props.activeIds ? new Set(props.activeIds) : null
  const visibleRegs = activeSet ? registers.filter((r) => activeSet.has(r.id)) : registers

  let available = 0
  let owe = 0
  for (const r of visibleRegs) {
    const bal = balances[r.id]
    if (bal === null || bal === undefined) continue
    if (r.kind === "card") owe += Math.abs(bal)
    else available += bal
  }
  available = Math.round(available * 100) / 100
  owe = Math.round(owe * 100) / 100
  const net = Math.round((available - owe) * 100) / 100

  const principal = registers.find((r) => r.isMain) || registers[0] || null
  const mainName = (() => {
    if (!principal) return "Account"
    const b = bankBrandOf(principal.name, principal.institution)
    return b.id === "generic" ? accountDisplayName(principal.name).title.replace(/\s*·+\s*\d{4}$/, "") : b.short
  })()

  const movCount = movementCounts(
    registers,
    props.bankOk ? props.bankTxs || [] : [],
    (props.entries || []) as { accountId?: string }[],
    (n) => accountIdFor(n),
  )

  const { schedules, overrides, dismissed, checkedRows } = useForecastInputs()
  const proyectadoMes = (() => {
    const today = todayKey()
    const inicio = startingBalance(registers, balances, props.otherFunds || [])
    return buildForecast({
      startBalance: inicio.value,
      entries: props.entries || [],
      schedules,
      dues,
      balances,
      bankTxs: props.bankOk ? props.bankTxs || [] : [],
      // Provisionales de screenshot = evidencia de pago (macheo automático).
      // R5: solo los que Plaid aún no trae (los ya macheados por su
      // gemelo real quedan fuera del pool).
      shots: filterReconciledShots(loadShotTxs(), props.bankOk ? props.bankTxs || [] : []).map((s) => ({
        date: String(s.date).slice(0, 10),
        amount: Number(s.amount) || 0,
        detail: s.detail,
        bank_account: s.accountId,
      })),
      today,
      horizonDays: daysToEndOfMonth(today),
      dismissedPaid: dismissed,
      // R19 (2026-11-15): el strip pasaba el forecast SIN overrides, así
      // que contaba el Depósito $400 (y cualquier "solo esta fecha") que
      // Foto 1 ya saltaba. Con overrides, el strip y Foto 1 cuadran.
      overrides,
      checkedRows,
    })
  })()

  // Uso por cuenta (para ordenar "las demás" después de las fijas):
  // movimientos de los últimos 30 días + fecha del más reciente.
  const usage = (() => {
    const map: Record<string, { recent: number; latest: string; total: number }> = {}
    for (const r of registers) map[r.id] = { recent: 0, latest: "", total: 0 }
    const corteDate = new Date(`${todayKey()}T12:00:00`)
    corteDate.setDate(corteDate.getDate() - 30)
    const corte = corteDate.toISOString().slice(0, 10)
    const mainId = registers.find((r) => r.isMain)?.id
    for (const t of props.bankOk ? props.bankTxs || [] : []) {
      const m = map[accountIdFor(String(t.bank_account || ""))]
      if (!m) continue
      const d = String(t.date || "").slice(0, 10)
      m.total += 1
      if (d >= corte) m.recent += 1
      if (d > m.latest) m.latest = d
    }
    for (const e of (props.entries || []) as { accountId?: string; date?: string }[]) {
      const id = e?.accountId ? String(e.accountId) : mainId
      const m = id ? map[id] : undefined
      if (!m) continue
      const d = String(e?.date || "").slice(0, 10)
      m.total += 1
      if (d >= corte) m.recent += 1
      if (d > m.latest) m.latest = d
    }
    return map
  })()
  // Orden de Miguel (2026-10-24): Citibank ★ primero, y fijos PayPal,
  // Uber y Lyft en ese orden — son las de uso diario. Las demás van
  // después, ordenadas por uso (últimos 30 días + recencia).
  const fixedRank = (r: RegisterAccount): number => {
    if (r.isMain) return 0
    const n = String(r.name || "").toLowerCase()
    if (n.includes("paypal")) return 1
    if (n.includes("uber")) return 2
    if (n.includes("lyft")) return 3
    return 4
  }
  const ordered = [...visibleRegs].sort((a, b) => {
    const ra = fixedRank(a)
    const rb = fixedRank(b)
    if (ra !== rb) return ra - rb
    const ua = usage[a.id] ?? { recent: 0, latest: "", total: 0 }
    const ub = usage[b.id] ?? { recent: 0, latest: "", total: 0 }
    if (ub.recent !== ua.recent) return ub.recent - ua.recent
    if (ua.latest !== ub.latest) return ub.latest.localeCompare(ua.latest)
    if (ub.total !== ua.total) return ub.total - ua.total
    return Math.abs(balances[b.id] ?? 0) - Math.abs(balances[a.id] ?? 0)
  })

  return (
    <div className="flex flex-col gap-2 overflow-x-hidden">
      <MoneyHeader page={vista as 0 | 1 | 2} onPage={setVista} />
      <MoneyTabs page={vista as 0 | 1 | 2} onPage={setVista} registerLabel={`${mainName} Register`} />
      {/* En Proyecciones (vista 1) la tira no se pinta aquí: por orden de
          Miguel (2026-11-20, opción 1) REAL BANK vive en la línea resumen
          de ProyeccionFoto1 y PROJECTED MONTH en su detalle. En las
          demás vistas la tira queda exactamente como estaba. */}
      {vista !== 1 && (
      <MoneyStrip
        cells={[
          {
            label: "REAL BANK",
            value:
              principal && balances[principal.id] != null
                ? money(balances[principal.id] as number)
                : money(available),
            tone: "plain",
            active: vista === 0,
            onClick: () => setVista(0),
          },
          {
            label: "PROJECTED MONTH",
            value: money(proyectadoMes.end),
            tone: proyectadoMes.end < 0 ? "neg" : "plain",
            active: vista === 1,
            onClick: () => setVista(1),
          },
        ]}
      />
      )}

      {vista === 0 && (
        <>
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--s-neutral)] bg-[var(--s1)] px-2 py-1.5 text-center">
            <p className="text-[10px] text-[var(--n1-muted)]">
              Disponible{" "}
              <span
                className={cn(
                  "font-barlow-condensed font-bold tabular-nums",
                  available < 0 ? "text-[var(--n1-neg)]" : "text-[var(--n1-pos-2)]",
                )}
              >
                {money(available)}
              </span>
            </p>
            <p className="border-x border-[var(--s-neutral)] text-[10px] text-[var(--n1-muted)]">
              I owe <span className="font-barlow-condensed font-bold tabular-nums text-[var(--n1-neg)]">{money(owe)}</span>
            </p>
            <p className="text-[10px] text-[var(--n1-muted)]">
              Net{" "}
              <span
                className={cn(
                  "font-barlow-condensed font-bold tabular-nums",
                  net < 0 ? "text-[var(--n1-neg)]" : "text-[var(--ink)]",
                )}
              >
                {money(net)}
              </span>
            </p>
          </div>

          <div>
            <MoneySectionTitle>ACCOUNTS · {ordered.length}</MoneySectionTitle>
            <div className="grid grid-cols-2 gap-2.5">
              {ordered.map((r) => (
                <MoneyAccountCard
                  key={r.id}
                  name={accountDisplayName(r.name).title}
                  rawName={r.name}
                  institution={r.institution}
                  subtitle={`${last4Of(r.name) || r.mask ? `•••• ${last4Of(r.name) || r.mask}` : r.institution || r.name} · ${r.kind === "card" ? "Credit Card" : "Checking"}`}
                  balance={balances[r.id] ?? null}
                  main={r.isMain}
                  count={movCount[r.id] ?? 0}
                  onClick={() => props.onOpenAccount(r.id)}
                  onEditBalance={(v) => props.onSaveManualBalance?.(r.id, v)}
                  fundChecked={(props.otherFunds || []).includes(r.id)}
                  onToggleFund={
                    !r.isMain && r.kind === "bank" && (balances[r.id] ?? 0) > 0 && props.onToggleOtherFund
                      ? () => props.onToggleOtherFund?.(r.id)
                      : undefined
                  }
                />
              ))}
            </div>

            <div className="mt-2.5 space-y-2">
              <PlaidConnectButton
                onLinked={() => {
                  props.onSyncBank?.()
                }}
              />
              <button
                type="button"
                onClick={props.onAddAccount}
                className="flex w-full items-center justify-center gap-1 rounded-[14px] border border-dashed border-[var(--s-neutral)] p-3 text-[var(--n1-muted)]"
              >
                <Plus className="size-4" />
                <span className="text-[13px] font-semibold">Add account (manual)</span>
              </button>
            </div>
          </div>

          {(pairCount > 0 || looseCount > 0) && (
            <button
              type="button"
              onClick={props.onOpenTransfers}
              className="flex items-center justify-between rounded-[14px] border border-[var(--s-neutral)] bg-[var(--s1)] px-3.5 py-3 text-left active:scale-[.99]"
            >
              <span className="flex items-center gap-2 text-[13px] font-bold text-[var(--ink)]">
                <ArrowLeftRight className="size-4 text-[var(--ink)]/60" /> Transfers
              </span>
              <span className="font-barlow-condensed text-[10px] font-bold text-[var(--n1-muted)]">
                {pairCount} matched · {looseCount} open
              </span>
            </button>
          )}
        </>
      )}

      {vista === 1 && (
        <ProyeccionFoto1
          realBank={
            principal && balances[principal.id] != null
              ? (balances[principal.id] as number)
              : available
          }
          projectedMonth={proyectadoMes.end}
          onScan={props.onOpenScanner}
          registers={registers}
          balances={balances}
          dues={dues}
          entries={props.entries || []}
          bankTxs={props.bankTxs || []}
          bankOk={props.bankOk === true}
          otherFunds={props.otherFunds || []}
        />
      )}

      {vista === 2 && (
        <ProyeccionFoto2
          registers={registers}
          balances={balances}
          dues={dues}
          entries={props.entries || []}
          bankTxs={props.bankTxs || []}
          bankOk={props.bankOk === true}
          otherFunds={props.otherFunds || []}
        />
      )}
    </div>
  )
}

function saldoColorBank(after: number, ref: number): string {
  if (after < 0) return T.neg
  if (after >= ref) return T.pos2
  return T.ink
}

function topCats(
  ls: { category: string | null; amount: number; splits?: TxSplit[] }[],
  sign: 1 | -1,
): [string, number][] {
  const m = new Map<string, number>()
  for (const l of ls) {
    if (sign === 1 && l.amount <= 0) continue
    if (sign === -1 && l.amount >= 0) continue
    // Con división (Quicken split), cada línea cuenta en SU categoría.
    for (const [c, v] of categoryAmountsOf(l)) {
      m.set(c, (m.get(c) || 0) + v)
    }
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)
}

const BANK_HDR = "overflow-hidden whitespace-nowrap px-1 pb-1 text-left font-barlow-condensed text-[10px] font-extrabold uppercase tracking-[0.01em] text-neutral-400"

/**
 * Register de UNA cuenta (pedido de Miguel 2026-10-24): arriba un encabezado
 * tipo STATEMENT (balance real + entradas/salidas del mes) y abajo el register
 * con el formato del Registro Unificado — SOLO transacciones reales del banco
 * de esa cuenta (sin proyecciones). Editable en todas las cuentas.
 */
export function RegisterDetail(props: {
  account: RegisterAccount
  balance: number | null
  entries: CashFlowEntry[]
  bankTxs: BankTx[]
  otherFunds?: unknown
  onBack: () => void
  onEditEntry?: (e: CashFlowEntry) => void
  onEditBankTx?: (t: BankTx) => void
  onDeleteEntry?: (id: string) => void
  onAddEntry?: (...args: any[]) => void
  onOpenScanner?: () => void
  onSetDocKind?: (...args: any[]) => void
  onInlineAmount?: (...args: any[]) => void
  onSetMain?: (...args: any[]) => void
  onSaveDueDay?: (...args: any[]) => void
  onSaveManualBalance?: (...args: any[]) => void
  onDeleteManual?: (...args: any[]) => void
  [key: string]: any
}) {
  const reg = props.account
  const { balance, entries, bankTxs } = props
  // Register COMPLETAMENTE editable (Miguel, 2026-10-25): cualquier
  // cuenta del banco se corrige desde aquí, no solo Citibank.
  const useBank = (bankTxs || []).length > 0
  // Lyft no tiene Plaid (Miguel, 2026-10-25): el escáner también va en su
  // register. Los movimientos escaneados son su récord permanente — de
  // ahí sale el dinero que luego llega a PayPal — y el balance se
  // CALCULA (base manual + escaneados): es su dinero disponible en Lyft
  // para transferir cuando él quiera.
  const isLyft = reg.id === "manual:lyft"
  // El escáner de screenshots va en TODOS los registers (Miguel,
  // 2026-10-29): cuentas del banco (provisionales que Plaid reemplaza) y
  // cuentas manuales sin feed (Venmo, Branch, Navy, Varo, Lyft…), donde lo
  // escaneado es el récord permanente y el balance se calcula con ello —
  // el motor de balances de cash-flow-register ya suma los escaneados de
  // TODA cuenta manual, no solo Lyft.
  const isManual = reg.source === "manual"
  const useScan = useBank || isManual

  // Pantalla ancha (computadora/monitor): la descripción se ve completa,
  // sin recorte ni tener que apretar (responsive, idea de Miguel 2026-10-24).
  const [wide, setWide] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)")
    const apply = () => setWide(mq.matches)
    apply()
    mq.addEventListener("change", apply)
    return () => mq.removeEventListener("change", apply)
  }, [])

  // Detalle por TOQUE (Miguel 2026-10-24): en el teléfono el register se
  // congestionaba, así que Categoría y Bank no ocupan columna — tocar la
  // descripción abre un cuadro con TODO el detalle (texto completo,
  // categoría y balance del banco de ese día) y se cierra con otro toque.
  // En pantalla grande se ven las 6 columnas completas, sin tocar nada.
  const [peek, setPeek] = useState<{
    key: string
    text: string
    category: string | null
    notes?: string | null
    bank: number
    date: string
    amount: number
    x: number
    y: number
    tx?: BankTx
    entry?: CashFlowEntry
    shotId?: string
  } | null>(null)

  function togglePeek(
    e: ReactMouseEvent,
    r: { key: string; detail: string; date: string; category: string | null; amount: number; tx?: BankTx; entry?: CashFlowEntry; shotId?: string },
    bankVal: number,
  ) {
    e.stopPropagation()
    if (peek && peek.key === r.key) {
      setPeek(null)
      return
    }
    setPeek({
      key: r.key,
      text: r.detail,
      category: r.category,
      notes: r.tx?.notes || r.entry?.notes || null,
      bank: bankVal,
      date: r.date,
      amount: r.amount,
      x: e.clientX,
      y: e.clientY,
      tx: r.tx,
      entry: r.entry,
      shotId: r.shotId,
    })
  }

  // ===== Plan B: provisionales de screenshot (Miguel, 2026-10-25) =====
  // Mientras Plaid no baja el movimiento real, el screenshot del banco lo
  // mantiene en el register y suma al balance mostrado. Cuando el real
  // llega, el provisional se reemplaza solo (reconcileShots).
  const [shots, setShots] = useState<ShotTx[]>([])
  const [scanBusy, setScanBusy] = useState(false)
  const [scanMsg, setScanMsg] = useState<string | null>(null)
  const [preview, setPreview] = useState<{
    items: { date: string; description: string; amount: number; pending?: boolean; keep: boolean; cross?: string | null }[]
    balanceSeen: number | null
    last4Seen: string | null
    last4Conflict: string | null
    fotos: number
    yaEnPlaid: number
    yaEscaneados: number
  } | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const cameraFileRef = useRef<HTMLInputElement | null>(null)
  const [audits, setAudits] = useState<Record<string, ShotAudit>>({})

  useEffect(() => {
    setShots(loadShotTxs())
    setAudits(loadShotAudits())
  }, [])

  // Reemplazo automático: si un real de Plaid ya empareja un provisional
  // de ESTA cuenta, el provisional sale y queda solo el real.
  useEffect(() => {
    if (!useBank || shots.length === 0) return
    const { kept, replaced } = reconcileShots(shots, reg.id, bankTxs || [])
    if (replaced > 0) {
      setShots(kept)
      saveShotTxs(kept)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bankTxs, shots])

  // ===== Recibos adjuntos (auditoría, Miguel 2026-10-25/29) =====
  const [receipts, setReceiptsState] = useState<ReceiptMeta[]>([])
  const [viewReceiptId, setViewReceiptId] = useState<string | null>(null)
  const [printMenu, setPrintMenu] = useState(false)
  useEffect(() => {
    const load = () => setReceiptsState(loadReceipts())
    load()
    window.addEventListener(RECEIPTS_CHANGED_EVENT, load)
    window.addEventListener(FINANCE_SYNCED_EVENT, load)
    return () => {
      window.removeEventListener(RECEIPTS_CHANGED_EVENT, load)
      window.removeEventListener(FINANCE_SYNCED_EVENT, load)
    }
  }, [])
  // Macheo: los recibos sin adjuntar buscan su transacción en ESTA cuenta
  // (monto exacto, fecha ±3 días, uno a uno). Al bajar el real por Plaid,
  // el recibo se adjunta solo en la siguiente pasada.
  useEffect(() => {
    if (!useBank || receipts.length === 0 || !bankTxs || bankTxs.length === 0) return
    const { list, attached } = matchReceiptsForAccount(receipts, reg.id, bankTxs)
    if (attached > 0) saveReceipts(list)
  }, [receipts, bankTxs, reg.id, useBank])
  const receiptByTxId = useMemo(() => {
    const m = new Map<string, ReceiptMeta>()
    for (const r of receipts) if (r.bankTxId) m.set(r.bankTxId, r)
    return m
  }, [receipts])

  const myShots = useMemo(() => shots.filter((s) => s.accountId === reg.id), [shots, reg.id])
  const shotSum = useMemo(() => Math.round(myShots.reduce((s, x) => s + x.amount, 0) * 100) / 100, [myShots])

  const removeShot = (id: string) => {
    const next = shots.filter((s) => s.id !== id)
    setShots(next)
    saveShotTxs(next)
    setPeek(null)
  }

  // Multi-foto (Miguel, 2026-10-25): una foto puede traer los movimientos
  // y otra el balance. Se leen todas, se fusionan y entra UNA sola vista
  // previa. La fusión respeta gemelos legítimos: por (fecha, monto) se
  // toma la MAYOR cantidad vista en una sola foto — si dos fotos se
  // solapan, el movimiento compartido cuenta una vez, no dos.
  const handleScanFiles = async (files: File[]) => {
    if (files.length === 0) return
    setScanBusy(true)
    setPreview(null)
    try {
      type Ex = { date: string; description: string; amount: number; pending?: boolean }
      const perPhoto: Ex[][] = []
      let balanceSeen: number | null = null
      const last4s: string[] = []
      const errors: string[] = []
      for (let i = 0; i < files.length; i++) {
        setScanMsg(files.length > 1 ? `Reading photo ${i + 1} of ${files.length}…` : "Reading the screenshot…")
        try {
          const { base64, mimeType } = await resizeShotImage(files[i])
          const res = await fetch("/api/scan-bank-shot", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ image: base64, mimeType, today: todayKey() }),
          })
          const json = await res.json()
          if (!res.ok || !json.success) {
            errors.push(`photo ${i + 1}: ${json.error || "could not be read"}`)
            perPhoto.push([])
            continue
          }
          perPhoto.push((json.transactions || []) as Ex[])
          if (typeof json.balance === "number") balanceSeen = json.balance
          if (json.accountLast4) last4s.push(String(json.accountLast4))
        } catch {
          errors.push(`photo ${i + 1}: could not be read`)
          perPhoto.push([])
        }
      }
      const keyOf = (t: Ex) => `${String(t.date).slice(0, 10)}|${Math.round((Number(t.amount) || 0) * 100)}`
      const keys = new Set<string>()
      for (const p of perPhoto) for (const t of p) keys.add(keyOf(t))
      const merged: Ex[] = []
      for (const k of keys) {
        let best: Ex[] = []
        for (const p of perPhoto) {
          const g = p.filter((t) => keyOf(t) === k)
          if (g.length > best.length) best = g
        }
        merged.push(...best)
      }
      merged.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
      if (merged.length === 0 && balanceSeen == null) {
        setScanMsg(
          errors.length
            ? `⚠️ ${errors.join(" · ")}`
            : "No movements or balance were found in the photos.",
        )
        return
      }
      const { fresh, yaEnPlaid, yaEscaneados } = filterExtracted(merged, bankTxs || [], myShots)
      if (fresh.length === 0 && balanceSeen == null) {
        setScanMsg(`Everything in the photos is already in the register (${yaEnPlaid} via Plaid, ${yaEscaneados} scanned). Nothing duplicated.`)
        return
      }
      // Guardia ENTRE cuentas (Miguel, 2026-10-29): el filtro de arriba
      // solo mira ESTA cuenta. Si la foto es de OTRA cuenta (ej: cargos de
      // Citibank subidos al register de PayPal), el mismo movimiento ya
      // vive en ese otro register y entraría dos veces. Se busca el gemelo
      // en las demás cuentas (reales de Plaid + provisionales escaneados)
      // y se MARCA en la vista previa para que Miguel decida: marcado =
      // se guarda de todos modos; desmarcado = se descarta. Nada se
      // borra ni se bloquea solo.
      const acctNames = (props.accountNames || {}) as Record<string, string>
      const crossPool: CrossPoolItem[] = []
      for (const s of shots) {
        if (s.accountId === reg.id) continue
        crossPool.push({
          date: s.date,
          amount: s.amount,
          detail: s.detail,
          accountLabel: acctNames[s.accountId] || s.accountId.replace(/^snap:|^manual:/, ""),
          kind: "shot",
        })
      }
      const myLast4 = last4Of(reg.name)
      for (const t of (props.allBankTxs as BankTx[] | undefined) || []) {
        const acctName = String(t.bank_account || "")
        if (accountIdFor(acctName) === reg.id) continue
        const t4 = last4Of(acctName)
        if (t4 && myLast4 && t4 === myLast4) continue
        crossPool.push({ date: String(t.date).slice(0, 10), amount: Number(t.amount) || 0, detail: t.detail, accountLabel: acctName, kind: "bank" })
      }
      const crossMatches = findCrossAccountMatches(fresh, crossPool)
      const last4Seen = last4s[0] || null
      const last4Conflict = last4Seen ? last4s.find((x) => x !== last4Seen) || null : null
      setPreview({
        items: fresh.map((t, i) => ({ ...t, keep: true, cross: crossMatches[i]?.accountLabel ?? null })),
        balanceSeen,
        last4Seen,
        last4Conflict,
        fotos: files.length,
        yaEnPlaid,
        yaEscaneados,
      })
      setScanMsg(errors.length ? `⚠️ ${errors.join(" · ")}` : null)
    } catch {
      setScanMsg("⚠️ The screenshots could not be read. Try clearer photos.")
    } finally {
      setScanBusy(false)
    }
  }

  const savePreview = () => {
    if (!preview) return
    const chosen = preview.items.filter((i) => i.keep)
    if (chosen.length === 0 && preview.balanceSeen == null) {
      setPreview(null)
      return
    }
    const now = new Date().toISOString()
    const nuevos: ShotTx[] = chosen.map((t, i) => ({
      id: `shot-${Date.now()}-${i}`,
      accountId: reg.id,
      date: t.date,
      detail: t.description,
      amount: Math.round(t.amount * 100) / 100,
      createdAt: now,
    }))
    const next = [...nuevos, ...shots]
    setShots(next)
    saveShotTxs(next)
    // Auditoría del screenshot (protocolo de Miguel): el balance de la
    // foto es el real; se guarda contra el de la app y la DIFERENCIA
    // queda escrita en la nota del register hasta que cuadre al centavo.
    if (preview.balanceSeen != null && typeof balance === "number") {
      const chosenSum = Math.round(chosen.reduce((s, t) => s + t.amount, 0) * 100) / 100
      // balNow YA incluye los provisionales vigentes (balance calculado);
      // el de Plaid solo = balNow − provisionales.
      const efectivo = Math.round((balNow + chosenSum) * 100) / 100
      setAudits(
        saveShotAudit({
          accountId: reg.id,
          date: todayKey(),
          shotBalance: preview.balanceSeen,
          plaidBalance: Math.round((balNow - shotSum) * 100) / 100,
          shotsTotal: Math.round((shotSum + chosenSum) * 100) / 100,
          diff: Math.round((preview.balanceSeen - efectivo) * 100) / 100,
        }),
      )
    }
    setPreview(null)
    setScanMsg(
      nuevos.length === 0
        ? "Photo balance saved in the audit note."
        : useBank
          ? `${nuevos.length} provisionals saved. When Plaid pulls them in, they replace themselves automatically.`
          : `${nuevos.length} movements recorded. The balance was calculated with them.`,
    )
  }

  const lines = useMemo(() => {
    const out: {
      key: string
      date: string
      detail: string
      category: string | null
      amount: number
      pending?: boolean
      tx?: BankTx
      entry?: CashFlowEntry
      shotId?: string
      receiptId?: string
    }[] = []
    if (useBank) {
      const isSquareChecking = /square checking/i.test(reg.name)
      for (const t of bankTxs || []) {
        // Square (Miguel, 2026-10-25): los depósitos "Card payment" de
        // Square Checking SON las ventas que él hace por su cuenta de
        // Square — la cuenta se llama ISLAND CITY TRANSIT y es ESA
        // compañía la que le paga (Square solo cobró al cliente). Se
        // etiquetan por su origen ("Venta · Island City Transit") para
        // que el register diga de qué es ese dinero y de dónde viene.
        // Solo cambia lo que se MUESTRA; el dato de Plaid queda intacto.
        const esVentaSquare =
          isSquareChecking && (Number(t.amount) || 0) > 0 && /^card payment$/i.test(String(t.detail || "").trim())
        out.push({
          key: `bank-${t.transaction_id || t.date + t.detail + t.amount}`,
          date: String(t.date || "").slice(0, 10),
          detail: esVentaSquare ? "Sale · Island City Transit" : t.detail || "Bank",
          category: esVentaSquare ? "Sale" : t.category,
          amount: Number(t.amount) || 0,
          pending: Boolean(t.pending),
          tx: t,
          receiptId: t.transaction_id ? receiptByTxId.get(t.transaction_id)?.id : undefined,
        })
      }
      // Provisionales (Plan B): se mezclan en el register con su
      // etiqueta; salen solos cuando Plaid baja el real. Dos orígenes:
      // screenshots del banco y PAGOS de bills anotados en Payables.
      for (const s of myShots) {
        out.push({
          key: `shot-${s.id}`,
          date: s.date,
          detail: s.detail,
          category: s.source === "payment" ? "Bill payment" : "Screenshot",
          amount: s.amount,
          pending: true,
          shotId: s.id,
        })
      }
    } else {
      for (const e of entries || []) {
        const amt = Math.abs(Number(e.amount) || 0)
        out.push({
          key: `entry-${e.id}`,
          date: String(e.date || "").slice(0, 10),
          detail: e.description || e.category || "Entry",
          category: e.category || null,
          amount: e.type === "income" ? amt : -amt,
          entry: e,
        })
      }
      // Cuentas manuales (Lyft, Venmo, Branch…): los movimientos
      // escaneados viven en el mismo register como récord permanente
      // (no hay Plaid que los reemplace).
      if (isManual) {
        for (const s of myShots) {
          out.push({
            key: `shot-${s.id}`,
            date: s.date,
            detail: s.detail,
            category: s.source === "payment" ? "Bill payment" : "Screenshot",
            amount: s.amount,
            shotId: s.id,
          })
        }
      }
    }
    // Orden de la lista: lo más nuevo arriba. Dentro del MISMO día mandan
    // dos reglas (pasadas estables, de menor a mayor peso): (1) la hora real
    // que reporta el banco (Plaid `datetime` → `ts`) y (2) el flujo del
    // dinero: en la vista, las SALIDAS van arriba de las ENTRADAS del día,
    // porque el dinero que entra fondea el que sale (Lyft → PayPal →
    // Citibank). Sin esto, al caminar hacia atrás desde el balance real la
    // app inventaba saldos negativos que el banco nunca tuvo — PayPal jamás
    // estuvo negativa; lo que faltaba era la hora, no un movimiento
    // (auditoría desde el origen, Miguel 2026-10-25).
    out.sort((a, b) => String(b.key).localeCompare(String(a.key)))
    out.sort((a, b) => String(b.tx?.ts || "").localeCompare(String(a.tx?.ts || "")))
    out.sort((a, b) => (a.amount < 0 ? 0 : 1) - (b.amount < 0 ? 0 : 1))
    out.sort((a, b) => String(b.date).localeCompare(String(a.date)))
    return out
  }, [bankTxs, entries, useBank, myShots, receiptByTxId])

  // Saldo corriendo: se camina hacia atrás desde el balance actual, que
  // YA viene calculado (Plaid + provisionales vigentes de screenshot —
  // ver balances en cash-flow-register). Aquí no se suma nada más: el
  // número es uno solo en toda la app.
  const balNow = typeof balance === "number" ? balance : 0
  let run = balNow
  const rows = lines.map((l) => {
    const after = run
    const before = run - l.amount
    run = before
    return { ...l, after, before }
  })
  const bankByDate = new Map<string, number>()
  for (const r of rows) {
    if (!bankByDate.has(r.date)) bankByDate.set(r.date, r.after)
  }

  const today = todayKey()
  const monthPrefix = today.slice(0, 7)
  const monthLines = lines.filter((l) => l.date.startsWith(monthPrefix))
  const inMonth = monthLines.filter((l) => l.amount > 0).reduce((s, l) => s + l.amount, 0)
  const outMonth = monthLines.filter((l) => l.amount < 0).reduce((s, l) => s + Math.abs(l.amount), 0)
  const monthLabel = fmtFecha(`${monthPrefix}-01`).split(" ")[0] || ""

  const disp = accountDisplayName(reg.name)
  const myAudit = audits[reg.id]
  const peekShot = peek?.shotId ? myShots.find((s) => s.id === peek.shotId) : undefined
  const viewReceipt = viewReceiptId ? receipts.find((r) => r.id === viewReceiptId) : undefined
  const peekReceipt = peek?.tx?.transaction_id ? receiptByTxId.get(peek.tx.transaction_id) : undefined

  // Imprimir el statement del mes (esta cuenta): con o sin los recibos
  // adjuntos (auditoría, Miguel 2026-10-25/29).
  function printStatement(withReceipts: boolean) {
    const esc = (s: string | number) =>
      String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
    const mRows = rows.filter((r) => r.date.startsWith(monthPrefix))
    const body =
      mRows
        .map(
          (r) =>
            `<tr><td>${esc(fmtFecha(r.date))}</td><td>${esc(r.detail)}${r.receiptId ? " 🧾" : ""}</td><td class="r">${r.amount < 0 ? "-" : "+"}$${Math.abs(r.amount).toFixed(2)}</td><td class="r">$${r.after.toFixed(2)}</td></tr>`,
        )
        .join("") || '<tr><td colspan="4">No movements this month.</td></tr>'
    const attached = withReceipts ? mRows.filter((r) => r.receiptId && r.tx?.transaction_id) : []
    const appendix =
      attached.length > 0
        ? `<h2>Attached receipts</h2>` +
          attached
            .map((r) => {
              const meta = receiptByTxId.get(r.tx!.transaction_id as string) as ReceiptMeta
              const isPdf = meta.mimeType === "application/pdf"
              const src = `/api/receipt-image?id=${encodeURIComponent(meta.imageId)}`
              const media = isPdf
                ? `<iframe src="${src}" style="width:100%;height:70vh;border:1px solid #ddd;border-radius:6px;"></iframe><p><a href="${src}" target="_blank">Open PDF</a></p>`
                : `<img src="${src}" alt="Receipt"/>`
              return `<div class="rcpt"><p><b>${esc(meta.vendor)}</b> · ${esc(fmtFecha(r.date))} · $${Math.abs(r.amount).toFixed(2)} — ${esc(r.detail)}</p>${media}</div>`
            })
            .join("")
        : ""
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Statement — ${esc(disp.title)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; margin: 0; padding: 24px; color: #111; background: #fff; }
  h1 { font-size: 17px; margin: 0 0 4px; }
  .sub { color: #666; font-size: 12px; margin-bottom: 16px; }
  h2 { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #666; margin: 20px 0 8px; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  td { padding: 5px 4px; border-bottom: 1px solid var(--n1-v-f0f0f0); }
  td.r { text-align: right; font-variant-numeric: tabular-nums; }
  .rcpt { page-break-inside: avoid; margin: 14px 0; }
  .rcpt img { max-width: 100%; max-height: 70vh; border: 1px solid #ddd; border-radius: 6px; }
  @media print { body { padding: 12px; } }
</style>
</head>
<body>
  <h1>Statement — ${esc(disp.title)}</h1>
  <p class="sub">${esc(monthLabel)} ${monthPrefix.slice(0, 4)} · Island City Transit · Balance ${balance == null ? "—" : esc(money(balance))} · In +$${inMonth.toFixed(2)} · Out -$${outMonth.toFixed(2)}${withReceipts ? " · With attached receipts" : ""}</p>
  <table>${body}</table>
  ${appendix}
  <script>
    var imgs = [].slice.call(document.images); var n = imgs.length;
    function go(){ window.print(); }
    if (!n) { setTimeout(go, 300); }
    else {
      var done = 0;
      imgs.forEach(function(im){
        if (im.complete) { if (++done >= n) setTimeout(go, 200); }
        else { im.onload = im.onerror = function(){ if (++done >= n) setTimeout(go, 200); }; }
      });
      setTimeout(go, 3000);
    }
  <\/script>
</body>
</html>`
    const w = window.open("", "_blank")
    if (!w) {
      alert("Allow pop-ups to print the statement.")
      return
    }
    w.document.write(html)
    w.document.close()
    setPrintMenu(false)
  }

  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={props.onBack} className="self-start text-[12px] font-bold text-[var(--ink)]">
        ← Accounts
      </button>

      {/* ===== Encabezado tipo STATEMENT ===== */}
      <div className="rounded-2xl border border-[var(--s-neutral)] bg-[var(--s1)] p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-extrabold uppercase tracking-wide text-[var(--ink)]">{disp.title}</p>
            {disp.subtitle && <p className="truncate text-[10px] text-neutral-500">{disp.subtitle}</p>}
            <p className="mt-0.5 text-[9px] font-bold uppercase tracking-widest text-neutral-500">
              Statement · {monthLabel} {monthPrefix.slice(0, 4)}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Balance</p>
            <p
              className={cn(
                "font-barlow-condensed text-[22px] font-bold tabular-nums",
                (balance ?? 0) < 0 ? "text-[var(--n1-neg)]" : "text-[var(--ink)]",
              )}
            >
              {balance == null ? "—" : money(balance)}
            </p>
            {useScan && myShots.length > 0 && balance != null && (
              <p className="mt-0.5 text-[10px] font-semibold text-sky-300">
                {useBank
                  ? `Calculated with ${myShots.length} provisional${myShots.length === 1 ? "" : "s"}`
                  : `Calculated with ${myShots.length} scanned movement${myShots.length === 1 ? "" : "s"}`}
                {myAudit ? ` · ${useBank ? "Plaid" : "Base"}: ${money(myAudit.plaidBalance)}` : ""}
              </p>
            )}
          </div>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2 border-t border-[var(--s-neutral)] pt-2">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">In</p>
            <p className="font-barlow-condensed text-[14px] font-semibold tabular-nums text-[var(--n1-pos-2)]">+{money(inMonth).replace("-", "")}</p>
          </div>
          <div>
            <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">Out</p>
            <p className="font-barlow-condensed text-[14px] font-semibold tabular-nums text-[var(--n1-neg)]">-{money(outMonth).replace("-", "")}</p>
          </div>
          <div>
            <p className="text-[9px] font-bold uppercase leading-tight tracking-widest text-neutral-500">
              Bank · Actual Balance
            </p>
            <p
              className="font-barlow-condensed text-[14px] font-semibold tabular-nums"
              style={{
                color: myAudit
                  ? Math.abs(myAudit.diff) <= 0.005
                    ? T.pos2
                    : T.vF5b73f
                  : T.ink2,
              }}
            >
              {myAudit ? money(myAudit.shotBalance) : balance == null ? "—" : money(balance)}
            </p>
            <p className="text-[9px] leading-tight text-neutral-500">
              {myAudit ? `Photo · ${fmtFecha(myAudit.date)}` : "Per Plaid"}
            </p>
          </div>
        </div>
      </div>

      {/* ===== Imprimir statement: con o sin recibos adjuntos ===== */}
      {useBank && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPrintMenu((v) => !v)}
            className="rounded-xl bg-[var(--n1-v-23232f)] px-3 py-2 text-[12px] font-extrabold text-[var(--ink)] active:scale-95"
          >
            🖨 Print statement
          </button>
          {printMenu && (
            <>
              <button
                type="button"
                onClick={() => printStatement(false)}
                className="rounded-xl bg-[var(--n1-v-23232f)] px-3 py-2 text-[12px] font-bold text-neutral-200 active:scale-95"
              >
                Without receipts
              </button>
              <button
                type="button"
                onClick={() => printStatement(true)}
                className="rounded-xl bg-[var(--ink)] px-3 py-2 text-[12px] font-bold text-[var(--s0)] active:scale-95"
              >
                With receipts 🧾
              </button>
            </>
          )}
        </div>
      )}

      {/* ===== Ajustes de la cuenta (saldo manual editable, etc.) ===== */}
      <AccountSettings
        account={reg}
        balance={balance}
        otherFunds={(props.otherFunds as any) || []}
        onToggleOtherFund={props.onToggleOtherFund ?? (() => {})}
        onSetMain={props.onSetMain ?? (() => {})}
        onSaveDueDay={props.onSaveDueDay ?? (() => {})}
        onSaveManualBalance={props.onSaveManualBalance ?? (() => {})}
        onDeleteManual={props.onDeleteManual ?? (() => {})}
      />

      {/* ===== Plan B: escanear screenshot del banco ===== */}
      {useScan && (
        <div className="rounded-2xl border border-[var(--s-neutral)] bg-[var(--s1)] p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[12px] font-bold text-[var(--ink)]">{useBank ? "Is Plaid behind?" : isLyft ? "Your Lyft money, up to date" : "Keep this account up to date"}</p>
              <p className="text-[10.5px] leading-snug text-neutral-400">
                {useBank
                  ? "Upload one or more photos from your bank (the movements and the balance): they come in as provisionals, the balance is calculated right away and Projections shows the correct one. When Plaid pulls them in, they replace themselves automatically, with no duplicates."
                  : isLyft
                    ? "Upload one or more photos from the Lyft app (earnings, payouts and the balance): they stay as your record — this is where the money that later lands in PayPal comes from — and the balance is calculated from them: it's your money available in Lyft, as if it were in the bank, ready to transfer whenever you want."
                    : "Upload one or more screenshots of this account (the movements and the balance): this account has no bank feed, so the screenshots stay as its record and the balance is calculated from them."}
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-1.5">
              <button
                type="button"
                disabled={scanBusy}
                onClick={() => cameraFileRef.current?.click()}
                className="rounded-xl bg-[var(--ink)] px-3 py-2 text-[12px] font-extrabold text-[var(--s0)] active:scale-95 disabled:opacity-50"
              >
                {scanBusy ? "Reading…" : "📷 Take photo"}
              </button>
              <button
                type="button"
                disabled={scanBusy}
                onClick={() => fileRef.current?.click()}
                className="rounded-xl bg-[var(--n1-v-23232f)] px-3 py-2 text-[12px] font-extrabold text-[var(--ink)] active:scale-95 disabled:opacity-50"
              >
                ⬆ Upload
              </button>
            </div>
            <input
              ref={cameraFileRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const fs = Array.from(e.target.files || [])
                e.target.value = ""
                if (fs.length) void handleScanFiles(fs)
              }}
            />
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                const fs = Array.from(e.target.files || [])
                e.target.value = ""
                if (fs.length) void handleScanFiles(fs)
              }}
            />
          </div>
          {scanMsg && <p className="mt-2 text-[11.5px] leading-snug text-neutral-300">{scanMsg}</p>}
          {myAudit && (
            <div
              className="mt-2 rounded-xl border p-2.5"
              style={{
                borderColor: Math.abs(myAudit.diff) <= 0.005 ? T.v14532d : T.v7c2d12,
                background: Math.abs(myAudit.diff) <= 0.005 ? "color-mix(in srgb, var(--n1-pos-2) 7%, transparent)" : "color-mix(in srgb, var(--n1-v-f5b73f) 7%, transparent)",
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                  Audit note · screenshot {fmtFecha(myAudit.date)}
                </p>
                <button
                  type="button"
                  aria-label="Remove note"
                  onClick={() => setAudits(clearShotAudit(reg.id))}
                  className="-mr-1 -mt-1 px-1 text-[13px] leading-none text-neutral-500"
                >
                  ✕
                </button>
              </div>
              <p className="mt-1 text-[11.5px] leading-snug text-neutral-300">
                {useBank ? "Bank" : isLyft ? "Lyft" : "Account"} (photo): <span className="font-barlow-condensed font-semibold text-[var(--ink)]">{money(myAudit.shotBalance)}</span>
                {" · "}App ({useBank ? "Plaid" : "Base"} {money(myAudit.plaidBalance)} + {useBank ? "provisionals" : "scanned"} {money(myAudit.shotsTotal)}):{" "}
                <span className="font-barlow-condensed font-semibold text-[var(--ink)]">
                  {money(Math.round((myAudit.plaidBalance + myAudit.shotsTotal) * 100) / 100)}
                </span>
              </p>
              {Math.abs(myAudit.diff) <= 0.005 ? (
                <p className="mt-0.5 text-[11.5px] font-bold text-[var(--n1-pos-2)]">Difference: $0.00 — matches to the cent ✓</p>
              ) : (
                <p className="mt-0.5 text-[11.5px] font-bold text-[var(--n1-v-f5b73f)]">
                  Unexplained difference: {myAudit.diff < 0 ? "-$" : "$"}
                  {Math.abs(myAudit.diff).toFixed(2)} — that's what's still missing between the bank and Plaid.
                </p>
              )}
            </div>
          )}
          {preview && (
            <div className="mt-2 border-t border-[var(--s-neutral)] pt-2">
              <p className="text-[11px] font-bold uppercase tracking-widest text-neutral-400">
                New in {preview.fotos === 1 ? "the photo" : `the ${preview.fotos} photos`} ·{" "}
                {preview.items.filter((i) => i.keep).length} de {preview.items.length}
              </p>
              {preview.last4Conflict && (
                <p className="mt-0.5 text-[11px] font-semibold text-amber-400">
                  Careful: the photos show different accounts (·{preview.last4Seen} and ·{preview.last4Conflict}). Check before saving.
                </p>
              )}
              {preview.balanceSeen != null && (
                <p className="mt-0.5 text-[11px] text-neutral-400">
                  The photo shows balance: <span className="font-barlow-condensed text-neutral-200">{money(preview.balanceSeen)}</span>
                  {balance != null && (
                    <>
                      {" "}· With these:{" "}
                      <span className="font-barlow-condensed text-sky-300">
                        {money(balNow + preview.items.filter((i) => i.keep).reduce((s, i) => s + i.amount, 0))}
                      </span>
                      {(() => {
                        const d =
                          Math.round(
                            (preview.balanceSeen -
                              (balNow + preview.items.filter((i) => i.keep).reduce((s, i) => s + i.amount, 0))) *
                              100,
                          ) / 100
                        return Math.abs(d) <= 0.005 ? (
                          <span className="font-bold text-[var(--n1-pos-2)]"> · Difference: $0.00 ✓</span>
                        ) : (
                          <span className="font-bold text-[var(--n1-v-f5b73f)]">
                            {" "}· Difference: {d < 0 ? "-$" : "$"}
                            {Math.abs(d).toFixed(2)} unexplained
                          </span>
                        )
                      })()}
                    </>
                  )}
                </p>
              )}
              {preview.last4Seen && last4Of(reg.name) && preview.last4Seen !== last4Of(reg.name) && (
                <p className="mt-0.5 text-[11px] font-semibold text-amber-400">
                  Careful: the photo looks like account ·{preview.last4Seen} and this register is ·{last4Of(reg.name)}.
                </p>
              )}
              {(preview.yaEnPlaid > 0 || preview.yaEscaneados > 0) && (
                <p className="mt-0.5 text-[11px] text-neutral-500">
                  Skipped {preview.yaEnPlaid + preview.yaEscaneados} already in the register (not duplicated).
                </p>
              )}
              {preview.items.some((i) => i.cross) && (
                <p className="mt-0.5 rounded-md bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-300">
                  ⚠️ {preview.items.filter((i) => i.cross).length} of these already appear in ANOTHER account (marked
                  below). If the photo belongs to that account, uncheck them so they are not counted twice. Nothing is
                  deleted automatically — you decide.
                </p>
              )}
              {preview.items.map((it, idx) => (
                <label key={idx} className="flex cursor-pointer items-center justify-between gap-2 border-t border-[var(--n1-n-6)] py-1.5 text-[12px] text-neutral-200">
                  <span className="flex min-w-0 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={it.keep}
                      onChange={(e) =>
                        setPreview((p) =>
                          p ? { ...p, items: p.items.map((x, i) => (i === idx ? { ...x, keep: e.target.checked } : x)) } : p,
                        )
                      }
                      className="size-4 shrink-0 accent-sky-500"
                    />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{it.description}</span>
                      <span className="block text-[10px] text-neutral-500">
                        {fmtFecha(it.date)}{it.pending ? " · Pending" : ""}
                      </span>
                      {it.cross && (
                        <span className="block text-[10px] font-bold text-amber-400">
                          ⚠️ Already in {it.cross} — save here anyway?
                        </span>
                      )}
                    </span>
                  </span>
                  <span className={cn("shrink-0 font-barlow-condensed tabular-nums", it.amount < 0 ? "text-[var(--n1-neg)]" : "text-[var(--n1-pos-2)]")}>
                    {it.amount < 0 ? "-" : "+"}${Math.abs(it.amount).toFixed(2)}
                  </span>
                </label>
              ))}
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={savePreview}
                  className="flex-1 rounded-lg bg-[var(--yellow)] py-2 text-[12px] font-extrabold text-black active:scale-[.99]"
                >
                  Save provisionals
                </button>
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="flex-1 rounded-lg border border-[var(--s-neutral)] py-2 text-[12px] font-bold text-neutral-300 active:scale-[.99]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===== Register (formato del Registro Unificado) ===== */}
      <div>
        {wide ? (
          <div className="flex px-0.5">
            <span className={BANK_HDR} style={{ width: "14%" }}>Date</span>
            <span className={BANK_HDR} style={{ width: "19%" }}>Description</span>
            <span className={BANK_HDR} style={{ width: "16%" }}>Category</span>
            <span className={BANK_HDR} style={{ width: "13%" }}>Bank</span>
            <span className={BANK_HDR} style={{ width: "17%" }}>Amount</span>
            <span className={BANK_HDR} style={{ width: "21%" }}>Balance</span>
          </div>
        ) : (
          <div className="flex px-0.5">
            <span className={BANK_HDR} style={{ width: "15%" }}>Date</span>
            <span className={BANK_HDR} style={{ width: "33%" }}>Description</span>
            <span className={BANK_HDR} style={{ width: "22%" }}>Amount</span>
            <span className={BANK_HDR} style={{ width: "30%" }}>Balance</span>
          </div>
        )}
        <div
          style={{
            maxHeight: "52vh",
            overflowY: "auto",
            overflowX: "hidden",
            overscrollBehavior: "contain",
            touchAction: "pan-y",
          }}
        >
          {rows.slice(0, 200).map((r) => {
            const editable = r.tx ? !!props.onEditBankTx : !!r.entry && !!props.onEditEntry
            const bankVal = bankByDate.get(r.date) ?? r.after
            return (
              <div
                key={r.key}
                onClick={
                  wide && editable
                    ? () => {
                        if (r.tx) props.onEditBankTx?.(r.tx as BankTx)
                        else props.onEditEntry?.(r.entry as CashFlowEntry)
                      }
                    : undefined
                }
                style={wide && editable ? { cursor: "pointer" } : undefined}
                className="flex w-full items-start border-b border-[var(--n1-v-1d1d28)] px-0.5 py-3 text-left"
              >
                <span style={{ width: wide ? "14%" : "15%" }} className="pr-1">
                  <span className="block whitespace-nowrap text-[12px] font-bold uppercase leading-tight text-[var(--ink)]">{fmtFecha(r.date)}</span>
                  <span className="block text-[9px] leading-tight text-neutral-500">{fmtWeekday(r.date)}</span>
                </span>
                <span
                  style={{ width: wide ? "19%" : "33%" }}
                  className="min-w-0 cursor-pointer overflow-hidden pr-1"
                  onClick={wide && !r.shotId ? undefined : (e) => togglePeek(e, r, bankVal)}
                >
                  <span
                    className="block break-words text-[12px] font-medium leading-tight text-[var(--ink)]"
                    style={
                      wide
                        ? undefined
                        : {
                            display: "-webkit-box",
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: "vertical",
                            overflow: "hidden",
                          }
                    }
                  >
                    {r.detail}
                  </span>
                  {r.shotId ? <ShotBadge /> : <PendingBadge pending={r.pending} />}
                  {r.receiptId && (
                    <button
                      type="button"
                      title="View attached receipt"
                      aria-label="View attached receipt"
                      onClick={(e) => {
                        e.stopPropagation()
                        setViewReceiptId(r.receiptId as string)
                      }}
                      className="ml-1 inline-block rounded bg-amber-500/15 px-1.5 py-px align-middle text-[12px] leading-tight"
                    >
                      🧾
                    </button>
                  )}
                </span>
                {wide && (
                  <span style={{ width: "16%" }} className="min-w-0 overflow-hidden pr-1">
                    <span className="flex items-start gap-1">
                      <span className="inline-block w-[19px] shrink-0 text-center text-[13px] leading-tight">{catIcon(r.category, r.detail)}</span>
                      <span className="truncate text-[11px] leading-tight text-neutral-300 md:whitespace-normal md:break-words">{r.category || "—"}</span>
                    </span>
                  </span>
                )}
                {wide && (
                  <span
                    style={{ width: "13%" }}
                    className="whitespace-nowrap pr-1 pt-px font-barlow-condensed text-[12.5px] font-medium tabular-nums text-neutral-200"
                  >
                    {money(bankVal)}
                  </span>
                )}
                <span
                  style={{ width: wide ? "17%" : "22%" }}
                  className={cn(
                    "whitespace-nowrap pr-1 pt-px font-barlow-condensed text-[13.5px] font-medium tabular-nums",
                    r.amount < 0 ? "text-[var(--n1-neg)]" : "text-[var(--n1-pos-2)]",
                  )}
                >
                  {r.amount < 0 ? "-" : "+"}${Math.abs(r.amount).toFixed(2)}
                </span>
                <span style={{ width: wide ? "21%" : "30%" }} className="whitespace-nowrap pt-px text-right font-barlow-condensed tabular-nums">
                  <span className="block text-[11px] leading-tight text-neutral-500">
                    {r.before < 0 ? "-$" : "$"}{Math.abs(r.before).toFixed(2)}
                  </span>
                  <span
                    className="block text-[13.5px] font-medium leading-tight"
                    style={{ color: saldoColorBank(r.after, balNow) }}
                  >
                    → {r.after < 0 ? "-$" : "$"}{Math.abs(r.after).toFixed(2)}
                  </span>
                </span>
              </div>
            )
          })}
          {rows.length === 0 && (
            <p className="px-1 py-3 text-[12px] text-neutral-500">
              {useBank ? "No bank movements yet." : "No movements yet. Press SYNC."}
            </p>
          )}
        </div>
        {peek && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setPeek(null)} />
            <div
              className="fixed z-50 w-[272px] max-w-[calc(100vw-16px)] rounded-xl border border-[var(--n1-v-3a3a52)] bg-[var(--n1-v-1d1d2b)] p-3 shadow-2xl"
              style={{
                left: Math.max(8, Math.min(peek.x - 24, (typeof window !== "undefined" ? window.innerWidth : 360) - 288)),
                top:
                  peek.y > (typeof window !== "undefined" ? window.innerHeight : 640) - 260
                    ? Math.max(8, peek.y - 228)
                    : peek.y + 16,
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[9px] font-bold uppercase tracking-widest text-neutral-500">
                  {fmtFecha(peek.date)} · {fmtWeekday(peek.date)}
                </p>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setPeek(null)}
                  className="-mr-1 -mt-1 px-1 text-[13px] leading-none text-neutral-400"
                >
                  ✕
                </button>
              </div>
              <p className="mt-0.5 break-words text-[12.5px] font-semibold leading-snug text-neutral-50">{peek.text}</p>
              <div className="mt-2 space-y-1 border-t border-[var(--n1-v-2c2c40)] pt-2 text-[11.5px]">
                <p className="flex items-center justify-between">
                  <span className="text-neutral-500">Category</span>
                  <span className="flex items-center gap-1 font-medium text-neutral-200">
                    <span className="inline-block w-[19px] text-center">{catIcon(peek.category, peek.text)}</span>
                    {peek.category || "—"}
                  </span>
                </p>
                {peek.notes ? (
                  <p className="flex items-start justify-between gap-2">
                    <span className="shrink-0 text-neutral-500">Comment</span>
                    <span className="text-right font-medium text-neutral-200">{peek.notes}</span>
                  </p>
                ) : null}
                <p className="flex items-center justify-between">
                  <span className="text-neutral-500">Bank (that day)</span>
                  <span className="font-barlow-condensed font-medium tabular-nums text-neutral-200">{money(peek.bank)}</span>
                </p>
                <p className="flex items-center justify-between">
                  <span className="text-neutral-500">Amount</span>
                  <span
                    className={cn(
                      "font-barlow-condensed font-semibold tabular-nums",
                      peek.amount < 0 ? "text-[var(--n1-neg)]" : "text-[var(--n1-pos-2)]",
                    )}
                  >
                    {peek.amount < 0 ? "-" : "+"}${Math.abs(peek.amount).toFixed(2)}
                  </span>
                </p>
              </div>
              {peekReceipt && (
                <button
                  type="button"
                  onClick={() => {
                    setPeek(null)
                    setViewReceiptId(peekReceipt.id)
                  }}
                  className="mt-2.5 w-full rounded-lg bg-[var(--ink)]/90 py-1.5 text-[12px] font-bold text-[var(--s0)]"
                >
                  🧾 View attached receipt
                </button>
              )}
              {((peek.tx && props.onEditBankTx) || (peek.entry && props.onEditEntry)) && (
                <button
                  type="button"
                  onClick={() => {
                    const p = peek
                    setPeek(null)
                    if (p.tx) props.onEditBankTx?.(p.tx as BankTx)
                    else if (p.entry) props.onEditEntry?.(p.entry as CashFlowEntry)
                  }}
                  className="mt-2.5 w-full rounded-lg bg-[var(--n1-v-26263a)] py-1.5 text-[12px] font-bold text-[var(--ink)]"
                >
                  Edit
                </button>
              )}
              {peek.shotId && peekShot?.source === "payment" && (
                <p className="mt-2 border-t border-[var(--n1-v-2c2c40)] pt-2 text-[11px] leading-snug text-sky-300">
                  {useBank
                    ? "Bill payment — recorded in Payables, so it shows here right away. When Plaid posts the real charge it replaces itself, with no duplicate. To undo it, remove the payment in Payables."
                    : "Bill payment — recorded in Payables. This account has no bank feed, so this entry is its record. To undo it, remove the payment in Payables."}
                </p>
              )}
              {peek.shotId && peekShot?.source !== "payment" && (
                <>
                  <p className="mt-2 border-t border-[var(--n1-v-2c2c40)] pt-2 text-[11px] leading-snug text-sky-300">
                    {useBank
                      ? "Screenshot provisional — it replaces itself when Plaid pulls in the real movement."
                      : isLyft
                        ? "Scanned Lyft record — kept as proof of the money that left Lyft (e.g.: to PayPal)."
                        : "Scanned record — this account has no bank feed, so the screenshot is its record."}
                  </p>
                  <button
                    type="button"
                    onClick={() => removeShot(peek.shotId as string)}
                    className="mt-2 w-full rounded-lg bg-[var(--n1-v-3a1d24)] py-1.5 text-[12px] font-bold text-[var(--n1-neg)]"
                  >
                    {useBank ? "Remove provisional" : "Remove record"}
                  </button>
                </>
              )}
            </div>
          </>
        )}
        {viewReceipt && (
          <div
            className="fixed inset-0 z-[60] flex flex-col bg-black/90 p-4"
            onClick={() => setViewReceiptId(null)}
          >
            <div className="flex items-center justify-between gap-2 pb-3">
              <p className="min-w-0 truncate text-[13px] font-bold text-[var(--ink)]">
                🧾 {viewReceipt.vendor} · {fmtFecha(viewReceipt.date)} · ${viewReceipt.amount.toFixed(2)}
              </p>
              <button
                type="button"
                onClick={() => setViewReceiptId(null)}
                className="shrink-0 rounded-lg bg-white/10 px-3 py-1.5 text-[12px] font-bold text-[var(--ink)]"
              >
                Close
              </button>
            </div>
            {viewReceipt.mimeType === "application/pdf" ? (
              <iframe
                src={`/api/receipt-image?id=${viewReceipt.imageId}`}
                title="Attached statement"
                className="min-h-0 flex-1 w-full rounded-lg border border-neutral-700 bg-white"
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={`/api/receipt-image?id=${viewReceipt.imageId}`}
                alt="Attached receipt"
                className="min-h-0 flex-1 object-contain"
                onClick={(e) => e.stopPropagation()}
              />
            )}
            <p className="pt-2 text-center text-[10.5px] text-neutral-400">
              {viewReceipt.mimeType === "application/pdf" ? "Attached statement (PDF)" : "Attached receipt"} — audit copy saved in the cloud.
            </p>
          </div>
        )}
        <div className="mt-1 flex items-center justify-between bg-[var(--n1-v-1b1b26)] px-2 py-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
            Today, {fmtFecha(today)} - Current balance
          </span>
          <span className="font-barlow-condensed text-[11px] font-bold tabular-nums text-[var(--ink)]">
            {balance == null ? "—" : money(balance)}
          </span>
        </div>
        {rows.length > 200 && (
          <p className="px-1 pt-1 text-[10px] text-neutral-600">Showing the 200 most recent movements of {rows.length}.</p>
        )}
      </div>

      {/* ===== Desglose del mes (transacciones reales) ===== */}
      {monthLines.length > 0 && (
        <div>
          <p className="px-1 pb-1 text-[11px] font-bold uppercase tracking-widest text-neutral-400">
            Breakdown · {monthLabel}
          </p>
          <div className="rounded-2xl border border-[var(--s-neutral)] bg-[var(--s1)] p-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="pb-1 text-[9px] font-bold uppercase tracking-widest text-neutral-500">Money in by category</p>
                {topCats(monthLines, 1).map(([c, v]) => (
                  <div key={c} className="flex items-center justify-between py-0.5">
                    <span className="flex min-w-0 items-center gap-1 text-[11px] text-neutral-300">
                      <span className="inline-block w-[19px] shrink-0 text-center">{catIcon(c, "")}</span>
                      <span className="truncate">{c}</span>
                    </span>
                    <span className="font-barlow-condensed text-[11px] font-semibold tabular-nums text-[var(--n1-pos-2)]">+${v.toFixed(2)}</span>
                  </div>
                ))}
                {topCats(monthLines, 1).length === 0 && <p className="text-[11px] text-neutral-600">—</p>}
              </div>
              <div>
                <p className="pb-1 text-[9px] font-bold uppercase tracking-widest text-neutral-500">Money out by category</p>
                {topCats(monthLines, -1).map(([c, v]) => (
                  <div key={c} className="flex items-center justify-between py-0.5">
                    <span className="flex min-w-0 items-center gap-1 text-[11px] text-neutral-300">
                      <span className="inline-block w-[19px] shrink-0 text-center">{catIcon(c, "")}</span>
                      <span className="truncate">{c}</span>
                    </span>
                    <span className="font-barlow-condensed text-[11px] font-semibold tabular-nums text-[var(--n1-neg)]">-${v.toFixed(2)}</span>
                  </div>
                ))}
                {topCats(monthLines, -1).length === 0 && <p className="text-[11px] text-neutral-600">—</p>}
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-[var(--s-neutral)] pt-2">
              <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Net flow for the month</span>
              <span
                className={cn(
                  "font-barlow-condensed text-[14px] font-bold tabular-nums",
                  inMonth - outMonth < 0 ? "text-[var(--n1-neg)]" : "text-[var(--n1-pos-2)]",
                )}
              >
                {inMonth - outMonth < 0 ? "-$" : "+$"}{Math.abs(inMonth - outMonth).toFixed(2)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Edición de una transacción bancaria de Citibank (página formal, mismo
 * diseño que la de Proyecciones). Guarda vía /api/bank/edit-tx en Supabase.
 */
export function BankTxEdit(props: {
  tx: BankTx
  onBack: () => void
  onSaved: () => void
}) {
  const tx = props.tx
  const [tipo, setTipo] = useState<"gasto" | "ingreso">(tx.amount >= 0 ? "ingreso" : "gasto")
  const [desc, setDesc] = useState(tx.detail || "")
  const [cat, setCat] = useState(tx.category || "")
  const [monto, setMonto] = useState(String(Math.abs(tx.amount || 0)))
  const [fecha, setFecha] = useState(String(tx.date || "").slice(0, 10))
  const [confirmDel, setConfirmDel] = useState(false)
  const [nota, setNota] = useState(tx.notes || "")
  const [splits, setSplits] = useState<TxSplit[] | null>(tx.splits && tx.splits.length ? tx.splits : null)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState("")

  const inputCls =
    "w-full rounded-xl border border-[var(--n1-border-3)] bg-[var(--s1)] px-3 py-2.5 font-barlow text-[13px] text-[var(--ink)] outline-none focus:border-[var(--ink)]/60"
  const labelCls = "mb-1 block text-[10px] font-bold uppercase tracking-widest text-neutral-500"

  async function guardar() {
    const amt = parseFloat(monto.replace(/[^0-9.]/g, ""))
    if (!desc.trim()) return setErr("Description is missing.")
    if (!amt || amt <= 0) return setErr("Amount is missing.")
    if (!fecha) return setErr("Date is missing.")
    const resolved = resolveSplitsForSave(splits, amt, cat.trim() || (tipo === "ingreso" ? "Income" : "Other"))
    if (!resolved.ok) return setErr(resolved.error)
    setSaving(true)
    setErr("")
    try {
      const r = await fetch("/api/bank/edit-tx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transaction_id: tx.transaction_id,
          description: desc.trim(),
          category: resolved.category,
          splits: resolved.splits ?? null,
          notes: nota.trim(),
          amount: tipo === "ingreso" ? amt : -amt,
          date: fecha,
        }),
      })
      if (!r.ok) throw new Error("save failed")
      props.onSaved()
    } catch {
      setErr("Could not save. Try again.")
      setSaving(false)
    }
  }

  async function eliminar() {
    if (!confirmDel) return setConfirmDel(true)
    setSaving(true)
    try {
      const r = await fetch("/api/bank/edit-tx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transaction_id: tx.transaction_id, delete: true }),
      })
      if (!r.ok) throw new Error("delete failed")
      props.onSaved()
    } catch {
      setErr("Could not delete. Try again.")
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={props.onBack} className="self-start text-[12px] font-bold text-[var(--ink)]">
        ← Register
      </button>
      <p className="text-[15px] font-extrabold uppercase tracking-wide text-[var(--ink)]">Edit transaction</p>

      <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--n1-border-3)] bg-[var(--s1)] p-1">
        {(["gasto", "ingreso"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTipo(t)}
            className={cn(
              "rounded-lg py-2 text-[13px] font-bold",
              tipo === t
                ? t === "gasto"
                  ? "bg-[var(--n1-neg)] text-[var(--ink)]"
                  : "bg-[var(--n1-pos-2)] text-[var(--ink)]"
                : "text-neutral-400",
            )}
          >
            {t === "gasto" ? "Expense" : "Income"}
          </button>
        ))}
      </div>

      <div>
        <label className={labelCls}>Description</label>
        <input className={inputCls} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Name / detail" />
      </div>

      {tipo === "gasto" && splits === null && (
        <div>
          <label className={labelCls}>Category</label>
          <div className="flex flex-wrap gap-1.5">
            {EXPENSE_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCat(c)}
                className={cn(
                  "rounded-full border px-2.5 py-1.5 text-[11px] font-semibold",
                  cat === c
                    ? "border-[var(--ink)]/60 bg-[var(--ink)]/10 text-neutral-50"
                    : "border-[var(--n1-border-3)] bg-[var(--s1)] text-neutral-400",
                )}
              >
                {catIcon(c, "")} {c}
              </button>
            ))}
          </div>
        </div>
      )}

      {tipo === "ingreso" && splits === null && (
        <div>
          <label className={labelCls}>Category</label>
          <input className={inputCls} value={cat} onChange={(e) => setCat(e.target.value)} placeholder="Income" />
        </div>
      )}

      {/* División por categorías estilo Quicken (Miguel, 2026-11-09):
          la misma transacción repartida en varias categorías. */}
      <SplitEditor
        key={tx.transaction_id || tx.detail}
        kind={tipo === "ingreso" ? "income" : "expense"}
        total={parseFloat(monto.replace(/[^0-9.]/g, "")) || 0}
        initialCategory={cat}
        splits={splits}
        onChange={setSplits}
      />

      <div>
        <label className={labelCls}>Comment · origin / destination</label>
        <textarea
          className={inputCls}
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          rows={2}
          placeholder="E.g.: Origin: Lyft → PayPal · Transfer PayPal → Citibank"
        />
      </div>

      <div>
        <label className={labelCls}>Amount</label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[15px] text-neutral-500">$</span>
          <input
            className={cn(inputCls, "pl-7 font-barlow-condensed text-[16px] font-bold tabular-nums")}
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            inputMode="decimal"
            placeholder="0.00"
          />
        </div>
      </div>

      <div>
        <label className={labelCls}>Date</label>
        <input type="date" className={inputCls} value={fecha} onChange={(e) => setFecha(e.target.value)} />
        {fecha && <p className="mt-1 text-[11px] text-neutral-500">{fmtWeekday(fecha)}</p>}
      </div>

      {err && <p className="text-[12px] font-semibold text-[var(--n1-neg)]">{err}</p>}

      <button
        type="button"
        disabled={saving}
        onClick={guardar}
        className="mt-1 rounded-xl bg-[var(--yellow)] py-3 text-[14px] font-extrabold uppercase tracking-wide text-black disabled:opacity-50"
      >
        {saving ? "Saving…" : "Save"}
      </button>
      <button
        type="button"
        disabled={saving}
        onClick={eliminar}
        className={cn(
          "rounded-xl border py-2.5 text-[12px] font-bold uppercase tracking-wide disabled:opacity-50",
          confirmDel ? "border-[var(--n1-neg)] bg-[var(--n1-neg)] text-[var(--ink)]" : "border-[var(--n1-border-3)] text-[var(--n1-neg)]",
        )}
      >
        {confirmDel ? "Are you sure? Tap again to delete" : "Delete"}
      </button>
    </div>
  )
}

export function AddAccountModal(props: {
  onClose: () => void
  onSave: (input: {
    name: string
    kind: "bank" | "card"
    limit?: number | null
    dueDay?: number | null
    balance?: number | null
  }) => void
}) {
  const [name, setName] = useState("")
  const [kind, setKind] = useState<"bank" | "card">("bank")
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3">
      <div className="w-full max-w-md rounded-2xl border border-[var(--s-neutral)] bg-[var(--s1)] p-4">
        <p className="mb-3 text-[14px] font-bold text-[var(--ink)]">Add account</p>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Name"
          className="mb-2 w-full rounded-xl border border-[var(--s-neutral)] bg-[var(--s1)] px-3 py-2 text-[13px] text-[var(--ink)]"
        />
        <div className="mb-3 flex gap-2">
          <button
            type="button"
            onClick={() => setKind("bank")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-[12px] font-bold",
              kind === "bank" ? "bg-[var(--ink)] text-[var(--s0)]" : "bg-[var(--s-neutral)] text-neutral-400",
            )}
          >
            Bank
          </button>
          <button
            type="button"
            onClick={() => setKind("card")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-[12px] font-bold",
              kind === "card" ? "bg-[var(--ink)] text-[var(--s0)]" : "bg-[var(--s-neutral)] text-neutral-400",
            )}
          >
            Card
          </button>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={props.onClose}
            className="flex-1 rounded-xl border border-[var(--s-neutral)] py-2 text-[13px] font-bold text-neutral-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (!name.trim()) return
              props.onSave({ name: name.trim(), kind })
              setName("")
            }}
            className="flex-1 rounded-xl bg-[var(--ink)] py-2 text-[13px] font-bold text-[var(--s0)]"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  )
}

export function TransfersReport(props: {
  report: TransferReport
  onBack: () => void
}) {
  const pairs = props.report?.pairs || []
  const open = (props.report?.unmatchedOut?.length || 0) + (props.report?.unmatchedIn?.length || 0)
  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={props.onBack} className="self-start text-[12px] font-bold text-[var(--ink)]">
        ← Back
      </button>
      <p className="text-[14px] font-bold text-[var(--ink)]">Transfers</p>
      <p className="text-[12px] text-neutral-400">
        {pairs.length} matched · {open} open
      </p>
      <div className="space-y-1">
        {pairs.slice(0, 50).map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-[var(--s-neutral)] bg-[var(--s1)] px-3 py-2 text-[12px] text-neutral-200"
          >
            <p className="font-bold">{money(p.amount)}</p>
            <p className="text-[11px] text-neutral-400">{p.originLabel}</p>
            <p className="font-barlow-condensed text-[10px] text-neutral-500">
              {p.outDate} → {p.inDate}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}
