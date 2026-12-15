"use client"

import { useState, useRef, useEffect, useMemo, useCallback } from "react"
import {
  Send,
  Loader2,
  Mic,
  Plus,
  X,
  Trash2,
  ChevronLeft,
  Camera,
  Upload,
  Landmark,
  Target,
  Wallet,
  TrendingUp,
  ArrowRight,
  Check,
  Users,
} from "lucide-react"
import { grossOf, tripDateOf, daysUntil, netOf, newExpense, type Trip, type Expense, type ScheduledEntry } from "./types"
import { reconSummary, reconViewOf, expectedOf, receivedOf } from "./reconciliation"
import { bankSnapshotUrl, resolveBankSnapshotResponse } from "./bank-snapshot-cache"
import { parseBankCsv } from "@/lib/bank-csv"
import { localDateKey } from "@/lib/dates"
import type { PanelReservationDraft, PanelReservationOutcome } from "@/lib/crm/panel-reservation"
import { archiveReceipt, findReceiptDuplicate, hashImage, loadReceipts } from "./receipts"
import { buildRegisters, accountIdFor, accountDisplayName, type RegisterAccount } from "./registers-store"
import { AgenteLoco } from "./agente-loco"
import { T } from "@/lib/theme-tokens"

/* =====================================================================
   COPILOTO AI (GEMINI) — rediseño "Agente Loco" (Miguel, 2026-11-28).
   Spec: spec-rediseno-gemini-copiloto-2026-11-28.md · Preview v2 aprobada.
   Zero Clutter: la barra inferior lleva SOLO (+) · campo · botón dual
   (micrófono/enviar). Las tarjetas aparecen SOLO cuando se piden.
   Esta pantalla es la puerta ÚNICA de entrada de recibos/statements:
   cada escaneo muestra o PREGUNTA qué banco pagó, y se clasifica con
   un toque BUSINESS / PERSONAL dentro de la misma tarjeta.
   ===================================================================== */

interface ScanCard {
  kind: "scan"
  vendor: string
  date: string // YYYY-MM-DD
  dateLabel: string
  amount: number
  category: string
  status: "reading" | "ready" | "duplicate" | "error"
  image?: string // dataUrl — nunca se persiste en el historial
  matched?: { accountId: string; accountLabel: string; txDate: string } | null
  accountId?: string | null
  accountLabel?: string
  classification?: "business" | "personal" | null
  savedExpense?: Expense
  archived?: boolean
}

interface PaceCard {
  kind: "pace"
  net: number
  perHour: number
  firstTime: string
  goal: number
  pct: number
  toGo: number
  spark: number[]
  alerts: string[]
  spent: number
}

type ChatCard = ScanCard | PaceCard

interface Message {
  id: string
  role: "user" | "assistant"
  content: string
  time: string
  card?: ChatCard
}

const AI_HISTORY_KEY = "claris_ai_history"
const AI_PREFS_KEY = "claris_ai_prefs_v1"
const AI_HISTORY_LIMIT = 60

function nowTime() {
  return new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })
}

function welcomeMessage(): Message {
  return {
    id: "welcome",
    role: "assistant",
    content:
      "Hi Miguel. I handle receipts, statements and bank matches.\n\nTap (+) to scan a receipt or upload a statement — or just ask me: \"How am I doing today?\"\n\nShort answers, no clutter.",
    time: nowTime(),
  }
}

function loadHistory(): Message[] | null {
  try {
    const raw = localStorage.getItem(AI_HISTORY_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length === 0) return null
    return parsed.filter(
      (m): m is Message => m && typeof m.id === "string" && (m.role === "user" || m.role === "assistant") && typeof m.content === "string",
    )
  } catch {
    return null
  }
}

function saveHistory(messages: Message[]) {
  try {
    // La foto del recibo NO viaja al historial (pesada); la tarjeta sí.
    const light = messages.map((m) =>
      m.card?.kind === "scan" ? { ...m, card: { ...m.card, image: undefined } } : m,
    )
    localStorage.setItem(AI_HISTORY_KEY, JSON.stringify(light.slice(-AI_HISTORY_LIMIT)))
  } catch {}
}

function loadPrefs(): { goal: number; alert80: boolean } {
  try {
    const p = JSON.parse(localStorage.getItem(AI_PREFS_KEY) || "null")
    return {
      goal: typeof p?.goal === "number" && p.goal > 0 ? p.goal : 250,
      alert80: p?.alert80 !== false,
    }
  } catch {
    return { goal: 250, alert80: true }
  }
}

function daysBetween(a: string, b: string) {
  const da = Date.parse(a)
  const db = Date.parse(b)
  if (isNaN(da) || isNaN(db)) return 999
  return Math.round(Math.abs(da - db) / 86400000)
}

function dateLabelOf(iso: string) {
  try {
    const d = new Date(`${iso}T12:00:00`)
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })
  } catch {
    return iso
  }
}

function accountLabelOf(r: RegisterAccount) {
  const { title, subtitle } = accountDisplayName(r.name)
  if (r.mask) return `${title} ·${r.mask}`
  return subtitle ? `${title} ${subtitle}` : title
}

