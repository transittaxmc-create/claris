"use client"

// SOBRES — caparazón (Miguel, 2026-10-18). Página en MÁS.
// Estructura solamente: ver sobres, crear más, editar nombre/meta,
// apartar manualmente. Sin conexión al banco todavía.

import { useEffect, useState } from "react"
import { Plus, Pencil, Check, X, RotateCcw } from "lucide-react"
import {
  loadSobres,
  saveSobres,
  newSobre,
  resetSobres,
  money,
  type Sobre,
} from "./sobres-store"

const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100

function SobreCard(props: {
  sobre: Sobre
  onChange: (s: Sobre) => void
  onDelete: () => void
}) {
  const { sobre, onChange, onDelete } = props
  const [editName, setEditName] = useState(false)
  const [nameDraft, setNameDraft] = useState(sobre.nombre)
  const [metaDraft, setMetaDraft] = useState(String(sobre.meta || ""))
  const [addDraft, setAddDraft] = useState("")

  const restante = r2(sobre.meta - sobre.asignado)
  const pct = sobre.meta > 0 ? Math.min(100, Math.max(0, (sobre.asignado / sobre.meta) * 100)) : 0
  const completo = sobre.meta > 0 && sobre.asignado >= sobre.meta - 0.009

  const commitName = () => {
    const n = nameDraft.trim()
    if (n) onChange({ ...sobre, nombre: n })
    else setNameDraft(sobre.nombre)
    setEditName(false)
  }
  const commitMeta = () => {
    onChange({ ...sobre, meta: Math.max(0, Number(metaDraft) || 0) })
  }
  const apartar = () => {
    const v = Number(addDraft)
    if (!Number.isFinite(v) || v <= 0) return
    onChange({ ...sobre, asignado: r2(sobre.asignado + v) })
    setAddDraft("")
  }
  const quitar = () => {
    const v = Number(addDraft)
    if (!Number.isFinite(v) || v <= 0) return
    onChange({ ...sobre, asignado: r2(Math.max(0, sobre.asignado - v)) })
    setAddDraft("")
  }

  return (
    <div className="rounded-[14px] border border-[var(--n1-border)] bg-[var(--s1)] p-3">
      <div className="flex items-center gap-2">
        {editName ? (
          <input
            autoFocus
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => e.key === "Enter" && commitName()}
            className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-[color-mix(in_srgb,_var(--ink)_14%,_transparent)] bg-[var(--bg-app)] px-2 py-1 text-sm font-bold text-[var(--ink)]"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setNameDraft(sobre.nombre)
              setEditName(true)
            }}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
          >
            <span className="truncate text-sm font-extrabold text-[var(--ink)]">{sobre.nombre}</span>
            <Pencil className="size-3 shrink-0 text-[var(--ink)]/40" />
          </button>
        )}
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Delete envelope ${sobre.nombre}`}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg text-[var(--ink)]/40 active:scale-95"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="mt-2.5 grid grid-cols-3 gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink)]/50">Goal</p>
          <div className="flex items-center gap-1">
            <span className="font-barlow-condensed text-base font-bold text-[var(--ink)]">$</span>
            <input
              type="number"
              inputMode="decimal"
              value={metaDraft}
              onChange={(e) => setMetaDraft(e.target.value)}
              onBlur={commitMeta}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              placeholder="0.00"
              className="min-h-[44px] w-full min-w-0 rounded-lg border border-[color-mix(in_srgb,_var(--ink)_14%,_transparent)] bg-[var(--bg-app)] px-2 py-1 text-sm font-bold text-[var(--ink)]"
            />
          </div>
        </div>
        <div className="min-w-0 text-right">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink)]/50">Set aside</p>
          <p className="truncate font-barlow-condensed text-base font-bold text-[var(--ink)]">{money(sobre.asignado)}</p>
        </div>
        <div className="min-w-0 text-right">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink)]/50">To go</p>
          <p className={`truncate font-barlow-condensed text-base font-bold ${restante <= 0 && sobre.meta > 0 ? "text-[var(--ink)]/45" : "text-[var(--ink)]"}`}>
            {sobre.meta > 0 ? money(Math.max(0, restante)) : "—"}
          </p>
        </div>
      </div>

      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[color-mix(in_srgb,_var(--ink)_10%,_transparent)]">
        <div
          className={`h-full rounded-full ${completo ? "bg-[var(--n1-pos)]" : "bg-[var(--ink)]/50"}`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="mt-2.5 flex gap-1.5">
        <input
          type="number"
          inputMode="decimal"
          value={addDraft}
          onChange={(e) => setAddDraft(e.target.value)}
          placeholder="Amount"
          className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-[color-mix(in_srgb,_var(--ink)_14%,_transparent)] bg-[var(--bg-app)] px-2 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink)]/35"
        />
        <button
          type="button"
          onClick={apartar}
          className="flex min-h-[44px] items-center gap-1 rounded-lg bg-[var(--yellow)] px-2.5 py-1.5 text-xs font-extrabold text-[var(--s0)] active:scale-95"
        >
          <Plus className="size-3.5" /> Set aside
        </button>
        <button
          type="button"
          onClick={quitar}
          className="min-h-[44px] rounded-lg border border-[color-mix(in_srgb,_var(--ink)_14%,_transparent)] px-2.5 py-1.5 text-xs font-bold text-[var(--ink)]/80 active:scale-95"
        >
          Remove
        </button>
      </div>

      {completo && (
        <p className="mt-2 flex items-center gap-1 text-[10px] font-bold text-[var(--n1-pos)]">
          <Check className="size-3" /> Ready to pay
        </p>
      )}
    </div>
  )
}

export function SobresScreen() {
  const [sobres, setSobres] = useState<Sobre[]>([])
  const [nombre, setNombre] = useState("")
  const [meta, setMeta] = useState("")

  useEffect(() => {
    setSobres(loadSobres())
  }, [])

  const update = (next: Sobre[]) => {
    setSobres(next)
    saveSobres(next)
  }

  const crear = () => {
    const n = nombre.trim()
    if (!n) return
    update([...sobres, newSobre(n, Number(meta) || 0)])
    setNombre("")
    setMeta("")
  }

  const totalMeta = r2(sobres.reduce((s, x) => s + (Number(x.meta) || 0), 0))
  const totalAsignado = r2(sobres.reduce((s, x) => s + (Number(x.asignado) || 0), 0))

  return (
    <div className="flex h-full flex-col bg-[var(--bg-app)]">
      <div className="flex-1 space-y-2.5 overflow-y-auto px-2 py-2">
        <div className="px-1 pt-1">
          <p className="font-barlow-condensed text-lg font-bold tracking-wide text-[var(--ink)]">ENVELOPES</p>
          <p className="text-[11px] leading-snug text-[var(--ink)]/55">
            Set aside money per bill before it's due. Manual for now — bank connection coming later.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-[14px] border border-[var(--n1-border)] bg-[var(--s1)] p-2.5 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink)]/50">Goals</p>
            <p className="font-barlow-condensed text-base font-bold text-[var(--ink)]">{money(totalMeta)}</p>
          </div>
          <div className="rounded-[14px] border border-[var(--n1-border)] bg-[var(--s1)] p-2.5 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink)]/50">Set aside</p>
            <p className="font-barlow-condensed text-base font-bold text-[var(--ink)]">{money(totalAsignado)}</p>
          </div>
          <div className="rounded-[14px] border border-[var(--n1-border)] bg-[var(--s1)] p-2.5 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink)]/50">To set aside</p>
            <p className="font-barlow-condensed text-base font-bold text-[var(--ink)]">{money(Math.max(0, r2(totalMeta - totalAsignado)))}</p>
          </div>
        </div>

        {sobres.map((s) => (
          <SobreCard
            key={s.id}
            sobre={s}
            onChange={(next) => update(sobres.map((x) => (x.id === s.id ? next : x)))}
            onDelete={() => update(sobres.filter((x) => x.id !== s.id))}
          />
        ))}

        <div className="rounded-[14px] border border-dashed border-[color-mix(in_srgb,_var(--ink)_20%,_transparent)] bg-[var(--s1)]/60 p-3">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-[var(--ink)]/60">New envelope</p>
          <div className="flex gap-1.5">
            <input
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Name (e.g. Insurance)"
              className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-[color-mix(in_srgb,_var(--ink)_14%,_transparent)] bg-[var(--bg-app)] px-2 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink)]/35"
            />
            <input
              type="number"
              inputMode="decimal"
              value={meta}
              onChange={(e) => setMeta(e.target.value)}
              placeholder="Goal"
              className="min-h-[44px] w-24 rounded-lg border border-[color-mix(in_srgb,_var(--ink)_14%,_transparent)] bg-[var(--bg-app)] px-2 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink)]/35"
            />
            <button
              type="button"
              onClick={crear}
              aria-label="Create envelope"
              className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[var(--s2)] text-[var(--ink)] active:scale-95"
            >
              <Plus className="size-5" strokeWidth={2.5} />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => update(resetSobres())}
          className="mx-auto flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 py-2 text-[10px] font-bold text-[var(--ink)]/40 active:scale-95"
        >
          <RotateCcw className="size-3" /> Reset the 3 envelopes
        </button>
      </div>
    </div>
  )
}
