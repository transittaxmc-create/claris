"use client"

/**
 * Trip Report PDF (Miguel, 2026-11-24): reporte de viajes en PDF formato
 * carta, con el diseño que Miguel aprobó en el ejemplo del 24-nov
 * (membrete Island City Transit, tabla por viaje con pasajero/ruta/
 * voucher-conf-ref, resumen del período y firma).
 *
 * Vive en REPORTS como una sección propia. Miguel escoge plataforma
 * (una o todas, con subtotal por plataforma) y un día o un rango, y el
 * PDF se genera en el momento con el mismo mecanismo de los demás
 * reportes de la app (documento HTML limpio + Print / Save as PDF del
 * teléfono). Nada se guarda ni se envía solo.
 */
import { useMemo, useState } from "react"
import { L, txApp } from "@/lib/app-lang"
import { FileText, Printer } from "lucide-react"
import { cn } from "@/lib/utils"
import { localDateKey } from "@/lib/dates"
import { PLATFORMS, grossOf, money, tripDateOf, type Trip } from "./types"

const NAVY = "#12263f"
const GOLD = "#c59e2c"
const LIGHT = "#eef1f5"
const GRAY = "#5a626c"
const DARK = "#1e2228"

function esc(s: string | number): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

/** "2026-11-24" → "Tuesday, November 24, 2026" (fecha local, sin zona). */
function longDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number)
  if (!y || !m || !d) return isoDate
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  })
}

/** "2026-11-24" → "November 24, 2026". */
function shortDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number)
  if (!y || !m || !d) return isoDate
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  })
}

/** Hora del viaje en formato carta: "09:00" → "9:00 AM". */
function fmtTime(t: Trip): string {
  const raw = String(t.time ?? "").trim()
  const m = raw.match(/^(\d{1,2}):(\d{2})/)
  if (m) {
    let h = Number(m[1])
    const ap = h >= 12 ? "PM" : "AM"
    h = h % 12 === 0 ? 12 : h % 12
    return `${h}:${m[2]} ${ap}`
  }
  if (raw) return raw
  const dt = (t.raw as { datetime?: unknown } | undefined)?.datetime
  if (typeof dt === "string" && dt.length >= 16) return fmtTime({ ...t, time: dt.slice(11, 16) })
  return ""
}

type DispatchInfo = { passenger?: string; confNo?: string; refId?: string; fop?: string }

/**
 * Pasajero, Conf#, RefId y FOP viven en la línea de detalle del despacho
 * (raw.dispatchNotes; el `notes` de sesión cuando está). Se extraen de
 * ahí; un viaje manual simplemente no los trae y la columna muestra lo
 * que haya (su voucher va en t.ref). Nada se inventa.
 */