const GCX_CSS = `
.gcx{--bg:var(--bg-app);--bg-deep:var(--s0);--card:var(--s1);--card2:var(--s2);--border:var(--n1-border);--gold:var(--n1-warn-2);--gold-dim:color-mix(in srgb, var(--n1-warn-2) 14%, transparent);--text:var(--n1-ink-6);--muted:var(--n1-muted-slate);--green:var(--n1-pos-3);
position:relative;display:flex;flex-direction:column;height:100%;min-height:0;overflow:hidden;overflow-x:clip;
background:var(--bg);color:var(--text);
font-family:'Barlow',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;-webkit-tap-highlight-color:transparent}
.gcx *{box-sizing:border-box}
.gcx header{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:8px 8px;background:color-mix(in srgb, var(--n1-v-0a1120) 96%, transparent);border-bottom:1px solid var(--border);z-index:5}
.gcx .icon-btn{width:36px;height:36px;flex:0 0 36px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:transparent;border:none;color:var(--text);cursor:pointer}
.gcx .icon-btn:active{background:var(--card)}
.gcx .avatar-wrap{position:relative;width:40px;height:40px;flex:0 0 40px}
.gcx .avatar-ring{width:40px;height:40px;border-radius:50%;overflow:hidden;border:2px solid var(--gold);background:var(--n1-gcx-bg);display:flex;align-items:flex-start;justify-content:center}
.gcx .status-dot{position:absolute;right:-1px;bottom:-1px;width:11px;height:11px;border-radius:50%;background:var(--green);border:2px solid var(--bg)}
.gcx .head-titles{flex:1;min-width:0;overflow:hidden}
.gcx .head-title{font-family:'Barlow Condensed','Barlow',sans-serif;font-size:15px;font-weight:700;letter-spacing:.6px;white-space:nowrap;display:flex;align-items:center;gap:5px}
.gcx .online-dot{width:7px;height:7px;border-radius:50%;background:var(--green);display:inline-block;flex:0 0 7px}
.gcx .online-txt{color:var(--green);font-size:10px;font-weight:700;letter-spacing:.5px;font-family:'Barlow',sans-serif}
.gcx .head-sub{font-size:11px;color:var(--muted);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gcx .goal-chip{flex:0 0 auto;display:flex;align-items:center;gap:5px;background:var(--gold-dim);border:1px solid color-mix(in srgb, var(--n1-warn-2) 55%, transparent);color:var(--gold);font-size:11.5px;font-weight:700;padding:5px 8px;border-radius:999px;cursor:pointer;white-space:nowrap;font-family:inherit}
.gcx .goal-chip:active{transform:scale(.96)}
.gcx main{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:14px 14px 10px;display:flex;flex-direction:column;gap:10px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.gcx main::-webkit-scrollbar{display:none}
.gcx .row{display:flex;gap:8px;align-items:flex-end}
.gcx .row.me{justify-content:flex-end}
.gcx .mini-avatar{width:26px;height:26px;flex:0 0 26px;border-radius:50%;overflow:hidden;border:1.5px solid var(--gold);background:var(--n1-gcx-bg);display:flex;align-items:flex-start;justify-content:center}
.gcx .mini-avatar img{width:100%;height:100%;object-fit:cover;display:block}
.gcx .bubble{max-width:78%;padding:10px 13px;border-radius:18px;font-size:14.5px;line-height:1.4;overflow-wrap:break-word;white-space:pre-wrap}
.gcx .bubble.agent{background:var(--card2);border:1px solid var(--border);border-bottom-left-radius:6px}
.gcx .bubble.me{background:var(--gold);color:var(--n1-n-3);font-weight:600;border-bottom-right-radius:6px}
.gcx .msg-time{font-size:10.5px;color:var(--muted);text-align:center}
.gcx .card{background:var(--card);border:1px solid var(--border);border-radius:18px;padding:14px;margin-left:34px;max-width:calc(100% - 34px)}
.gcx .card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
.gcx .card-tag{font-size:11px;font-weight:800;letter-spacing:1.2px;color:var(--muted)}
.gcx .badge{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:700;padding:4px 9px;border-radius:999px;white-space:nowrap}
.gcx .badge.match{background:color-mix(in srgb, var(--n1-pos-3) 14%, transparent);color:var(--green);border:1px solid color-mix(in srgb, var(--n1-pos-3) 40%, transparent)}
.gcx .badge.nomatch{background:color-mix(in srgb, var(--n1-warn-2) 12%, transparent);color:var(--gold);border:1px solid color-mix(in srgb, var(--n1-warn-2) 40%, transparent)}
.gcx .badge.err{background:color-mix(in srgb, var(--n1-neg-4) 12%, transparent);color:var(--n1-neg-4);border:1px solid color-mix(in srgb, var(--n1-neg-4) 40%, transparent)}
.gcx .merchant{font-size:16.5px;font-weight:700}
.gcx .sub-line{font-size:12.5px;color:var(--muted);margin-top:2px}
.gcx .amount{font-family:'Barlow Condensed','Barlow',sans-serif;font-size:34px;font-weight:700;letter-spacing:.2px;margin:8px 0 2px}
.gcx .match-line{font-size:12.5px;color:var(--muted);margin-top:4px;line-height:1.45}
.gcx .match-line b{color:var(--text);font-weight:600}
.gcx .pills{display:flex;gap:8px;margin-top:12px}
.gcx .pill{flex:1;padding:11px 0;border-radius:999px;border:1px solid var(--border);background:var(--card2);color:var(--muted);font-size:13px;font-weight:800;letter-spacing:.8px;cursor:pointer;text-align:center;font-family:inherit;transition:all .15s}
.gcx .pill.sel-biz{background:var(--gold);color:var(--n1-n-3);border-color:var(--gold)}
.gcx .pill.sel-per{background:var(--n1-slate-7);color:var(--text);border-color:var(--n1-slate-6)}
.gcx .deduct{margin-top:10px;font-size:12.5px;color:var(--gold);background:var(--gold-dim);border:1px dashed color-mix(in srgb, var(--n1-warn-2) 45%, transparent);padding:8px 11px;border-radius:10px}
.gcx .classified-note{margin-top:10px;font-size:12.5px;color:var(--green)}
.gcx .acct-q{margin-top:12px;font-size:12.5px;font-weight:700;color:var(--text)}
.gcx .acct-chips{display:flex;flex-wrap:wrap;gap:7px;margin-top:8px}
.gcx .acct-chip{padding:8px 12px;border-radius:999px;border:1px solid var(--border);background:var(--card2);color:var(--text);font-size:12.5px;font-weight:600;cursor:pointer;font-family:inherit}
.gcx .acct-chip.sel{border-color:var(--gold);background:var(--gold-dim);color:var(--gold)}
.gcx .pace-nums{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap}
.gcx .pace-big{font-family:'Barlow Condensed','Barlow',sans-serif;font-size:34px;font-weight:700}
.gcx .pace-big span{color:var(--gold)}
.gcx .pace-sub{font-size:12.5px;color:var(--muted);margin-top:2px}
.gcx .progress{height:8px;border-radius:99px;background:var(--n1-v-0b1526);border:1px solid var(--border);margin-top:12px;overflow:hidden}
.gcx .progress>div{height:100%;background:var(--gold);border-radius:99px;transition:width .4s}
.gcx .progress-meta{display:flex;justify-content:space-between;font-size:12px;color:var(--muted);margin-top:6px}
.gcx .progress-meta b{color:var(--text)}
.gcx .spark{margin-top:10px;width:100%;height:44px}
.gcx .alert-line{margin-top:10px;font-size:12.5px;color:var(--gold);display:flex;gap:6px;align-items:center}
.gcx .composer{flex:0 0 auto;display:flex;align-items:flex-end;gap:9px;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:color-mix(in srgb, var(--n1-v-0a1120) 97%, transparent);border-top:1px solid var(--border);z-index:5}
.gcx .plus-btn{width:46px;height:46px;flex:0 0 46px;border-radius:50%;background:var(--card2);border:1px solid var(--border);color:var(--text);cursor:pointer;display:flex;align-items:center;justify-content:center}
.gcx .plus-btn:active{background:var(--card)}
.gcx .field-wrap{flex:1;display:flex;align-items:flex-end;background:var(--card);border:1px solid var(--border);border-radius:24px;padding:4px 6px 4px 14px;min-height:46px}
.gcx .field-wrap textarea{flex:1;background:transparent;border:none;outline:none;resize:none;color:var(--text);font-size:16px;line-height:1.35;padding:9px 0;max-height:110px;font-family:inherit}
.gcx .field-wrap textarea::placeholder{color:var(--muted);font-size:13.5px}
.gcx .dict-btn{background:transparent;border:none;color:var(--muted);width:34px;height:38px;cursor:pointer;display:flex;align-items:center;justify-content:center;flex:0 0 34px}
.gcx .dict-btn.live{color:var(--gold)}
.gcx .dual-btn{width:46px;height:46px;flex:0 0 46px;border-radius:50%;border:none;cursor:pointer;background:var(--gold);color:var(--n1-n-3);display:flex;align-items:center;justify-content:center;box-shadow:0 4px 16px color-mix(in srgb, var(--n1-warn-2) 35%, transparent);transition:transform .12s}
.gcx .dual-btn:active{transform:scale(.93)}
.gcx .dual-btn:disabled{opacity:.5}
.gcx .scrim{position:absolute;inset:0;background:color-mix(in srgb, var(--n1-v-02050b) 66%, transparent);opacity:0;pointer-events:none;transition:opacity .25s;z-index:20}
.gcx .scrim.open{opacity:1;pointer-events:auto}
.gcx .sheet{position:absolute;left:0;right:0;bottom:0;z-index:21;background:var(--card2);border-top:1px solid var(--border);border-radius:24px 24px 0 0;padding:10px 18px calc(20px + env(safe-area-inset-bottom));transform:translateY(105%);transition:transform .3s cubic-bezier(.32,.72,.28,1);max-height:82%;overflow-y:auto}
.gcx .sheet.open{transform:translateY(0)}
.gcx .grab{width:42px;height:5px;border-radius:99px;background:var(--n1-slate-7);margin:2px auto 14px}
.gcx .sheet h3{font-size:16px;font-weight:800;margin:0 0 4px}
.gcx .sheet-sub{font-size:12.5px;color:var(--muted);margin-bottom:12px}
.gcx .action-row{display:flex;align-items:center;gap:13px;width:100%;text-align:left;background:var(--card);border:1px solid var(--border);border-radius:16px;padding:13px 14px;margin-bottom:9px;cursor:pointer;color:var(--text);font-family:inherit}
.gcx .action-row:active{border-color:var(--gold)}
.gcx .action-ic{width:42px;height:42px;flex:0 0 42px;border-radius:50%;background:var(--gold-dim);border:1px solid color-mix(in srgb, var(--n1-warn-2) 35%, transparent);display:flex;align-items:center;justify-content:center;color:var(--gold)}
.gcx .action-row .a-t{font-size:14.5px;font-weight:700;display:block}
.gcx .action-row .a-s{font-size:12px;color:var(--muted);margin-top:1px;display:block}
.gcx .sheet-x{position:absolute;top:14px;right:16px;width:32px;height:32px;border-radius:50%;background:var(--card);border:1px solid var(--border);color:var(--muted);display:flex;align-items:center;justify-content:center;cursor:pointer}
.gcx .goal-stepper{display:flex;align-items:center;justify-content:space-between;background:var(--card);border:1px solid var(--border);border-radius:16px;padding:12px 14px;margin-bottom:10px}
.gcx .g-label{font-size:13px;color:var(--muted)}
.gcx .g-val{font-family:'Barlow Condensed','Barlow',sans-serif;font-size:26px;font-weight:700}
.gcx .step-btns{display:flex;gap:8px}
.gcx .step-btn{width:38px;height:38px;border-radius:50%;border:1px solid var(--border);background:var(--card2);color:var(--gold);font-size:20px;cursor:pointer;font-family:inherit}
.gcx .toggle-row{display:flex;align-items:center;justify-content:space-between;background:var(--card);border:1px solid var(--border);border-radius:16px;padding:13px 14px;margin-bottom:10px;font-size:14px}
.gcx .toggle{width:50px;height:29px;border-radius:99px;background:var(--n1-slate-7);position:relative;cursor:pointer;flex:0 0 50px;transition:background .2s;border:none;padding:0}
.gcx .toggle::after{content:"";position:absolute;top:3px;left:3px;width:23px;height:23px;border-radius:50%;background:var(--n1-ink-6);transition:left .2s}
.gcx .toggle.on{background:var(--gold)}
.gcx .toggle.on::after{left:24px;background:var(--n1-n-3)}
.gcx .save-btn{width:100%;padding:14px;border:none;border-radius:16px;cursor:pointer;background:var(--gold);color:var(--n1-n-3);font-size:15px;font-weight:800;letter-spacing:.3px;margin-top:2px;font-family:inherit}
.gcx .prio-note{font-size:13px;color:var(--muted);background:var(--card);border:1px solid var(--border);border-radius:16px;padding:12px 14px;margin-bottom:10px;line-height:1.45}
.gcx .prio-note b{color:var(--text)}
.gcx .voice{position:absolute;inset:0;z-index:30;background:var(--bg-deep);display:flex;flex-direction:column;align-items:center;padding:20px 22px calc(24px + env(safe-area-inset-bottom));opacity:0;pointer-events:none;transition:opacity .25s}
.gcx .voice.open{opacity:1;pointer-events:auto}
.gcx .voice-top{width:100%;display:flex;align-items:center;justify-content:space-between}
.gcx .voice-tag{font-size:11px;font-weight:800;letter-spacing:2px;color:var(--gold)}
.gcx .voice-x{width:36px;height:36px;border-radius:50%;background:var(--card);border:1px solid var(--border);color:var(--text);display:flex;align-items:center;justify-content:center;cursor:pointer}
.gcx .voice-agent{margin-top:22px;width:190px;height:190px;position:relative;display:flex;align-items:flex-start;justify-content:center}
.gcx .voice-agent .halo-glow{position:absolute;inset:-24px;border-radius:50%;background:none;border:2px solid var(--cian)}
.gcx .listening{margin-top:18px;font-size:19px;font-weight:700;text-align:center}
.gcx .voice-hint{margin-top:6px;font-size:13.5px;color:var(--muted);text-align:center;line-height:1.45}
.gcx .voice-hint b{color:var(--gold);font-weight:600}
.gcx .wave{display:flex;align-items:center;gap:4px;height:46px;margin-top:20px}
.gcx .wave i{width:4.5px;border-radius:99px;background:var(--gold);display:block;animation:gcxwv 1.05s ease-in-out infinite}
.gcx .wave i:nth-child(3n){animation-delay:.14s}.gcx .wave i:nth-child(4n){animation-delay:.3s}.gcx .wave i:nth-child(5n){animation-delay:.45s}.gcx .wave i:nth-child(7n){animation-delay:.6s}
@keyframes gcxwv{0%,100%{height:9px}50%{height:42px}}
.gcx .voice-cards{display:flex;gap:9px;width:100%;margin-top:auto}
.gcx .v-card{flex:1;background:var(--card);border:1px solid var(--border);border-radius:16px;padding:11px 8px;text-align:center}
.gcx .v-card .vc-ic{color:var(--gold);display:flex;justify-content:center;margin-bottom:5px}
.gcx .v-card .vc-l{font-size:11px;color:var(--muted)}
.gcx .v-card .vc-v{font-size:16.5px;font-weight:800;margin-top:1px}
.gcx .voice-mic{margin-top:18px;width:72px;height:72px;border-radius:50%;border:none;cursor:pointer;background:var(--gold);color:var(--n1-n-3);display:flex;align-items:center;justify-content:center}

.gcx .toast{position:absolute;left:50%;bottom:110px;transform:translateX(-50%) translateY(16px);background:var(--n1-v-1e293b);border:1px solid var(--border);color:var(--text);font-size:13px;font-weight:600;padding:10px 16px;border-radius:999px;opacity:0;pointer-events:none;transition:all .25s;z-index:40;white-space:nowrap;max-width:92%}
.gcx .toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
.gcx .spin{animation:gcxspin 1s linear infinite}
@keyframes gcxspin{to{transform:rotate(360deg)}}
`

