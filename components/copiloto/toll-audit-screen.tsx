"use client"

import { useMemo, useRef, useState } from "react"
import { Camera, Loader2, Trash2, CircleCheck, AlertTriangle, CircleAlert, Info, ScanLine, Copy, Check, Upload } from "lucide-react"
import { cn } from "@/lib/utils"
import type { Trip } from "./types"
import type { TollCharge } from "@/app/api/scan-toll-statement/route"
import { gpsTollsFromTrips, gpsTollsFromShiftDiary, auditTolls, auditReportText, type AuditStatus } from "./toll-audit"
import { loadShiftTolls } from "./shift-tolls"
import { FINANCE_SYNCED_EVENT } from "./finance-sync"
import { dedupeByRef } from "./toll-audit"
import { currentEzpassBill, fridayOfWeek } from "./ezpass-weekly"
import { loadOpenBills, saveOpenBills, applyPayment } from "./open-bills-store"

const STORE_KEY = "claris_toll_statement_charges_v1"

function shrink(file: File, maxDim = 1600): Promise<{ image: string; mimeType: string }> {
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
      img.onerror = () => reject(new Error("Could not read image"))
      img.src = String(e.target?.result || "")
    }
    reader.onerror = () => reject(new Error("Could not read file"))
    reader.readAsDataURL(file)
  })
}

function loadCharges(): TollCharge[] {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    const arr = JSON.parse(raw || "[]")
    return Array.isArray(arr) ? arr.filter((c) => c && typeof c.amount === "number") : []
  } catch {
    return []
  }
}

const STATUS_META: Record<AuditStatus, { label: string; icon: typeof Info; cls: string }> = {
  matched: { label: "MATCHED", icon: CircleCheck, cls: "text-[#34D17B] border-[rgba(52,209,123,0.35)] bg-[rgba(52,209,123,0.08)]" },
  duplicate: { label: "DUPLICATE?", icon: CircleAlert, cls: "text-[#FF5D6C] border-[rgba(255,93,108,0.35)] bg-[rgba(255,93,108,0.08)]" },
  unmatched_statement: { label: "NO GPS MATCH", icon: AlertTriangle, cls: "text-[#F1F5FB] border-[rgba(241,245,251,0.18)] bg-[rgba(241,245,251,0.04)]" },
  unmatched_gps: { label: "NOT ON STATEMENT", icon: Info, cls: "text-[#F1F5FB]/70 border-[rgba(241,245,251,0.12)] bg-[rgba(241,245,251,0.03)]" },
}