function dispatchInfo(t: Trip): DispatchInfo {
  const texts: string[] = []
  const dn = (t.raw as { dispatchNotes?: unknown } | undefined)?.dispatchNotes
  if (typeof dn === "string" && dn) texts.push(dn)
  const sessionNotes = (t as Trip & { notes?: string }).notes
  if (typeof sessionNotes === "string" && sessionNotes) texts.push(sessionNotes)
  const text = texts.join(" · ")
  if (!text) return {}
  const grab = (re: RegExp) => {
    const m = text.match(re)
    return m ? m[1].trim() : undefined
  }
  return {
    passenger: grab(/Passenger:\s*([^·]+)/),
    confNo: grab(/Conf#\s*([^·\s]+)/),
    refId: grab(/RefId\s*([^·\s]+)/),
    fop: grab(/FOP:\s*([^·]+)/),
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100
const num = (n: number) =>
  (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

type Row = {
  trip: Trip
  info: DispatchInfo
  total: number
  fee: number
  net: number
}

function buildRows(trips: Trip[]): Row[] {
  return [...trips]
    .sort((a, b) => {
      const d = tripDateOf(a).localeCompare(tripDateOf(b))
      if (d !== 0) return d
      return fmtTime(a).localeCompare(fmtTime(b))
    })
    .map((trip) => {
      const total = round2(grossOf(trip))
      const fee = round2(Number(trip.platformFee) || 0)
      return { trip, info: dispatchInfo(trip), total, fee, net: round2(total - fee) }
    })
}

function sumRows(rows: Row[]) {
  return {
    count: rows.length,
    fares: round2(rows.reduce((s, r) => s + (Number(r.trip.earnings) || 0), 0)),
    tolls: round2(rows.reduce((s, r) => s + (Number(r.trip.toll) || 0), 0)),
    total: round2(rows.reduce((s, r) => s + r.total, 0)),
    fees: round2(rows.reduce((s, r) => s + r.fee, 0)),
    net: round2(rows.reduce((s, r) => s + r.net, 0)),
  }
}

function rowHtml({ trip, info, total, fee, net }: Row, alt: boolean, showDate: boolean): string {
  // Guion que no se parte (U+2011): el número de voucher/ref es una sola
  // pieza y no debe romperse a mitad de línea en la columna angosta.
  const nb = (s: string) => esc(s).replace(/-/g, "‑")
  const voucherLines: string[] = []
  if (trip.ref) voucherLines.push(`Voucher ${nb(trip.ref)}`)
  if (info.confNo) voucherLines.push(`Conf# ${nb(info.confNo)}`)
  if (info.refId) voucherLines.push(`Ref ${nb(info.refId)}`)
  const extras: string[] = []
  if ((Number(trip.tips) || 0) > 0) extras.push(`Tips $${num(trip.tips)}`)
  if ((Number(trip.extraCash) || 0) > 0) extras.push(`Extra cash $${num(trip.extraCash)}`)
  const timeLabel = [showDate ? shortDate(tripDateOf(trip)) : "", fmtTime(trip)].filter(Boolean).join(" ")
  return `<tr${alt ? ' class="alt"' : ""}>
    <td class="time">${esc(timeLabel)}</td>
    <td>
      ${info.passenger ? `<div class="pax">${esc(info.passenger)}</div>` : ""}
      <div class="route">Pickup: ${esc(trip.pickup || "-")}<br/>Drop-off: ${esc(trip.dropoff || "-")}</div>
      ${extras.length ? `<div class="route">${esc(extras.join(" · "))}</div>` : ""}
      ${trip.status === "matched" ? `<div class="status">Status: Matched (payment received)</div>` : ""}
    </td>
    <td class="vouch">${voucherLines.length ? voucherLines.join("<br/>") : "-"}</td>
    <td class="r">${num(trip.earnings)}</td>
    <td class="r">${(Number(trip.toll) || 0) > 0 ? num(trip.toll) : "-"}</td>
    <td class="r total">${num(total)}</td>
    <td class="r">${num(fee)}</td>
    <td class="r net">${num(net)}</td>
  </tr>`
}

function tableHtml(rows: Row[], showDate: boolean): string {
  const body = rows.map((r, i) => rowHtml(r, i % 2 === 1, showDate)).join("")
  return `<table class="trips">
  <colgroup><col style="width:10%"/><col style="width:31%"/><col style="width:18.5%"/><col style="width:8%"/><col style="width:7.5%"/><col style="width:9.5%"/><col style="width:7%"/><col style="width:8.5%"/></colgroup>
  <thead><tr><th>TIME</th><th>PASSENGER / ROUTE</th><th>VOUCHER / CONF / REF</th><th class="r">FARE</th><th class="r">TOLL</th><th class="r">TOTAL</th><th class="r">FEE</th><th class="r">NET</th></tr></thead>
  <tbody>${body}</tbody>
</table>`
}

type Sums = ReturnType<typeof sumRows>

// Classic Ryde cobra $10.00 por PAGO Early Pay ("Get Paid Now") por la
// transferencia al banco — por pago, NO por trabajo (verificado: invoice
// 539300, $44.03 − $10.00 = $34.03 llegados). Es una línea de REFERENCIA
// para comparar cuando llega el dinero: no se reparte entre trabajos ni
// entra en el neto por trabajo (Miguel, 2026-11-25).
const EARLY_PAY_FEE = 10
const EARLY_PAY_REF_TEXT =
  "Early Pay fee (transfer to your bank): $10.00 per payment — not included in the net per job."

function earlyPayNoteHtml(net: number, withArrival: boolean): string {
  let h = `<div class="refnote">${esc(txApp(EARLY_PAY_REF_TEXT))}`
  if (withArrival) {
    h += `<br/>${L(`If this day is paid in a single Early Pay payment, you would receive $${num(round2(net - EARLY_PAY_FEE))}.`, `Si este día se cobra en un solo pago Early Pay, llegarían $${num(round2(net - EARLY_PAY_FEE))}.`)}`
  }
  return h + `</div>`
}

function summaryHtml(title: string, s: Sums, noteHtml?: string): string {
  return `<div class="summary">
  <div class="summary-title">${esc(title)}</div>
  <table class="sumrows">
    <tr><td>Trips</td><td class="r">${s.count}</td></tr>
    <tr><td>Fares</td><td class="r">$${num(s.fares)}</td></tr>
    <tr><td>Tolls</td><td class="r">$${num(s.tolls)}</td></tr>
    <tr class="bruto"><td>${txApp("GROSS")}</td><td class="r">$${num(s.total)}</td></tr>
    <tr><td>Platform fees</td><td class="r">${s.fees > 0 ? `-$${num(s.fees)}` : `$${num(0)}`}</td></tr>
    <tr class="grand"><td>NET</td><td class="r">$${num(s.net)}</td></tr>
  </table>
  ${noteHtml ?? ""}
</div>`
}

export function buildTripReportHtml(args: {
  platformLabel: string
  groups: { platform: string; rows: Row[] }[]
  from: string
  to: string
}): string {
  const { platformLabel, groups, from, to } = args
  const singleDay = from === to
  const periodLabel = singleDay ? `${longDate(from)} (single day)` : `${shortDate(from)} - ${shortDate(to)}`
  const periodShort = singleDay ? longDate(from) : `${shortDate(from)} - ${shortDate(to)}`
  const summaryKind = singleDay ? "DAY SUMMARY" : "PERIOD SUMMARY"
  const showDate = !singleDay
  const today = localDateKey(new Date())

  const allRows = groups.flatMap((g) => g.rows)
  const grand = sumRows(allRows)
  const fops = [...new Set(allRows.map((r) => r.info.fop).filter((f): f is string => Boolean(f)))]

  let body = ""
  if (groups.length === 1) {
    const g = groups[0]
    const s = sumRows(g.rows)
    body += tableHtml(g.rows, showDate)
    body += summaryHtml(
      `${summaryKind} - ${g.platform} · ${periodShort}`,
      s,
      g.platform === "Classic Ryde" ? earlyPayNoteHtml(s.net, singleDay) : undefined,
    )
  } else {
    for (const g of groups) {
      const s = sumRows(g.rows)
      body += `<h2 class="plat">${esc(g.platform)}</h2>`
      body += tableHtml(g.rows, showDate)
      body += summaryHtml(
        `Subtotal - ${g.platform}`,
        s,
        g.platform === "Classic Ryde" ? earlyPayNoteHtml(s.net, false) : undefined,
      )
    }
    body += summaryHtml(`${summaryKind} - All platforms · ${periodShort}`, grand)
  }
  if (fops.length) {
    body += `<div class="notes"><h3>Notes</h3><p>${fops.map((f) => `FOP: ${esc(f)}.`).join("<br/>")}</p></div>`
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Trip Report - ${esc(platformLabel)} - ${esc(from)}${singleDay ? "" : `_${esc(to)}`}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: Helvetica, Arial, sans-serif; margin: 0; padding: 24px; color: ${DARK}; background: #fff; }
  .no-print { margin-bottom: 16px; }
  .band { background: ${NAVY}; border-bottom: 3px solid ${GOLD}; padding: 16px 18px 13px; }
  .band, table.trips th, .summary, table.trips tr.alt td { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .band .name { color: #fff; font-size: 21px; font-weight: 700; letter-spacing: 0.04em; }
  .band .sub { color: #d6dee9; font-size: 10.5px; margin-top: 3px; }
  h1 { color: ${NAVY}; font-size: 17px; margin: 16px 0 8px; letter-spacing: 0.02em; }
  table.meta { border-collapse: collapse; font-size: 11.5px; }
  table.meta td { padding: 2.5px 0; vertical-align: top; }
  table.meta td.k { font-weight: 700; width: 92px; }
  .rule { border: none; border-top: 1px solid #c8ced6; margin: 10px 0 12px; }
  h2.plat { color: ${NAVY}; font-size: 13px; margin: 18px 0 6px; text-transform: uppercase; letter-spacing: 0.05em; }
  table.trips { width: 100%; border-collapse: collapse; table-layout: fixed; }
  table.trips th { background: ${NAVY}; color: #fff; font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.04em; text-align: left; padding: 6px 5px; }
  table.trips th.r, table.trips td.r { text-align: right; }
  table.trips td { padding: 6px 5px; vertical-align: top; border-bottom: 1px solid #dee2e8; font-size: 9.5pt; }
  table.trips tr.alt td { background: ${LIGHT}; }
  table.trips td.time { font-weight: 700; font-size: 9pt; }
  .pax { font-weight: 700; font-size: 9.5pt; margin-bottom: 2px; }
  .route { color: ${GRAY}; font-size: 7.9pt; line-height: 1.4; }
  .status { color: ${GRAY}; font-size: 7.9pt; font-style: italic; margin-top: 2px; }
  td.vouch { font-size: 7.7pt; line-height: 1.45; word-break: break-word; }
  td.total { font-weight: 700; }
  td.net { font-weight: 700; color: ${NAVY}; }
  .summary { background: ${LIGHT}; padding: 11px 14px 9px; margin-top: 14px; break-inside: avoid; }
  .summary-title { color: ${NAVY}; font-weight: 700; font-size: 10.5pt; margin-bottom: 5px; }
  table.sumrows { border-collapse: collapse; font-size: 9.5pt; }
  table.sumrows td { padding: 1.8px 0; }
  table.sumrows td.r { text-align: right; width: 110px; font-variant-numeric: tabular-nums; }
  table.sumrows tr.grand td { font-weight: 700; }
  table.sumrows tr.bruto td { font-weight: 700; border-top: 1px solid #c8ced6; padding-top: 4px; }
  .refnote { color: ${GRAY}; font-size: 8pt; line-height: 1.45; margin-top: 6px; }
  .notes { margin-top: 16px; break-inside: avoid; }
  .notes h3 { color: ${NAVY}; font-size: 10.5pt; margin: 0 0 4px; }
  .notes p { font-size: 9pt; line-height: 1.55; margin: 0; }
  .sign { margin-top: 38px; break-inside: avoid; }
  .sign .line { border-top: 1px solid ${DARK}; width: 250px; margin-bottom: 5px; }
  .sign .who { font-size: 10.5pt; }
  .sign .co { color: ${GRAY}; font-size: 8.5pt; margin-top: 1px; }
  tr { break-inside: avoid; }
  @page { size: Letter; margin: 10mm 10mm 16mm;
    @bottom-center { content: "Generated by Copiloto - Island City Transit - Page " counter(page) " of " counter(pages); font-family: Helvetica, Arial, sans-serif; font-size: 7.5pt; color: ${GRAY}; } }
  @media print { body { padding: 0; } .no-print { display: none; } }
</style>
</head>
<body>
  <div class="no-print">
    <button onclick="window.print()" style="padding:10px 16px;font-weight:700;border-radius:8px;border:none;background:#FBBF24;cursor:pointer">
      Print / Save as PDF
    </button>
  </div>
  <div class="band">
    <div class="name">ISLAND CITY TRANSIT</div>
    <div class="sub">Private Car Service &middot; Long Island, NY &middot; (934) 208-1400</div>
  </div>
  <h1>TRIP REPORT</h1>
  <table class="meta">
    <tr><td class="k">Platform:</td><td>${esc(platformLabel)}</td></tr>
    <tr><td class="k">Period:</td><td>${esc(periodLabel)}</td></tr>
    <tr><td class="k">Driver:</td><td>Miguel Cabrera</td></tr>
    <tr><td class="k">Report date:</td><td>${esc(shortDate(today))}</td></tr>
  </table>
  <hr class="rule"/>
  ${body}
  <div class="sign">
    <div class="line"></div>
    <div class="who">Miguel Cabrera</div>
    <div class="co">Island City Transit</div>
  </div>
  <script>setTimeout(function(){ window.print(); }, 350);</script>
</body>
</html>`
}

export function TripReport({ trips }: { trips: Trip[] }) {
  const today = localDateKey(new Date())
  const [platform, setPlatform] = useState<string>("ALL")
  const [mode, setMode] = useState<"day" | "range">("day")
  const [day, setDay] = useState(today)
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)

  const range = mode === "day" ? { from: day, to: day } : { from: from <= to ? from : to, to: from <= to ? to : from }

  const selection = useMemo(() => {
    const inSel = trips.filter((t) => {
      const d = tripDateOf(t)
      return d >= range.from && d <= range.to && (platform === "ALL" || t.platform === platform)
    })
    const byPlatform = new Map<string, Trip[]>()
    for (const t of inSel) {
      const arr = byPlatform.get(t.platform) ?? []
      arr.push(t)
      byPlatform.set(t.platform, arr)
    }
    const groups = PLATFORMS.filter((p) => byPlatform.has(p)).map((p) => ({
      platform: p as string,
      rows: buildRows(byPlatform.get(p) ?? []),
    }))
    const total = sumRows(groups.flatMap((g) => g.rows))
    return { groups, total }
  }, [trips, platform, range.from, range.to])

  function generate() {
    if (selection.groups.length === 0) return
    const html = buildTripReportHtml({
      platformLabel: platform === "ALL" ? "All platforms" : platform,
      groups: selection.groups,
      from: range.from,
      to: range.to,
    })
    const w = window.open("", "_blank")
    if (!w) {
      alert("Allow pop-ups to generate the Trip Report PDF.")
      return
    }
    w.document.write(html)
    w.document.close()
  }

  const chip = (active: boolean) =>
    cn(
      "shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold",
      active ? "border-sky-400/70 bg-sky-400/10 text-sky-300" : "border-neutral-700 text-neutral-400",
    )

  return (
    <section className="rounded-2xl border border-neutral-800 bg-neutral-900/40 p-3">
      <p className="mb-1 flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-white">
        <FileText className="size-3.5 text-sky-300" /> TRIP REPORT PDF
      </p>
      <p className="mb-2 text-[10px] text-neutral-500">
        Letter-style report with every trip of the day — passenger, route, voucher / conf / ref, fare, toll, total,
        fee and net. For reconciling or a claim.
      </p>

      <p className="mb-1.5 text-[9px] font-bold tracking-wide text-neutral-500">PLATFORM</p>
      <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button type="button" onClick={() => setPlatform("ALL")} className={chip(platform === "ALL")}>
          ALL PLATFORMS
        </button>
        {PLATFORMS.map((p) => (
          <button key={p} type="button" onClick={() => setPlatform(p)} className={chip(platform === p)}>
            {p}
          </button>
        ))}
      </div>

      <p className="mb-1.5 mt-2 text-[9px] font-bold tracking-wide text-neutral-500">PERIOD</p>
      <div className="flex gap-1.5">
        <button type="button" onClick={() => setMode("day")} className={chip(mode === "day")}>
          ONE DAY
        </button>
        <button type="button" onClick={() => setMode("range")} className={chip(mode === "range")}>
          DATE RANGE
        </button>
      </div>
      {mode === "day" ? (
        <div className="mt-2">
          <input
            type="date"
            value={day}
            onChange={(e) => setDay(e.target.value || today)}
            className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-xs text-white [color-scheme:dark]"
          />
        </div>
      ) : (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[9px] font-bold text-neutral-500">FROM</span>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value || today)}
              className="rounded-xl border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-xs text-white [color-scheme:dark]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[9px] font-bold text-neutral-500">UNTIL</span>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value || today)}
              className="rounded-xl border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-xs text-white [color-scheme:dark]"
            />
          </label>
        </div>
      )}

      <p className="mt-2 text-[10px] text-neutral-500">
        {selection.total.count === 0
          ? "No trips in this selection."
          : `${selection.total.count} trip${selection.total.count === 1 ? "" : "s"} · {txApp("gross")} ${money(selection.total.total)} · fees ${money(selection.total.fees)} · {txApp("net")} ${money(selection.total.net)}`}
      </p>
      {platform === "ALL" && selection.groups.length > 0 && (
        <ul className="mt-1 space-y-1">
          {selection.groups.map((g) => {
            const s = sumRows(g.rows)
            return (
              <li key={g.platform} className="text-[10px] leading-snug text-neutral-500">
                <span className="font-bold text-neutral-300">{g.platform}</span> · {txApp("gross")} {money(s.total)} · fees{" "}
                {money(s.fees)} · {txApp("net")} {money(s.net)}
                {g.platform === "Classic Ryde" && <span className="block text-neutral-600">{EARLY_PAY_REF_TEXT}</span>}
              </li>
            )
          })}
        </ul>
      )}
      {platform === "Classic Ryde" && selection.total.count > 0 && (
        <p className="mt-1 text-[10px] leading-snug text-neutral-600">
          {EARLY_PAY_REF_TEXT}
          {mode === "day" && (
            <>
              <br />
              {L(`If this day is paid in a single Early Pay payment, you would receive ${money(round2(selection.total.net - EARLY_PAY_FEE))}.`, `If this day is collected in a single Early Pay payment, you would receive ${money(round2(selection.total.net - EARLY_PAY_FEE))}.`)}
            </>
          )}
        </p>
      )}
      <button
        type="button"
        onClick={generate}
        disabled={selection.total.count === 0}
        className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-yellow-400 py-3 text-sm font-extrabold text-black active:scale-[0.99] disabled:opacity-40"
      >
        <Printer className="size-4" /> Generate Trip Report PDF
      </button>
    </section>
  )
}