interface SnapTx {
  date?: string
  bank_account?: string
  amount?: number
}

/* §95: contexto CRM del dispositivo para el panel — directorio de
 * clientes (con SU tarifa acordada) y reservaciones vigentes, leídos
 * de las MISMAS llaves que el CRM usa como caché local en este
 * teléfono. La ruta lo pega al prompt del asistente: el agente lee la
 * ficha del cliente antes de actuar. Sin CRM en el dispositivo, no se
 * manda nada y el chat queda como antes. */
function readCrmPanelContext(): { crmClients?: unknown[]; crmReservations?: unknown[] } {
  try {
    const clientsRaw = JSON.parse(localStorage.getItem("claris_crm_clients_v1") || "[]")
    if (!Array.isArray(clientsRaw) || clientsRaw.length === 0) return {}
    const crmClients = clientsRaw
      .slice(0, 60)
      .map((c: any) => ({
        id: String(c?.id || ""),
        name: String(c?.name || ""),
        phone: String(c?.phone || ""),
        accountNumber: String(c?.accountNumber || ""),
        specialFare: String(c?.specialFare || ""),
        fareReason: String(c?.fareReason || ""),
        notes: String(c?.notes || ""),
        address: String(c?.address || ""),
        status: String(c?.status || ""),
      }))
      .filter((c) => c.id)
    const resRaw = JSON.parse(localStorage.getItem("claris_crm_reservations_v1") || "[]")
    const floor = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10)
    const crmReservations = (Array.isArray(resRaw) ? resRaw : [])
      .filter((r: any) => r && r.status !== "Cancelled" && String(r.serviceDate || "") >= floor)
      .sort((a: any, b: any) => String((a.serviceDate || "") + (a.pickupTime || "")).localeCompare(String((b.serviceDate || "") + (b.pickupTime || ""))))
      .slice(0, 40)
      .map((r: any) => ({
        id: String(r.id || ""),
        clientId: String(r.clientId || ""),
        passengerName: String(r.passengerName || ""),
        passengerPhone: String(r.passengerPhone || ""),
        serviceDate: String(r.serviceDate || ""),
        pickupTime: String(r.pickupTime || ""),
        pickupAddress: String(r.pickupAddress || ""),
        dropoffAddress: String(r.dropoffAddress || ""),
        fare: Number(r.fare) || 0,
        paymentMethod: String(r.paymentMethod || ""),
        status: String(r.status || ""),
      }))
    return { crmClients, crmReservations }
  } catch {
    return {}
  }
}