export function TollAuditScreen({ trips }: { trips: Trip[] }) {
  const [charges, setCharges] = useState<TollCharge[]>(loadCharges)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [okMsg, setOkMsg] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [payAmt, setPayAmt] = useState("")
  const [billTick, setBillTick] = useState(0)
  const fileRef = useRef<HTMLInputElement>(null)
  const uploadRef = useRef<HTMLInputElement>(null)

  const gpsTolls = useMemo(
    () => [...gpsTollsFromTrips(trips), ...gpsTollsFromShiftDiary(loadShiftTolls())],
    [trips]
  )
  const audit = useMemo(() => auditTolls(charges, gpsTolls), [charges, gpsTolls])
  const gpsTotal = useMemo(() => gpsTolls.reduce((s, g) => s + (g.amount || 0), 0), [gpsTolls])
  const weeklyBill = useMemo(() => currentEzpassBill(), [gpsTolls, billTick])

  function payBill(full: boolean) {
    if (!weeklyBill || weeklyBill.remaining <= 0) return
    const amount = full ? weeklyBill.remaining : Number(payAmt)
    if (!Number.isFinite(amount) || amount <= 0) return
    const today = new Date().toISOString().slice(0, 10)
    const { bills: next } = applyPayment(loadOpenBills(), {
      amount: Math.min(amount, weeklyBill.remaining),
      date: today,
      note: "E-ZPass weekly",
      billId: `ezpass-weekly-${weeklyBill.friday}`,
    })
    saveOpenBills(next)
    setPayAmt("")
    setBillTick((t) => t + 1)
  }

  function persist(next: TollCharge[]) {
    setCharges(next)
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(dedupeByRef(next).charges))
      window.dispatchEvent(new Event(FINANCE_SYNCED_EVENT))
    } catch {}
  }

  async function scan(file: File) {
    setScanning(true)
    setError(null)
    setOkMsg(null)
    try {
      const { image, mimeType } = await shrink(file)
      const res = await fetch("/api/scan-toll-statement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image, mimeType }),
      })
      const json = await res.json()
      if (!res.ok || !json?.success) throw new Error(json?.error || "Could not analyze statement")
      const found: TollCharge[] = json.result?.charges || []
      if (found.length === 0) {
        setError("No toll charges found in the image. Try a clearer screenshot.")
        return
      }
      persist([...charges, ...found])
      setOkMsg(`${found.length} charges added from statement.`)
      window.setTimeout(() => setOkMsg(null), 3000)
    } catch (err) {
      setError(String((err as Error)?.message || err))
    } finally {
      setScanning(false)
      if (fileRef.current) fileRef.current.value = ""
    }
  }

  function clearStatement() {
    persist([])
  }

  async function copyReport() {
    try {
      await navigator.clipboard.writeText(auditReportText(audit))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setError("Could not copy report")
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="shrink-0 border-b border-[rgba(241,245,251,0.1)] bg-[#0F1E36] px-4 py-3 sm:px-8">
        <h1 className="font-barlow-condensed text-xl font-bold tracking-wide text-[#F1F5FB]">TOLL AUDIT</h1>
        <p className="text-[11px] text-[#F1F5FB]/50">E-ZPass statement vs your GPS toll log — catch duplicates.</p>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-8">
        {/* Weekly E-ZPass bill — due Friday */}
        {weeklyBill && weeklyBill.total > 0 && (
          <section className="rounded-2xl border border-[rgba(241,245,251,0.1)] bg-[#0F1D33] p-3">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[11px] font-bold tracking-wide text-[#F1F5FB]">E-ZPASS · DUE FRIDAY {weeklyBill.friday.slice(5)}</span>
              <span className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-black uppercase",
                weeklyBill.status === "paid" ? "bg-[rgba(52,209,123,0.15)] text-[#34D17B]" : weeklyBill.status === "partial" ? "bg-[rgba(241,245,251,0.1)] text-[#F1F5FB]/80" : "bg-[rgba(241,245,251,0.07)] text-[#F1F5FB]/60"
              )}>
                {weeklyBill.status}
              </span>
            </div>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-[10px] text-[#F1F5FB]/50">Week total</p>
                <p className="font-barlow-condensed text-xl font-bold text-[#F1F5FB]">${weeklyBill.total.toFixed(2)}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-[#F1F5FB]/50">Remaining</p>
                <p className="font-barlow-condensed text-xl font-bold text-[#F1F5FB]">${weeklyBill.remaining.toFixed(2)}</p>
              </div>
            </div>
            {weeklyBill.remaining > 0 && (
              <div className="mt-2 flex gap-2">
                <input
                  value={payAmt}
                  onChange={(e) => setPayAmt(e.target.value.replace(/[^0-9.]/g, ""))}
                  placeholder="Partial $"
                  inputMode="decimal"
                  className="min-h-[44px] w-24 rounded-lg border border-[rgba(241,245,251,0.1)] bg-[#08111F] px-2 py-1.5 text-sm text-[#F1F5FB] placeholder:text-[#F1F5FB]/35"
                />
                <button
                  type="button"
                  onClick={() => payBill(false)}
                  disabled={!Number(payAmt) || Number(payAmt) <= 0}
                  className="min-h-[44px] rounded-lg border border-[rgba(241,245,251,0.1)] bg-transparent px-3 py-1.5 text-[11px] font-bold text-[#F1F5FB] disabled:opacity-40"
                >
                  Pay partial
                </button>
                <button
                  type="button"
                  onClick={() => payBill(true)}
                  className="min-h-[44px] flex-1 rounded-lg bg-[#FFC11A] px-3 py-1.5 text-[11px] font-black text-[#08111F]"
                >
                  Pay ${weeklyBill.remaining.toFixed(2)}
                </button>
              </div>
            )}
          </section>
        )}

        {/* GPS log (automatic) */}
        <section className="rounded-2xl border border-[rgba(241,245,251,0.1)] bg-[#0F1D33] p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-wide text-[#F1F5FB]/60">GPS TOLL LOG · AUTOMATIC</span>
            <span className="font-barlow-condensed text-base font-bold text-[#F1F5FB]">
              {gpsTolls.length} × ${gpsTotal.toFixed(2)}
            </span>
          </div>
          {gpsTolls.length === 0 ? (
            <p className="text-[11px] text-[#F1F5FB]/45">No tolls detected yet. They appear automatically when you drive through one with the shift on.</p>
          ) : (
            <div className="space-y-1">
              {gpsTolls.map((g) => (
                <div key={g.id} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="min-w-0 flex-1 truncate text-[#F1F5FB]/80">
                    <span className="text-[#F1F5FB]/45">{g.date.slice(5)} {g.time}</span> · {g.plaza}
                    {g.platform === "SHIFT" && (
                      <span className="ml-1.5 rounded border border-[rgba(241,245,251,0.15)] bg-[rgba(241,245,251,0.06)] px-1 py-px align-middle text-[8.5px] font-bold tracking-wide text-[#F1F5FB]/60">SHIFT</span>
                    )}
                  </span>
                  <span className="shrink-0 font-barlow-condensed text-[13px] font-bold text-[#F1F5FB]">
                    {g.amount != null ? `$${g.amount.toFixed(2)}` : "—"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Scan statement */}
        <section className="rounded-2xl border border-[rgba(241,245,251,0.1)] bg-[#0F1D33] p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-wide text-[#F1F5FB]/60">E-ZPASS STATEMENT · SCAN</span>
            {charges.length > 0 && (
              <button type="button" onClick={clearStatement} className="flex min-h-[44px] items-center gap-1 text-[11px] font-semibold text-[#FF5D6C]">
                <Trash2 className="size-3.5" /> Clear
              </button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void scan(f)
            }}
          />
          <input
            ref={uploadRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void scan(f)
              e.target.value = ""
            }}
          />
          <button
            type="button"
            disabled={scanning}
            onClick={() => fileRef.current?.click()}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1E3558] px-4 py-3 text-sm font-black text-[#F1F5FB] disabled:opacity-50"
          >
            {scanning ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
            {scanning ? "Reading statement…" : "Take photo of E-ZPass statement"}
          </button>
          <button
            type="button"
            disabled={scanning}
            onClick={() => uploadRef.current?.click()}
            className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[rgba(241,245,251,0.1)] bg-transparent px-4 py-3 text-sm font-black text-[#F1F5FB] disabled:opacity-50"
          >
            <Upload className="size-4" />
            Upload statement photo
          </button>
          {error && <p className="mt-2 text-[11px] font-semibold text-[#FF5D6C]">{error}</p>}
          {okMsg && <p className="mt-2 text-[11px] font-semibold text-[#34D17B]">{okMsg}</p>}
          {charges.length > 0 && (
            <div className="mt-2 space-y-1">
              {charges.map((c, i) => (
                <div key={i} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="min-w-0 flex-1 truncate text-[#F1F5FB]/80">
                    <span className="text-[#F1F5FB]/45">{c.date.slice(5)} {c.time}</span> · {c.plaza}
                  </span>
                  <span className="shrink-0 font-barlow-condensed text-[13px] font-bold text-[#F1F5FB]">${c.amount.toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Reconciliation */}
        {charges.length > 0 && (
          <section className="rounded-2xl border border-[rgba(241,245,251,0.1)] bg-[#0F1D33] p-3">
            <div className="mb-2 flex items-center gap-2">
              <ScanLine className="size-4 text-[#F1F5FB]/60" />
              <span className="text-[11px] font-bold tracking-wide text-[#F1F5FB]/60">RECONCILIATION</span>
              <button
                type="button"
                onClick={copyReport}
                className="ml-auto flex min-h-[44px] items-center gap-1 rounded-lg border border-[rgba(241,245,251,0.1)] bg-[#08111F] px-2 py-1 text-[10px] font-bold text-[#F1F5FB]/70"
              >
                {copied ? <Check className="size-3 text-[#34D17B]" /> : <Copy className="size-3" />}
                {copied ? "Copied" : "Copy report"}
              </button>
            </div>
            {audit.merged > 0 && (
              <p className="mb-2 text-[10px] text-[#F1F5FB]/50">{audit.merged} re-scanned charge{audit.merged === 1 ? "" : "s"} merged by reference number (not duplicates).</p>
            )}
            <div className="mb-3 grid grid-cols-4 gap-1.5 text-center">
              {(
                [
                  ["Matched", audit.matched, "text-[#34D17B]"],
                  ["Duplicate?", audit.duplicates, "text-[#FF5D6C]"],
                  ["No GPS", audit.unmatchedStatement, "text-[#F1F5FB]"],
                  ["Not billed", audit.unmatchedGps, "text-[#F1F5FB]/60"],
                ] as const
              ).map(([label, n, cls]) => (
                <div key={label} className="rounded-xl border border-[rgba(241,245,251,0.1)] bg-[#08111F] px-1 py-2">
                  <p className={cn("font-barlow-condensed text-base font-bold", cls)}>{n}</p>
                  <p className="text-[9px] font-bold uppercase tracking-wide text-[#F1F5FB]/50">{label}</p>
                </div>
              ))}
            </div>
            <div className="mb-2 flex items-center justify-between rounded-xl border border-[rgba(241,245,251,0.1)] bg-[#08111F] px-3 py-2 text-[11px]">
              <span className="text-[#F1F5FB]/55">Statement total</span>
              <span className="font-barlow-condensed text-sm font-bold text-[#F1F5FB]">${audit.statementTotal.toFixed(2)}</span>
            </div>
            <div className="mb-3 flex items-center justify-between rounded-xl border border-[rgba(241,245,251,0.1)] bg-[#08111F] px-3 py-2 text-[11px]">
              <span className="text-[#F1F5FB]/55">GPS log total</span>
              <span className="font-barlow-condensed text-sm font-bold text-[#F1F5FB]">${audit.gpsTotal.toFixed(2)}</span>
            </div>
            <div className="space-y-1.5">
              {audit.rows.map((r) => {
                const meta = STATUS_META[r.status]
                const Icon = meta.icon
                return (
                  <div key={r.key} className={cn("rounded-xl border px-2.5 py-2", meta.cls)}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[11px] font-bold text-white">
                        <Icon className="size-3.5 shrink-0" />
                        <span className="truncate">
                          {r.date.slice(5)} {r.time} · {r.plaza}
                        </span>
                      </span>
                      <span className="shrink-0 font-barlow-condensed text-[13px] font-bold text-[#F1F5FB]">
                        {r.amount != null ? `$${r.amount.toFixed(2)}` : "—"}
                      </span>
                    </div>
                    <p className="mt-0.5 pl-5 text-[10px] text-[#F1F5FB]/55">
                      <span className={cn("font-bold", meta.cls.split(" ")[0])}>{meta.label}</span>
                      {r.ref ? <span> · ref {r.ref}</span> : ""}
                      {r.matchInfo ? ` — ${r.matchInfo}` : ""}
                    </p>
                  </div>
                )
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
