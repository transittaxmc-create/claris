"use client"

/**
 * EL LIBRO — shell. Its OWN 5-tab bar (Inicio · Bandeja · Registro ·
 * Cuentas · Más); Más = Entry, Statements, Reconciliation, Payroll,
 * Fiscal/CPA, Month close, Audit. Fixed "‹ Copiloto" exit top-left;
 * the ⋯ on every screen opens that screen's reference (manual).
 * The Copiloto bottom nav is hidden while the Book is open (same
 * pattern as the CRM).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { BarChart3, BookOpen, Download, Home, Inbox, Landmark, Lock, MoreHorizontal, Plus, Scale, Shield, User, X } from "lucide-react"
import { LibroProvider, useLibro } from "@/lib/libro/store"
import { currentPeriod } from "@/lib/libro/ledger"
import { T, MANUALS, ToastProvider, type Scope } from "./libro-ui"
import { LibroHome } from "./libro-home"
import { LibroRegister } from "./libro-register"
import { LibroEntry } from "./libro-entry"
import { LibroInbox } from "./libro-inbox"
import { LibroAccounts, ScanSheet } from "./libro-accounts"
import { LibroRecon } from "./libro-recon"
import { LibroStatements } from "./libro-statements"
import { LibroClose, LibroPayroll, LibroFiscal, LibroAudit } from "./libro-more-screens"

export type LibroScreen =
  | "home" | "intray" | "register" | "receivables"
  | "entry" | "recon" | "statements" | "close" | "payroll" | "fiscal" | "audit"

// Dixie fix #9: `sub` is a function of the CURRENT period's label
// (currentPeriod(state)) — no month is ever hardcoded here; the header
// always names the period the Book is actually in.
const HEAD: Record<LibroScreen, { title: string; sub: (periodLabel: string) => string; manual: string }> = {
  home: { title: "Book · Home", sub: (p) => `${p} · how the month is going and what needs you`, manual: "home" },
  register: { title: "Register", sub: () => "Every movement, like a bank ledger · tap a row to see its journal entry", manual: "register" },
  entry: { title: "Entry", sub: () => "Simple mode: you pick type, unit, amount and account — the system builds the Debits/Credits", manual: "entry" },
  receivables: { title: "Receivables & Payables", sub: () => "Closed days wait here · nothing posts to the Register until the bank pays and it matches", manual: "receivables" },
  intray: { title: "Inbox", sub: () => "Everything comes in here · nothing reaches the book without your approval", manual: "intray" },
  recon: { title: "Reconciliation", sub: () => "Bank ↔ book · anything doubtful never closes on its own: you confirm it", manual: "recon" },
  statements: { title: "Statements · Reports", sub: (p) => `Profit & Loss, Balance and Cash by unit and consolidated · ${p}`, manual: "statements" },
  close: { title: "Month close", sub: (p) => `${p} · the lock goes on safely`, manual: "close" },
  payroll: { title: "Owner draws / Payroll", sub: () => "Your pay is equity, never an expense · the driver structure is ready", manual: "payroll" },
  fiscal: { title: "Fiscal / CPA package", sub: () => "Year 2026 · the package builds itself from the book", manual: "fiscal" },
  audit: { title: "Audit", sub: () => "Every action on the book leaves a trace · who, what, when · it cannot be edited or deleted", manual: "audit" },
}

const MORE_ITEMS: { key: LibroScreen; icon: React.ReactNode; label: string }[] = [
  { key: "entry", icon: <Plus size={19} />, label: "Entry (simple mode)" },
  { key: "statements", icon: <BarChart3 size={19} />, label: "Statements · Reports" },
  { key: "recon", icon: <Scale size={19} />, label: "Reconciliation" },
  { key: "payroll", icon: <User size={19} />, label: "Payroll · Owner draws" },
  { key: "fiscal", icon: <Shield size={19} />, label: "Taxes · CPA package" },
  { key: "close", icon: <Lock size={19} />, label: "Month close" },
  { key: "audit", icon: <BookOpen size={19} />, label: "Audit" },
]

function LibroShell({ onExit }: { onExit: () => void }) {
  const { state, exportBook, saveError, loadError } = useLibro()
  const [screen, setScreen] = useState<LibroScreen>("home")
  const [scope, setScope] = useState<Scope>("all")
  const [moreOpen, setMoreOpen] = useState(false)
  const [manualKey, setManualKey] = useState<string | null>(null)
  const [scanOpen, setScanOpen] = useState(false)
  const [openEntryId, setOpenEntryId] = useState<string | null>(null)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  const toast = useCallback((msg: string) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(null), 3600)
  }, [])

  const historyRef = useRef<LibroScreen[]>([])
  const go = useCallback((s: string) => {
    setScreen((cur) => { if (cur !== s) historyRef.current.push(cur); return s as LibroScreen })
    setMoreOpen(false)
  }, [])
  const goBack = useCallback(() => {
    const prev = historyRef.current.pop()
    if (prev) setScreen(prev)
    else onExit()
  }, [onExit])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setMoreOpen(false); setManualKey(null); setScanOpen(false) }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const inboxPending = useMemo(
    () => state.inbox.filter((i) => i.status === "pending" || i.status === "duplicate" || i.status === "currency_review").length,
    [state.inbox],
  )
  const inMore = MORE_ITEMS.some((m) => m.key === screen)
  const head = HEAD[screen]
  const periodLabel = currentPeriod(state).label
  const manual = manualKey ? MANUALS[manualKey] : null

  const barBtn = (active: boolean) => ({
    color: active ? T.cobalt : T.sub,
  })

  return (
    <ToastProvider value={toast}>
      <div className="flex h-full min-h-0 flex-col" style={{ background: T.bg, color: T.text }}>
        {/* Header: ‹ Copiloto exit + title + ⋯ reference */}
        <div className="shrink-0 px-3 pb-2 pt-3">
          <button type="button" onClick={goBack} className="mb-1.5 flex min-h-[44px] items-center gap-1 rounded-full border px-3 text-[14px] font-bold"
            style={{ borderColor: T.border, color: T.text, background: T.s1 }}>
            ‹ {screen === "home" ? "Copiloto" : "Back"}
          </button>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-[21px] font-extrabold leading-tight">{head.title}</h2>
              <p className="text-[13px] leading-snug" style={{ color: T.sub }}>{head.sub(periodLabel)}</p>
            </div>
            <button type="button" aria-label="Reference for this screen" onClick={() => setManualKey(head.manual)}
              className="flex size-11 shrink-0 items-center justify-center rounded-full border text-[18px]"
              style={{ borderColor: T.border, color: T.text, background: T.s1 }}>
              <MoreHorizontal size={20} />
            </button>
          </div>
        </div>

        {(saveError || loadError) && (
          <div role="alert" className="mx-3 mb-2 rounded-xl border p-3 text-[14px] font-semibold" style={{ borderColor: T.red, background: T.s0, color: T.text }}>
            {saveError ?? loadError}
          </div>
        )}
        <main className="min-h-0 flex-1 overflow-y-auto overflow-x-clip px-3 pb-4">
          {screen === "home" && <LibroHome scope={scope} setScope={setScope} go={go} />}
          {screen === "register" && <LibroRegister scope={scope} setScope={setScope} openEntryId={openEntryId} setOpenEntryId={setOpenEntryId} />}
          {screen === "entry" && <LibroEntry go={go} />}
          {screen === "receivables" && <LibroAccounts />}
          {screen === "intray" && <LibroInbox openScan={() => setScanOpen(true)} />}
          {screen === "recon" && <LibroRecon go={go} />}
          {screen === "statements" && <LibroStatements scope={scope} setScope={setScope} />}
          {screen === "close" && <LibroClose />}
          {screen === "payroll" && <LibroPayroll />}
          {screen === "fiscal" && <LibroFiscal />}
          {screen === "audit" && <LibroAudit />}
        </main>

        {/* The Book's OWN bottom bar */}
        <nav className="flex shrink-0 items-stretch gap-1 border-t px-1 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2"
          style={{ background: T.s0, borderColor: T.border }} aria-label="Book">
          {([
            { key: "home" as LibroScreen, icon: <Home size={19} />, label: "Home" },
            { key: "intray" as LibroScreen, icon: <Inbox size={19} />, label: "Inbox", badge: inboxPending },
            { key: "register" as LibroScreen, icon: <BookOpen size={19} />, label: "Register" },
            { key: "receivables" as LibroScreen, icon: <Landmark size={19} />, label: "Accounts" },
          ]).map((b) => (
            <button key={b.key} type="button" onClick={() => go(b.key)}
              className="relative flex min-h-[44px] min-w-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-1"
              style={barBtn(screen === b.key)}>
              <span className="text-[19px] leading-none">{b.icon}</span>
              <span className="text-[12px] font-semibold">{b.label}</span>
              {b.badge ? (
                <span className="absolute right-2 top-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold" style={{ background: T.yellow, color: T.s0 }}>{b.badge}</span>
              ) : null}
            </button>
          ))}
          <button type="button" onClick={() => setMoreOpen(true)}
            className="flex min-h-[44px] min-w-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-1"
            style={barBtn(inMore)}>
            <MoreHorizontal size={19} />
            <span className="text-[12px] font-semibold">More</span>
          </button>
        </nav>

        {/* Book · More sheet */}
        {moreOpen && (
          <div role="dialog" aria-modal="true" aria-label="Book more" className="fixed inset-0 z-50 flex flex-col justify-end bg-black/70" onClick={() => setMoreOpen(false)}>
            <div className="rounded-t-3xl border p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" style={{ background: T.s1, borderColor: T.border }} onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-[18px] font-extrabold">Book · More</h3>
                  <p className="text-[13px]" style={{ color: T.sub }}>Everything else in the Book. The ⋯ at the top of each screen opens its own reference.</p>
                </div>
                <button type="button" onClick={() => setMoreOpen(false)} aria-label="Close" className="flex size-11 items-center justify-center rounded-full border" style={{ borderColor: T.border, color: T.text }}><X size={18} /></button>
              </div>
              <div className="mt-3 flex flex-col gap-1.5">
                {MORE_ITEMS.map((m) => (
                  <button key={m.key} type="button" onClick={() => go(m.key)}
                    className="flex min-h-[48px] items-center gap-3 rounded-2xl border px-3 text-left text-[15px] font-semibold"
                    style={{ borderColor: screen === m.key ? T.cobalt : T.border, background: T.s2, color: T.text }}>
                    <span className="flex w-6 justify-center">{m.icon}</span> {m.label}
                  </button>
                ))}
                <button type="button" onClick={() => { exportBook("json"); toast("Book copy downloaded (JSON) — keep it safe.") }}
                  className="flex min-h-[48px] items-center gap-3 rounded-2xl border px-3 text-left text-[15px] font-semibold"
                  style={{ borderColor: T.border, background: T.s2, color: T.text }}>
                  <span className="flex w-6 justify-center"><Download size={19} /></span> Export book copy (JSON)
                </button>
                <button type="button" onClick={() => { exportBook("csv"); toast("Register downloaded (CSV).") }}
                  className="flex min-h-[48px] items-center gap-3 rounded-2xl border px-3 text-left text-[15px] font-semibold"
                  style={{ borderColor: T.border, background: T.s2, color: T.text }}>
                  <span className="flex w-6 justify-center"><Download size={19} /></span> Export register (CSV)
                </button>
                <button type="button" onClick={onExit}
                  className="flex min-h-[48px] items-center gap-3 rounded-2xl border px-3 text-left text-[15px] font-semibold"
                  style={{ borderColor: T.border, background: T.s2, color: T.text }}>
                  <span className="w-6 text-center">‹</span> Exit the Book · back to Copiloto
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Per-screen manual (⋯) */}
        {manual && (
          <div role="dialog" aria-modal="true" aria-label="Screen manual" className="fixed inset-0 z-50 flex flex-col justify-end bg-black/70" onClick={() => setManualKey(null)}>
            <div className="max-h-[82vh] overflow-y-auto rounded-t-3xl border p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" style={{ background: T.s1, borderColor: T.border }} onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between">
                <h3 className="text-[18px] font-extrabold">{manual.title}</h3>
                <button type="button" onClick={() => setManualKey(null)} aria-label="Close" className="flex size-11 items-center justify-center rounded-full border" style={{ borderColor: T.border, color: T.text }}><X size={18} /></button>
              </div>
              <p className="text-[13px]" style={{ color: T.sub }}>This screen's manual: how it comes in, how it posts, where it goes.</p>
              {manual.body.map((s) => (
                <div key={s.h} className="mt-3">
                  <h4 className="text-[15px] font-bold" style={{ color: T.text }}>{s.h}</h4>
                  <p className="text-[14px] leading-snug" style={{ color: T.sub }}>{s.p}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {scanOpen && <ScanSheet onClose={() => setScanOpen(false)} />}

        {toastMsg && (
          <div className="fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[60] rounded-2xl px-4 py-3 text-[14px] font-semibold shadow-lg"
            style={{ background: T.s2, color: T.text, border: `1px solid ${T.border}` }}>
            {toastMsg}
          </div>
        )}
      </div>
    </ToastProvider>
  )
}

export function LibroApp({ onExit }: { onExit: () => void }) {
  return (
    <LibroProvider>
      <LibroShell onExit={onExit} />
    </LibroProvider>
  )
}