export function AIScreen({
  trips,
  expenses,
  onApplyBankMatches,
  onApplyExpenseUpdates,
  onApplySchedules,
  onApplyReservations,
  onSaveExpense,
  onBack,
}: {
  trips: Trip[]
  expenses: Expense[]
  onApplyBankMatches?: (matches: { tripId: string; amount: number }[]) => number
  onApplyExpenseUpdates?: (updates: { expenseId: string; category?: string; classification?: "business" | "personal" }[]) => number
  onApplySchedules?: (schedules: ScheduledEntry[]) => number
  /** §95: ejecutor de reservaciones del panel — crea la reservación
   *  en el CRM en el mismo turno (o detecta el duplicado) y devuelve
   *  el resultado concreto por borrador. Sin ronda de confirmación. */
  onApplyReservations?: (drafts: PanelReservationDraft[]) => PanelReservationOutcome[]
  /** Guardado real de un gasto clasificado (registro por cuenta). Si falta,
   *  el escaneo cae al camino histórico de Proyecciones (onApplySchedules). */
  onSaveExpense?: (e: Expense) => void
  onBack?: () => void
}) {
  const [messages, setMessages] = useState<Message[]>(() => loadHistory() ?? [welcomeMessage()])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [pendingSchedules, setPendingSchedules] = useState<ScheduledEntry[]>([])
  const [sheet, setSheet] = useState<null | "actions" | "priorities">(null)
  const [voiceOpen, setVoiceOpen] = useState(false)
  const [voiceState, setVoiceState] = useState<"listening" | "error" | "idle">("idle")
  const [voiceHeard, setVoiceHeard] = useState("")
  const [dictating, setDictating] = useState(false)
  const [toast, setToast] = useState("")
  const [prefs, setPrefs] = useState(loadPrefs)
  const [goalDraft, setGoalDraft] = useState(prefs.goal)
  const [alertDraft, setAlertDraft] = useState(prefs.alert80)
  // Feed del banco (mismo snapshot que MONEY): cuentas + movimientos para
  // el match de recibos y para preguntar "¿qué banco pagó?" con datos reales.
  const [registers, setRegisters] = useState<RegisterAccount[]>(() => buildRegisters([]))
  const [snapTxs, setSnapTxs] = useState<SnapTx[]>([])

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const messagesScrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const scanFileRef = useRef<HTMLInputElement>(null)
  const stmtFileRef = useRef<HTMLInputElement>(null)
  const bankFileRef = useRef<HTMLInputElement>(null)
  const recogRef = useRef<any>(null)
  const voiceReplyRef = useRef(false)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    let vivo = true
    fetch(bankSnapshotUrl(), { cache: "no-store", headers: { "Cache-Control": "no-cache" } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bank feed failed"))))
      .then((j) => resolveBankSnapshotResponse(j))
      .then((j) => {
        if (!vivo) return
        setRegisters(buildRegisters(Array.isArray(j.accounts) ? j.accounts : []))
        setSnapTxs(Array.isArray(j.transactions) ? j.transactions : [])
      })
      .catch(() => {
        /* Sin feed (Plaid caído): quedan las cuentas manuales de buildRegisters([]). */
      })
    return () => {
      vivo = false
    }
  }, [])

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(""), 2300)
  }, [])

  const pushMsg = useCallback((m: Message) => setMessages((prev) => [...prev, m]), [])
  const agentSay = useCallback(
    (content: string) => pushMsg({ id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, role: "assistant", content, time: nowTime() }),
    [pushMsg],
  )
  const updateCard = useCallback((msgId: string, patch: Partial<ScanCard>) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId && m.card?.kind === "scan" ? { ...m, card: { ...m.card, ...patch } } : m)),
    )
  }, [])

  function speak(text: string) {
    try {
      const synth = window.speechSynthesis
      if (!synth) return
      synth.cancel()
      const clean = text.replace(/[*_#✅⚠️📷•]/g, "").replace(/\s+/g, " ").trim().slice(0, 240)
      if (!clean) return
      const u = new SpeechSynthesisUtterance(clean)
      u.lang = "en-US"
      u.rate = 1.05
      synth.speak(u)
    } catch {}
  }

  /* ---------------- métricas (contexto del chat, sin cambios) ---------------- */
  const metrics = useMemo(() => {
    const totalTrips = trips.length
    const totalEarnings = trips.reduce((acc, t) => acc + (t.earnings || 0), 0)
    const totalTips = trips.reduce((acc, t) => acc + (t.tips || 0), 0)
    const totalExtraCash = trips.reduce((acc, t) => acc + (t.extraCash || 0), 0)
    const totalTolls = trips.reduce((acc, t) => acc + (t.toll || 0), 0)
    const totalPlatformFees = trips.reduce((acc, t) => acc + (t.platformFee || 0), 0)
    const totalGross = trips.reduce((acc, t) => acc + grossOf(t), 0)
    const netPayout = totalGross - totalPlatformFees
    const totalExpenses = expenses.reduce((acc, e) => acc + (e.amount || 0), 0)
    const netProfit = netPayout - totalExpenses

    const platformBreakdown: Record<string, { count: number; total: number }> = {}
    for (const t of trips) {
      const p = t.platform || "Other"
      if (!platformBreakdown[p]) platformBreakdown[p] = { count: 0, total: 0 }
      platformBreakdown[p].count += 1
      platformBreakdown[p].total += grossOf(t)
    }

    const timesMinutes: number[] = []
    for (const t of trips) {
      if (t.time && typeof t.time === "string") {
        const parts = t.time.split(":")
        if (parts.length >= 2) {
          const hh = parseInt(parts[0], 10)
          const mm = parseInt(parts[1], 10)
          if (!isNaN(hh) && !isNaN(mm)) timesMinutes.push(hh * 60 + mm)
        }
      }
    }

    let estimatedHoursSpan = 0
    let firstTripTime = ""
    let lastTripTime = ""
    if (timesMinutes.length >= 2) {
      timesMinutes.sort((a, b) => a - b)
      const minM = timesMinutes[0]
      const maxM = timesMinutes[timesMinutes.length - 1]
      estimatedHoursSpan = Number(((Math.max(0, maxM - minM) + 25) / 60).toFixed(1))
      firstTripTime = `${String(Math.floor(minM / 60)).padStart(2, "0")}:${String(minM % 60).padStart(2, "0")}`
      lastTripTime = `${String(Math.floor(maxM / 60)).padStart(2, "0")}:${String(maxM % 60).padStart(2, "0")}`
    } else if (timesMinutes.length === 1) {
      estimatedHoursSpan = 1.0
      firstTripTime = trips[0].time || ""
      lastTripTime = trips[0].time || ""
    }

    const grossPerHour = estimatedHoursSpan > 0 ? Number((totalGross / estimatedHoursSpan).toFixed(2)) : 0
    const netPerHour = estimatedHoursSpan > 0 ? Number((netPayout / estimatedHoursSpan).toFixed(2)) : 0

    const expByCategory: Record<string, number> = {}
    for (const e of expenses) {
      expByCategory[e.category] = (expByCategory[e.category] || 0) + (e.amount || 0)
    }
    const topCategory = Object.entries(expByCategory).sort((a, b) => b[1] - a[1])[0]?.[0] || "Ninguna"

    const recentTripsList = trips.slice(-50).map((t) => ({
      id: t.id,
      platform: t.platform,
      date: tripDateOf(t),
      earnings: t.earnings,
      tips: t.tips,
      extraCash: t.extraCash,
      fee: t.platformFee,
      net: netOf(t),
      expected: expectedOf(t),
      received: receivedOf(t),
      time: t.time,
      pickup: t.pickup ? t.pickup.slice(0, 35) : "",
      dropoff: t.dropoff ? t.dropoff.slice(0, 35) : "",
      status: t.status,
    }))

    const expensesList = expenses.slice(-50).map((e) => ({
      id: e.id,
      vendor: e.vendor,
      category: e.category,
      amount: e.amount,
      date: e.date,
      classification: e.classification ?? null,
    }))

    const recon = reconSummary(trips)
    const reconciliationProblems = trips
      .map((t) => ({ trip: t, view: reconViewOf(t) }))
      .filter(({ view }) => view.state === "short" || view.state === "over")
      .slice(-10)
      .map(({ trip, view }) => ({
        platform: trip.platform,
        route: trip.pickup && trip.dropoff ? `${trip.pickup.slice(0, 25)} → ${trip.dropoff.slice(0, 25)}` : "— → —",
        date: tripDateOf(trip),
        expected: view.expected,
        received: view.received,
        diff: view.diff,
        state: view.state,
      }))

    const readJson = (key: string): any => {
      try {
        return JSON.parse(localStorage.getItem(key) || "null")
      } catch {
        return null
      }
    }
    const financeWeek = readJson("claris_finance_week_v1")
    const startingBalance = Number(financeWeek?.startingBalance) || 0
    const reserveBalance = Number(financeWeek?.reserveBalance) || 0
    const upcomingExpenses = Array.isArray(financeWeek?.upcomingExpenses) ? financeWeek.upcomingExpenses : []
    const upcomingBillsTotal = upcomingExpenses.reduce((s: number, e: any) => s + (Number(e.amount) || 0), 0)
    const unpaidTollBills = (Array.isArray(readJson("claris_toll_bills")) ? readJson("claris_toll_bills") : []).filter(
      (b: any) => b?.status === "unpaid",
    )
    const unpaidTollsTotal = unpaidTollBills.reduce((s: number, b: any) => s + (Number(b.amount) || 0), 0)
    const scheduledAll = Array.isArray(readJson("claris_scheduled_entries")) ? readJson("claris_scheduled_entries") : []
    const scheduledDueSoon = scheduledAll
      .filter((s: any) => s?.kind === "expense" && s?.active !== false && s?.nextDate)
      .map((s: any) => ({ description: s.description, amount: Number(s.amount) || 0, nextDate: s.nextDate, days: daysUntil(s.nextDate) }))
      .filter((s: any) => s.days >= -1 && s.days <= 7)
      .sort((a: any, b: any) => a.days - b.days)

    return {
      tripsCount: totalTrips,
      totalGross,
      netPayout,
      netProfit,
      totalEarnings,
      totalTips,
      totalExtraCash,
      totalTolls,
      totalPlatformFees,
      totalExpenses,
      topExpenseCategory: topCategory,
      platformBreakdown,
      estimatedHoursSpan,
      firstTripTime,
      lastTripTime,
      grossPerHour,
      netPerHour,
      recentTripsList,
      expensesList,
      reconciliation: {
        expected: recon.expected,
        received: recon.received,
        diff: recon.diff,
        pendingCount: recon.pendingCount,
        shortCount: recon.shortCount,
        overCount: recon.overCount,
        okCount: recon.okCount,
        problemCount: recon.problemCount,
      },
      reconciliationProblems,
      finance: { startingBalance, reserveBalance, upcomingBillsTotal, unpaidTollsTotal, unpaidTollBillCount: unpaidTollBills.length, scheduledCount: scheduledAll.length, scheduledDueSoon },
      tripsSummary: `${totalTrips} recorded trips: $${totalGross.toFixed(2)} gross, fees $${totalPlatformFees.toFixed(2)}, net payout $${netPayout.toFixed(2)}. Estimated hours: ${estimatedHoursSpan}h. Ganancia/h: $${grossPerHour}/h bruto, $${netPerHour}/h neto.`,
      expensesSummary: `${expenses.length} expenses totaling $${totalExpenses.toFixed(2)} (${topCategory}). Profit after expenses: $${netProfit.toFixed(2)}.`,
      reconciliationSummary: `Reconciliation: expected $${recon.expected.toFixed(2)}, received $${recon.received.toFixed(2)}, difference $${recon.diff.toFixed(2)}. ${recon.pendingCount} unpaid, ${recon.shortCount} short, ${recon.overCount} over.`,
      financeSummaryText: `Finances: balance $${startingBalance.toFixed(2)}, reserve $${reserveBalance.toFixed(2)}, bills $${upcomingBillsTotal.toFixed(2)}, pending tolls $${unpaidTollsTotal.toFixed(2)}.`,
    }
  }, [trips, expenses])

  /* ---------------- ritmo de HOY (tarjeta de ritmo + modo voz) ---------------- */
  const today = useMemo(() => {
    const key = localDateKey(new Date())
    const tt = trips.filter((t) => tripDateOf(t) === key)
    const gross = tt.reduce((a, t) => a + grossOf(t), 0)
    const fees = tt.reduce((a, t) => a + (t.platformFee || 0), 0)
    const spent = expenses.filter((e) => e.date === key).reduce((a, e) => a + (e.amount || 0), 0)
    const net = gross - fees - spent
    const mins: number[] = []
    for (const t of tt) {
      if (t.time) {
        const [h, m] = t.time.split(":").map((x) => parseInt(x, 10))
        if (!isNaN(h) && !isNaN(m)) mins.push(h * 60 + m)
      }
    }
    mins.sort((a, b) => a - b)
    let hours = 0
    let firstTime = ""
    if (mins.length >= 2) {
      hours = Math.max(0, (mins[mins.length - 1] - mins[0] + 25) / 60)
      firstTime = `${String(Math.floor(mins[0] / 60)).padStart(2, "0")}:${String(mins[0] % 60).padStart(2, "0")}`
    } else if (mins.length === 1) {
      hours = 1
      firstTime = tt[0]?.time || ""
    }
    const perHour = hours > 0 ? net / hours : 0
    // Sparkline: neto acumulado por viaje, en orden de hora.
    const ordered = [...tt].sort((a, b) => (a.time || "").localeCompare(b.time || ""))
    let run = 0
    const spark = ordered.map((t) => (run += netOf(t)))
    const unclassified = expenses.filter((e) => !e.classification).length
    return { key, tripsCount: tt.length, gross, fees, spent, net, perHour, firstTime, spark, unclassified }
  }, [trips, expenses])

  useEffect(() => {
    const box = messagesScrollRef.current
    if (box) box.scrollTop = box.scrollHeight
    else messagesEndRef.current?.scrollIntoView({ block: "end" })
  }, [messages, loading])

  useEffect(() => {
    saveHistory(messages)
  }, [messages])

  /* ---------------- match bancario de un recibo ---------------- */
  function findBankMatch(amount: number, date: string): ScanCard["matched"] {
    for (const tx of snapTxs) {
      if (typeof tx.amount !== "number" || !tx.date || !tx.bank_account) continue
      if (Math.abs(Math.abs(tx.amount) - amount) > 0.01) continue
      if (daysBetween(tx.date, date) > 3) continue
      const accountId = accountIdFor(tx.bank_account)
      const reg = registers.find((r) => r.id === accountId)
      return { accountId, accountLabel: reg ? accountLabelOf(reg) : tx.bank_account, txDate: tx.date }
    }
    const ex = expenses.find(
      (e) => Math.abs((e.amount || 0) - amount) <= 0.01 && daysBetween(e.date, date) <= 3 && (e.bankMatched || e.accountId),
    )
    if (ex) {
      if (ex.bankMatched) {
        const reg = ex.accountId ? registers.find((r) => r.id === ex.accountId) : undefined
        return {
          accountId: ex.accountId || "",
          accountLabel: reg ? accountLabelOf(reg) : ex.bankMatched.detail,
          txDate: ex.bankMatched.date,
        }
      }
      const reg = registers.find((r) => r.id === ex.accountId)
      if (reg) return { accountId: reg.id, accountLabel: accountLabelOf(reg), txDate: ex.date }
    }
    return null
  }

  /* ---------------- escaneo de recibos (varios a la vez) ---------------- */
  function compressImage(f: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const img = new Image()
      const url = URL.createObjectURL(f)
      img.onload = () => {
        try {
          const maxDim = 1600
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
          const c = document.createElement("canvas")
          c.width = Math.round(img.width * scale)
          c.height = Math.round(img.height * scale)
          c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height)
          URL.revokeObjectURL(url)
          resolve(c.toDataURL("image/jpeg", 0.82))
        } catch (err) {
          URL.revokeObjectURL(url)
          reject(err)
        }
      }
      img.onerror = () => {
        URL.revokeObjectURL(url)
        reject(new Error("unreadable image"))
      }
      img.src = url
    })
  }

  async function processScanFile(file: File) {
    const cardId = `c-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const placeholder: ScanCard = {
      kind: "scan",
      vendor: "Reading receipt…",
      date: localDateKey(new Date()),
      dateLabel: dateLabelOf(localDateKey(new Date())),
      amount: 0,
      category: "",
      status: "reading",
      matched: null,
    }
    pushMsg({ id: cardId, role: "assistant", content: "[Receipt scan]", time: nowTime(), card: placeholder })
    let dataUrl: string
    try {
      dataUrl = await compressImage(file)
    } catch {
      updateCard(cardId, { status: "error", vendor: "Couldn't read that photo" })
      return
    }
    updateCard(cardId, { image: dataUrl })
    try {
      const m = dataUrl.match(/^data:(image\/[a-z]+);base64,(.+)$/)
      if (!m) throw new Error("bad image")
      const scanRes = await fetch("/api/scan-receipt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: m[2], mimeType: m[1] }),
      })
      const scan = await scanRes.json()
      if (!scanRes.ok || !scan || typeof scan.amount !== "number" || !(scan.amount > 0)) {
        throw new Error(scan?.error || "no data")
      }
      const vendor = String(scan.vendor || "Scanned bill")
      const date = String(scan.date || localDateKey(new Date())).slice(0, 10)
      const category = String(scan.category || "Other")
      const amount = Number(scan.amount)
      // Anti-duplicado (regla de Miguel): la misma foto no entra dos veces.
      const imgHash = await hashImage(dataUrl)
      const dup = findReceiptDuplicate(loadReceipts(), { vendor, date, amount, imgHash: imgHash || undefined })
      if (dup) {
        updateCard(cardId, { status: "duplicate", vendor, date, dateLabel: dateLabelOf(date), amount, category })
        agentSay(`That receipt is already saved (${dup.vendor} · $${dup.amount.toFixed(2)}). Duplicate blocked.`)
        return
      }
      const matched = findBankMatch(amount, date)
      updateCard(cardId, {
        status: "ready",
        vendor,
        date,
        dateLabel: dateLabelOf(date),
        amount,
        category,
        matched,
        accountId: matched?.accountId ?? null,
        accountLabel: matched?.accountLabel,
      })
      agentSay(
        matched
          ? `Read it: ${vendor} — $${amount.toFixed(2)}. Matched to ${matched.accountLabel}. Business or personal?`
          : `Read it: ${vendor} — $${amount.toFixed(2)}. Which bank paid? Pick it on the card, then classify.`,
      )
    } catch {
      updateCard(cardId, { status: "error", vendor: "Couldn't read that receipt" })
      agentSay("Couldn't read that one. Try a clearer photo.")
    }
  }

  async function handleScanFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || [])
    e.target.value = ""
    if (files.length === 0) return
    pushMsg({
      id: `u-${Date.now()}`,
      role: "user",
      content: files.length === 1 ? "Scan this receipt" : `Scan these ${files.length} receipts`,
      time: nowTime(),
    })
    for (const f of files) {
      // Secuencial: cada tarjeta nace y se resuelve en orden, sin saturar el API.
      await processScanFile(f)
    }
  }

  /** Clasificar = guardar. Un toque en BUSINESS/PERSONAL guarda el gasto en
   *  su registro (cuenta elegida o macheada); tocar la otra píldora después
   *  actualiza el MISMO gasto (upsert por id), nunca duplica. */
  function classifyScan(msgId: string, cls: "business" | "personal") {
    const msg = messages.find((m) => m.id === msgId)
    if (!msg || msg.card?.kind !== "scan") return
    const card = msg.card
    if (card.status !== "ready") return
    const exp: Expense = {
      ...(card.savedExpense ?? newExpense()),
      date: card.date,
      vendor: card.vendor,
      category: card.category || "Other",
      amount: card.amount,
      classification: cls,
      accountId: card.accountId ?? card.matched?.accountId ?? undefined,
      scanned: true,
      isAiGenerated: true,
      bankMatched: card.matched
        ? { date: card.matched.txDate, detail: card.matched.accountLabel, amount: card.amount, matchedAt: new Date().toISOString() }
        : card.savedExpense?.bankMatched,
    }
    if (onSaveExpense) {
      onSaveExpense(exp)
    } else if (onApplySchedules) {
      onApplySchedules([
        {
          kind: "expense",
          description: exp.vendor,
          category: exp.category,
          amount: exp.amount,
          startDate: exp.date,
          frequency: "once",
          nextDate: exp.date,
          active: true,
        } as ScheduledEntry,
      ])
    }
    if (card.image && !card.archived) {
      void archiveReceipt({ vendor: card.vendor, date: card.date, amount: card.amount, category: card.category, image: card.image })
    }
    updateCard(msgId, { classification: cls, savedExpense: exp, archived: true })
    agentSay(`Logged: ${card.vendor} $${card.amount.toFixed(2)} — ${cls === "business" ? "Business" : "Personal"}.`)
  }

  function chooseScanAccount(msgId: string, r: RegisterAccount | "cash") {
    const msg = messages.find((m) => m.id === msgId)
    if (!msg || msg.card?.kind !== "scan") return
    const card = msg.card
    const accountId = r === "cash" ? null : r.id
    const accountLabel = r === "cash" ? "Cash" : accountLabelOf(r)
    updateCard(msgId, { accountId, accountLabel })
    // Si ya estaba guardado, el gasto se actualiza con la cuenta elegida.
    if (card.savedExpense && onSaveExpense) {
      onSaveExpense({ ...card.savedExpense, accountId: accountId ?? undefined })
      updateCard(msgId, { savedExpense: { ...card.savedExpense, accountId: accountId ?? undefined } })
    }
  }

  /* ---------------- statement: CSV (parse local) o imagen/PDF (scan-bank-shot) ---------------- */
  async function handleStatementFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    const isText = /\.csv$|\.txt$/i.test(file.name) || file.type.includes("csv") || file.type === "text/plain"
    if (isText) {
      try {
        const text = await file.text()
        const rows = parseBankCsv(text)
        if (!rows || rows.length === 0) {
          window.alert("Couldn't read transactions from the file. Expected format (CSV): date, description, amount.")
          return
        }
        const lines = rows
          .map((r) => `${r.date} | ${r.description} | ${r.amount >= 0 ? "+" : "-"}$${Math.abs(r.amount).toFixed(2)}`)
          .join("\n")
        sendMessage(
          `[BANK STATEMENT] I uploaded my bank statement (${file.name}) with ${rows.length} transactions. Match every line against my trips and expenses: tell me which ones match, which have no match on my side, and anything in my records the bank doesn't show.\n\nBANK TRANSACTIONS:\n${lines}`,
        )
      } catch {
        window.alert("Couldn't read the file.")
      }
      return
    }
    // Imagen o PDF del statement: extracción real con scan-bank-shot.
    pushMsg({ id: `u-${Date.now()}`, role: "user", content: `Statement: ${file.name}`, time: nowTime() })
    setLoading(true)
    try {
      const dataUrl = file.type.startsWith("image/")
        ? await compressImage(file)
        : await new Promise<string>((resolve, reject) => {
            const rd = new FileReader()
            rd.onload = () => resolve(String(rd.result))
            rd.onerror = reject
            rd.readAsDataURL(file)
          })
      const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/)
      if (!m) throw new Error("bad file")
      const res = await fetch("/api/scan-bank-shot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: m[2], mimeType: m[1], today: localDateKey(new Date()) }),
      })
      const data = await res.json()
      if (!res.ok || !Array.isArray(data?.transactions) || data.transactions.length === 0) {
        throw new Error(data?.error || "no transactions")
      }
      const acct = data.accountLast4 ? ` (account ·${data.accountLast4})` : ""
      const lines = data.transactions
        .map((t: any) => `${t.date} | ${t.description} | ${Number(t.amount) >= 0 ? "+" : "-"}$${Math.abs(Number(t.amount) || 0).toFixed(2)}${t.pending ? " (pending)" : ""}`)
        .join("\n")
      setLoading(false)
      sendMessage(
        `[BANK STATEMENT] I uploaded a statement screenshot${acct} with ${data.transactions.length} transactions. Match every line against my trips and expenses: tell me which ones match, which have no match on my side, and anything in my records the bank doesn't show.\n\nBANK TRANSACTIONS:\n${lines}`,
      )
    } catch {
      setLoading(false)
      agentSay("Couldn't read that statement file. A CSV export or a clear screenshot works best.")
    }
  }

  /* ---------------- conciliar banco (CSV, flujo probado) ---------------- */
  async function handleBankFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    try {
      const text = await file.text()
      const rows = parseBankCsv(text)
      if (!rows || rows.length === 0) {
        window.alert("Couldn't read transactions from the file. Expected format (CSV): date, description, amount.")
        return
      }
      const movimientos = rows
        .map((r) => `${r.date} | ${r.description} | ${r.amount >= 0 ? "+" : "-"}$${Math.abs(r.amount).toFixed(2)}`)
        .join("\n")
      sendMessage(
        `[BANK RECONCILIATION] I uploaded ${rows.length} bank transactions (${file.name}). Compare them with my trips and expenses, and tell me:\n` +
          `1) which transactions match trip payouts received (by amount and close date)\n` +
          `2) which transactions match my recorded expenses\n` +
          `3) differences, mismatches and under/over payments\n` +
          `4) transactions with no match\n\n` +
          `BANK TRANSACTIONS:\n${movimientos}`,
      )
    } catch {
      window.alert("Couldn't read the file.")
    }
  }

  /* ---------------- tarjeta de ritmo (datos locales, sin API) ---------------- */
  function buildPaceCard(): PaceCard {
    const goal = prefs.goal
    const pct = goal > 0 ? Math.max(0, Math.min(100, Math.round((today.net / goal) * 100))) : 0
    const alerts: string[] = []
    if (today.unclassified > 0)
      alerts.push(`${today.unclassified} expense${today.unclassified === 1 ? "" : "s"} still need a Business/Personal call.`)
    if (metrics.reconciliation.problemCount > 0)
      alerts.push(`${metrics.reconciliation.problemCount} trip${metrics.reconciliation.problemCount === 1 ? "" : "s"} with a payment mismatch.`)
    return {
      kind: "pace",
      net: today.net,
      perHour: today.perHour,
      firstTime: today.firstTime,
      goal,
      pct,
      toGo: Math.max(0, goal - today.net),
      spark: today.spark,
      alerts,
      spent: today.spent,
    }
  }

  /* ---------------- voz: reconocimiento real del navegador ---------------- */
  function startRecognition(onFinal: (text: string) => void): boolean {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR) return false
    try {
      recogRef.current?.stop()
    } catch {}
    const rec = new SR()
    rec.lang = "en-US"
    rec.interimResults = true
    rec.continuous = false
    rec.onresult = (ev: any) => {
      let finalTxt = ""
      let interim = ""
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i]
        if (r.isFinal) finalTxt += r[0].transcript
        else interim += r[0].transcript
      }
      if (interim) setVoiceHeard(interim)
      if (finalTxt.trim()) onFinal(finalTxt.trim())
    }
    rec.onerror = () => {
      setVoiceState("error")
      setDictating(false)
    }
    rec.onend = () => setDictating(false)
    recogRef.current = rec
    try {
      rec.start()
    } catch {
      return false
    }
    return true
  }

  function openVoice() {
    setVoiceOpen(true)
    setVoiceHeard("")
    setVoiceState("listening")
    const ok = startRecognition((text) => {
      setVoiceOpen(false)
      void sendMessage(text, { viaVoice: true })
    })
    if (!ok) setVoiceState("error")
  }

  function closeVoice() {
    try {
      recogRef.current?.stop()
    } catch {}
    setVoiceOpen(false)
  }

  function dictate() {
    if (dictating) {
      try {
        recogRef.current?.stop()
      } catch {}
      setDictating(false)
      return
    }
    const ok = startRecognition((text) => {
      setInput((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))
    })
    if (!ok) {
      showToast("Dictation isn't available here — use your keyboard mic")
      inputRef.current?.focus()
      return
    }
    setDictating(true)
  }

  /* ---------------- envío de mensajes ---------------- */
  const sendMessage = async (textToSend?: string, opts?: { viaVoice?: boolean }) => {
    const content = (textToSend ?? input).trim()
    if (!content || loading) return
    voiceReplyRef.current = !!opts?.viaVoice

    // Aprobación de pendientes: "sí", "dale", "ok" → aplicar sin llamar al API.
    const esAprobacion = /^(s[ií][\s,.]*|sí[\s,.]*apruebo|dale|ok|aprobado)/i.test(content)
    if (esAprobacion && pendingSchedules.length > 0 && onApplySchedules) {
      const userMsg: Message = { id: `u-${Date.now()}`, role: "user", content, time: nowTime() }
      const applied = onApplySchedules(pendingSchedules)
      setPendingSchedules([])
      const reply = `✅ Applied: ${applied} payment${applied === 1 ? "" : "s"} saved in Projections. Anything else?`
      setMessages((prev) => [...prev, userMsg, { id: `a-${Date.now()}`, role: "assistant", content: reply, time: nowTime() }])
      setInput("")
      if (voiceReplyRef.current) speak(reply)
      return
    }

    const userMsg: Message = { id: `u-${Date.now()}`, role: "user", content, time: nowTime() }
    setMessages((prev) => [...prev, userMsg])
    setInput("")

    // Intención local: fijar la meta ("Set my goal to $300" — ejemplo de la spec).
    const goalMatch = content.match(/(?:set|change|pon|fija|ajusta)[^.\n]{0,30}\$\s?(\d{2,4})/i) || content.match(/(?:goal|meta)[^.\n]{0,20}\$\s?(\d{2,4})/i)
    if (goalMatch) {
      const g = parseInt(goalMatch[1], 10)
      if (g >= 25 && g <= 5000) {
        const next = { goal: g, alert80: prefs.alert80 }
        setPrefs(next)
        try {
          localStorage.setItem(AI_PREFS_KEY, JSON.stringify(next))
        } catch {}
        const reply = `Goal set to $${g}.`
        agentSay(reply)
        if (voiceReplyRef.current) speak(reply)
        return
      }
    }

    // Intención local: ritmo de hoy → tarjeta con números reales, sin API.
    if (/(how am i doing|how'?s (it going|today|my day)|pace|ritmo|cómo voy|como voy)/i.test(content)) {
      const card = buildPaceCard()
      pushMsg({
        id: `c-${Date.now()}`,
        role: "assistant",
        content: `[Live pace card: $${card.net.toFixed(0)} net today, $${card.perHour.toFixed(0)}/hr, goal $${card.goal} (${card.pct}%)]`,
        time: nowTime(),
        card,
      })
      const reply =
        today.tripsCount === 0
          ? "No trips yet today. Your pace card is up — it fills in as you work."
          : `$${card.perHour.toFixed(0)}/hr so far. ${card.toGo > 0 ? `$${card.toGo.toFixed(0)} to your goal.` : "Goal beaten — nice."}`
      agentSay(reply)
      if (voiceReplyRef.current) speak(reply)
      return
    }

    setLoading(true)
    try {
      const response = await fetch("/api/ai-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [...messages, userMsg].map((m) => ({ role: m.role, content: m.content })),
          context: { ...metrics, ...readCrmPanelContext() },
        }),
      })

      const data = await response.json()
      if (response.ok && data.reply) {
        let appliedNote = ""
        let algoSeGuardo = false
        const matches = data.structured?.matches
        if (Array.isArray(matches) && matches.length > 0 && onApplyBankMatches) {
          const applied = onApplyBankMatches(matches)
          if (applied > 0) algoSeGuardo = true
          appliedNote = `\n\n✅ UPDATED: ${applied} trip${applied === 1 ? "" : "s"} with the bank payment.`
        }
        const schedules = data.structured?.schedules
        if (Array.isArray(schedules) && schedules.length > 0 && onApplySchedules) {
          if (data.structured?.needsConfirmation) {
            setPendingSchedules(schedules)
          } else {
            const applied = onApplySchedules(schedules)
            if (applied > 0) algoSeGuardo = true
            appliedNote += `\n\n✅ FINANCE: ${applied} schedule${applied === 1 ? "" : "es"} created.`
          }
        }
        const expenseUpdates = data.structured?.expenseUpdates
        if (Array.isArray(expenseUpdates) && expenseUpdates.length > 0 && onApplyExpenseUpdates) {
          const applied = onApplyExpenseUpdates(expenseUpdates)
          if (applied > 0) algoSeGuardo = true
          appliedNote += `\n\n🏷️ EXPENSES: ${applied} correction${applied === 1 ? "" : "s"} (category / Business-Personal).`
        }
        // §95: la reservación del panel se EJECUTA en este turno —
        // creada en el CRM con su referencia, o detectada como ya
        // registrada. Nunca queda como propuesta pendiente.
        const reservationDrafts = data.structured?.reservations
        if (Array.isArray(reservationDrafts) && reservationDrafts.length > 0 && onApplyReservations) {
          const outcomes = onApplyReservations(reservationDrafts)
          for (const o of outcomes) {
            if (o.kind === "created") {
              algoSeGuardo = true
              appliedNote += `\n\n✅ CRM: Reservation created — ${o.label} · ${o.ref}`
            } else if (o.kind === "duplicate") {
              appliedNote += `\n\nℹ️ CRM: That trip is already registered — not duplicated. ${o.label}`
            } else {
              appliedNote += `\n\n⚠️ CRM: ${o.reason}`
            }
          }
        } else if (data.structured?.alreadyBooked) {
          appliedNote += `\n\nℹ️ CRM: That trip is already registered — not duplicated.`
        }
        let replyText = data.reply
        const aiDiceGuardado = /registrad[oa]|guardad[oa]|listo|hecho/i.test(replyText)
        if (aiDiceGuardado && !algoSeGuardo && pendingSchedules.length === 0) {
          replyText += "\n\n⚠️ Note: nothing was saved yet. If you see this message, tell me what failed."
        }
        const full = replyText + appliedNote
        setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: "assistant", content: full, time: nowTime() }])
        if (voiceReplyRef.current) speak(full)
      } else {
        setMessages((prev) => [
          ...prev,
          { id: `e-${Date.now()}`, role: "assistant", content: `⚠️ Error: ${data.error || "Couldn't get a response"}`, time: nowTime() },
        ])
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: "assistant", content: "⚠️ Connection error talking to the assistant.", time: nowTime() },
      ])
    } finally {
      setLoading(false)
    }
  }

  /* ---------------- prioridades ---------------- */
  function openPriorities() {
    setGoalDraft(prefs.goal)
    setAlertDraft(prefs.alert80)
    setSheet("priorities")
  }

  function savePriorities() {
    const next = { goal: goalDraft, alert80: alertDraft }
    setPrefs(next)
    try {
      localStorage.setItem(AI_PREFS_KEY, JSON.stringify(next))
    } catch {}
    setSheet(null)
    agentSay(`Goal set to $${next.goal}.${next.alert80 ? " I'll flag you at 80%." : ""}`)
  }

  const nextDue = metrics.finance.scheduledDueSoon[0] as { description: string; amount: number; nextDate: string; days: number } | undefined

  /* ---------------- render de tarjetas ---------------- */
  function sparkPoints(spark: number[]): string {
    if (spark.length < 2) return ""
    const min = Math.min(0, ...spark)
    const max = Math.max(...spark, 1)
    const xs = spark.map((_, i) => (i / (spark.length - 1)) * 300)
    const ys = spark.map((v) => 40 - ((v - min) / (max - min || 1)) * 36)
    return spark.map((_, i) => `${xs[i].toFixed(0)},${ys[i].toFixed(0)}`).join(" ")
  }

  function renderScanCard(card: ScanCard, msgId: string) {
    const matched = card.matched
    const acctLabel = card.accountLabel ?? matched?.accountLabel
    return (
      <div className="card" key={msgId}>
        <div className="card-head">
          <span className="card-tag">RECEIPT SCAN</span>
          {card.status === "reading" && <span className="badge nomatch">Reading…</span>}
          {card.status === "error" && <span className="badge err">Couldn&apos;t read</span>}
          {card.status === "duplicate" && <span className="badge nomatch">Already saved</span>}
          {card.status === "ready" && matched && (
            <span className="badge match">
              <Check size={12} /> Match verified
            </span>
          )}
          {card.status === "ready" && !matched && <span className="badge nomatch">No match yet</span>}
        </div>
        <div className="merchant">{card.vendor}</div>
        {(card.category || card.status !== "reading") && (
          <div className="sub-line">
            {card.dateLabel}
            {card.category ? ` · ${card.category}` : ""}
          </div>
        )}
        {card.amount > 0 && <div className="amount">${card.amount.toFixed(2)}</div>}
        {card.status === "reading" && (
          <div className="match-line" style={{ display: "flex", alignItems: "center", gap: 7 }}>
            <Loader2 size={14} className="spin" /> Reading the receipt…
          </div>
        )}
        {card.status === "ready" && matched && (
          <div className="match-line">
            Matched to <b>{matched.accountLabel}</b> — ${card.amount.toFixed(2)} charge · {dateLabelOf(matched.txDate)}
          </div>
        )}
        {card.status === "ready" && !matched && acctLabel && (
          <div className="match-line">
            Paid with <b>{acctLabel}</b> — no bank line matched yet.
          </div>
        )}
        {card.status === "ready" && !matched && !acctLabel && <div className="match-line">Waiting for the bank line to post…</div>}
        {card.status === "ready" && !matched && (
          <>
            <div className="acct-q">Which bank paid?</div>
            <div className="acct-chips">
              {registers.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={`acct-chip${card.accountId === r.id ? " sel" : ""}`}
                  onClick={() => chooseScanAccount(msgId, r)}
                >
                  {accountLabelOf(r)}
                </button>
              ))}
              <button
                type="button"
                className={`acct-chip${card.accountLabel === "Cash" ? " sel" : ""}`}
                onClick={() => chooseScanAccount(msgId, "cash")}
              >
                Cash
              </button>
            </div>
          </>
        )}
        {card.status === "ready" && (
          <div className="pills">
            <button
              type="button"
              className={`pill${card.classification === "business" ? " sel-biz" : ""}`}
              onClick={() => classifyScan(msgId, "business")}
            >
              BUSINESS
            </button>
            <button
              type="button"
              className={`pill${card.classification === "personal" ? " sel-per" : ""}`}
              onClick={() => classifyScan(msgId, "personal")}
            >
              PERSONAL
            </button>
          </div>
        )}
        {card.classification === "business" && <div className="deduct">Deductible · {card.category} — business use</div>}
        {card.classification && (
          <div className="classified-note">
            <Check size={13} style={{ verticalAlign: -2 }} /> Classified as {card.classification === "business" ? "Business" : "Personal"}
            {acctLabel ? ` · ${acctLabel}` : ""}
          </div>
        )}
        {card.status === "duplicate" && <div className="classified-note">Already in your records — not saved twice.</div>}
      </div>
    )
  }

  function renderPaceCard(card: PaceCard) {
    const pts = sparkPoints(card.spark)
    return (
      <div className="card">
        <div className="card-head">
          <span className="card-tag">LIVE PACE — TODAY</span>
          <span className={`badge ${card.pct >= 50 ? "match" : "nomatch"}`}>{card.pct >= 100 ? "Goal beaten" : card.pct >= 50 ? "On pace" : "Building"}</span>
        </div>
        <div className="pace-nums">
          <div className="pace-big">
            ${card.net.toFixed(0)} <span>net</span>
          </div>
          <div className="pace-big">
            <span>${card.perHour.toFixed(0)}</span>/hr
          </div>
        </div>
        <div className="pace-sub">
          {card.firstTime ? `Per hour since your first job today · ${card.firstTime}` : "No trips yet today"}
          {card.spent > 0 ? ` · $${card.spent.toFixed(0)} spent today` : ""}
        </div>
        <div className="progress">
          <div style={{ width: `${card.pct}%` }} />
        </div>
        <div className="progress-meta">
          <span>
            Goal <b>${card.goal}</b>
          </span>
          <span>
            <b>{card.pct}%</b>
            {card.toGo > 0 ? ` · $${card.toGo.toFixed(0)} to go` : " · done"}
          </span>
        </div>
        {pts && (
          <svg className="spark" viewBox="0 0 300 44" preserveAspectRatio="none" aria-hidden="true">
            <polyline points={pts} fill="none" stroke={T.warn2} strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        )}
        {card.alerts.map((a) => (
          <div className="alert-line" key={a}>
            <span>⚠</span>
            <span>{a}</span>
          </div>
        ))}
      </div>
    )
  }

  /* ---------------- composer: textarea auto-expandible ---------------- */
  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 110)}px`
  }, [input])

  const hasText = input.trim().length > 0

  return (
    <div className="gcx">
      <style>{GCX_CSS}</style>
      <link
        href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=Barlow:wght@400;500;600;700;800&display=swap"
        rel="stylesheet"
      />

      {/* ===== HEADER ===== */}
      <header>
        {onBack && (
          <button type="button" className="icon-btn" aria-label="Back" onClick={onBack} style={{ width: 32, flexBasis: 32 }}>
            <ChevronLeft size={20} />
          </button>
        )}
        <div className="avatar-wrap">
          <div className="avatar-ring">
            <AgenteLoco size={38} />
          </div>
          <div className="status-dot" />
        </div>
        <div className="head-titles">
          <div className="head-title">
            AMANI COPILOT <span className="online-dot" />
            <span className="online-txt">ONLINE</span>
          </div>
          <div className="head-sub">Accounting &amp; Tax Assistant</div>
        </div>
        <button type="button" className="goal-chip" aria-label="Today's goal" onClick={openPriorities}>
          <Target size={13} />
          <span>Goal: ${prefs.goal}</span>
        </button>
        <a
          href="/agents"
          className="icon-btn"
          aria-label="Open AI team workspace"
          title="AI Team"
          style={{ width: "auto", flexBasis: "auto", padding: "0 12px", gap: 6, background: "#F5C518", color: "#0B2A4A", fontWeight: 800, fontSize: 12, letterSpacing: ".6px", textDecoration: "none" }}
        >
          <Users size={16} color="#0B2A4A" /> AGENTS
        </a>
        <button
          type="button"
          className="icon-btn"
          aria-label="Clear chat"
          style={{ width: 32, flexBasis: 32 }}
          onClick={() => {
            if (window.confirm("Delete the whole saved conversation with the copilot?")) {
              try {
                localStorage.removeItem(AI_HISTORY_KEY)
              } catch {}
              setMessages([welcomeMessage()])
            }
          }}
        >
          <Trash2 size={16} color={T.mutedSlate} />
        </button>
      </header>

      {/* ===== CHAT ===== */}
      <main ref={messagesScrollRef}>
        <div className="msg-time">Today · {dateLabelOf(today.key)}</div>
        {messages.map((m) => {
          if (m.card?.kind === "scan") return renderScanCard(m.card, m.id)
          if (m.card?.kind === "pace") return <div key={m.id}>{renderPaceCard(m.card)}</div>
          const isUser = m.role === "user"
          return (
            <div key={m.id} className={`row${isUser ? " me" : ""}`}>
              {!isUser && (
                <div className="mini-avatar">
                  <AgenteLoco size={25} />
                </div>
              )}
              <div className={`bubble ${isUser ? "me" : "agent"}`}>{m.content}</div>
              {isUser && (
                <div className="mini-avatar">
                  {/* Avatar de Miguel en SUS mensajes (orden suya, 2026-11-28):
                      "si soy yo el que estoy mandando el mensaje, soy yo". */}
                  <img src="/logos/miguel-avatar.svg" alt="Miguel" />
                </div>
              )}
            </div>
          )
        })}
        {loading && (
          <div className="row">
            <div className="mini-avatar">
              <AgenteLoco size={25} />
            </div>
            <div className="bubble agent" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Loader2 size={14} className="spin" color={T.warn2} /> Thinking…
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </main>

      {/* ===== COMPOSER — solo (+) · campo · botón dual ===== */}
      <div className="composer">
        <button type="button" className="plus-btn" aria-label="More actions" onClick={() => setSheet("actions")}>
          <Plus size={24} />
        </button>
        <div className="field-wrap">
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault()
                void sendMessage()
              }
            }}
            placeholder="Type or dictate your message..."
            disabled={loading}
          />
          <button type="button" className={`dict-btn${dictating ? " live" : ""}`} aria-label="Dictate" onClick={dictate}>
            <Mic size={17} />
          </button>
        </div>
        <button
          type="button"
          className="dual-btn"
          aria-label={hasText ? "Send" : "Voice mode"}
          onClick={() => {
            if (hasText) void sendMessage()
            else openVoice()
          }}
        >
          {loading ? <Loader2 size={22} className="spin" /> : hasText ? <Send size={22} /> : <Mic size={22} />}
        </button>
      </div>

      {/* ===== SCRIM + SHEETS ===== */}
      <div className={`scrim${sheet ? " open" : ""}`} onClick={() => setSheet(null)} />

      <div className={`sheet${sheet === "actions" ? " open" : ""}`} role="dialog" aria-label="Actions">
        <div className="grab" />
        <button type="button" className="sheet-x" aria-label="Close" onClick={() => setSheet(null)}>
          <X size={15} />
        </button>
        <h3>Add to Copiloto</h3>
        <div className="sheet-sub">Everything in one place — no extra buttons on screen.</div>
        <button
          type="button"
          className="action-row"
          onClick={() => {
            setSheet(null)
            scanFileRef.current?.click()
          }}
        >
          <span className="action-ic">
            <Camera size={20} />
          </span>
          <span>
            <span className="a-t">Scan Receipt</span>
            <span className="a-s">One photo or several at once — I read them and match the bank</span>
          </span>
        </button>
        <button
          type="button"
          className="action-row"
          onClick={() => {
            setSheet(null)
            stmtFileRef.current?.click()
          }}
        >
          <span className="action-ic">
            <Upload size={20} />
          </span>
          <span>
            <span className="a-t">Upload Statement (CSV/PDF)</span>
            <span className="a-s">Bank statement or screenshot — I match every line</span>
          </span>
        </button>
        <button
          type="button"
          className="action-row"
          onClick={() => {
            setSheet(null)
            bankFileRef.current?.click()
          }}
        >
          <span className="action-ic">
            <Landmark size={20} />
          </span>
          <span>
            <span className="a-t">Reconcile Bank</span>
            <span className="a-s">App vs. bank — I flag any difference</span>
          </span>
        </button>
        <button type="button" className="action-row" onClick={openPriorities}>
          <span className="action-ic">
            <Target size={20} />
          </span>
          <span>
            <span className="a-t">Manage Priorities</span>
            <span className="a-s">Today&apos;s goal and pace alerts</span>
          </span>
        </button>
      </div>

      <div className={`sheet${sheet === "priorities" ? " open" : ""}`} role="dialog" aria-label="Priorities">
        <div className="grab" />
        <button type="button" className="sheet-x" aria-label="Close" onClick={() => setSheet(null)}>
          <X size={15} />
        </button>
        <h3>Today&apos;s priorities</h3>
        <div className="sheet-sub">Adjust by touch — or just tell me by voice.</div>
        <div className="goal-stepper">
          <div>
            <div className="g-label">Daily goal</div>
            <div className="g-val">${goalDraft}</div>
          </div>
          <div className="step-btns">
            <button type="button" className="step-btn" aria-label="Less" onClick={() => setGoalDraft((g) => Math.max(50, g - 10))}>
              −
            </button>
            <button type="button" className="step-btn" aria-label="More" onClick={() => setGoalDraft((g) => g + 10)}>
              +
            </button>
          </div>
        </div>
        {nextDue ? (
          <div className="prio-note">
            Next due: <b>{nextDue.description}</b> — ${nextDue.amount.toFixed(2)} · {dateLabelOf(nextDue.nextDate)}
            {nextDue.days <= 0 ? " (due now)" : nextDue.days === 1 ? " (tomorrow)" : ` (in ${nextDue.days} days)`}. Everything else ranks below it today.
          </div>
        ) : (
          <div className="prio-note">No bills due in the next 7 days on your schedule.</div>
        )}
        <div className="toggle-row">
          <span>Alert me at 80% of goal</span>
          <button type="button" className={`toggle${alertDraft ? " on" : ""}`} aria-label="Toggle 80% alert" onClick={() => setAlertDraft((v) => !v)} />
        </div>
        <button type="button" className="save-btn" onClick={savePriorities}>
          Save priorities
        </button>
      </div>

      {/* ===== VOICE MODE ===== */}
      <div className={`voice${voiceOpen ? " open" : ""}`}>
        <div className="voice-top">
          <span className="voice-tag">VOICE MODE</span>
          <button type="button" className="voice-x" aria-label="Close voice mode" onClick={closeVoice}>
            <X size={16} />
          </button>
        </div>
        <div className="voice-agent">
          <div className="halo-glow" />
          <AgenteLoco size={190} glow />
        </div>
        <div className="listening">
          {voiceState === "error" ? "Voice isn't available in this browser" : voiceHeard ? `“${voiceHeard}”` : "Listening…"}
        </div>
        <div className="voice-hint">
          {voiceState === "error" ? (
            "Type your message instead — everything else works the same."
          ) : (
            <>
              Speak naturally. Try: <b>“Set my goal to $300”</b>
            </>
          )}
        </div>
        {voiceState !== "error" && (
          <div className="wave" aria-hidden="true">
            {Array.from({ length: 21 }).map((_, i) => (
              <i key={i} />
            ))}
          </div>
        )}
        <div className="voice-cards">
          <div className="v-card">
            <div className="vc-ic">
              <Wallet size={18} />
            </div>
            <div className="vc-l">Spent today</div>
            <div className="vc-v">${today.spent.toFixed(0)}</div>
          </div>
          <div className="v-card">
            <div className="vc-ic">
              <Target size={18} />
            </div>
            <div className="vc-l">Goal</div>
            <div className="vc-v">${prefs.goal}</div>
          </div>
          <div className="v-card">
            <div className="vc-ic">
              <TrendingUp size={18} />
            </div>
            <div className="vc-l">Net today</div>
            <div className="vc-v">${today.net.toFixed(0)}</div>
          </div>
        </div>
        <button
          type="button"
          className="voice-mic"
          aria-label="Microphone"
          onClick={() => {
            if (voiceState === "error") closeVoice()
            else openVoice()
          }}
        >
          <Mic size={30} />
        </button>
        <div className="voice-hint" style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 5 }}>
          <ArrowRight size={13} color={T.warn2} /> Answers come back short — and spoken when you ask by voice.
        </div>
      </div>

      <div className={`toast${toast ? " show" : ""}`}>{toast}</div>

      {/* ===== inputs ocultos ===== */}
      <input ref={scanFileRef} type="file" accept="image/*" multiple onChange={handleScanFiles} className="hidden" style={{ display: "none" }} />
      <input ref={stmtFileRef} type="file" accept=".csv,.txt,.pdf,image/*" onChange={handleStatementFile} className="hidden" style={{ display: "none" }} />
      <input ref={bankFileRef} type="file" accept=".csv,.txt,text/csv,text/plain" onChange={handleBankFile} className="hidden" style={{ display: "none" }} />
    </div>
  )
}
