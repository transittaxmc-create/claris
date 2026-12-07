"use client"

import { useRef, useState } from "react"
import { cn } from "@/lib/utils"
import { moneyTextFromNumber, moneyTextToNumber, normalizeMoneyText, rollingMoneyFromText, rollingMoneyText } from "@/lib/money"

// Campo de dinero reutilizable con soporte de signo negativo (ver lib/money.ts).
//
// No lleva botón de signo en la caja: el "-" se escribe directamente con el
// teclado. Por eso el input es type="text" (con type="number" el navegador
// descartaría el "-" y los estados intermedios tipo "12."), mientras que
// inputMode="decimal" conserva el teclado numérico en el teléfono.

export function MoneyInput({
  label,
  color,
  value,
  onChange,
  size = "lg",
  placeholder = "0.00",
}: {
  label: string
  color?: string
  value: number
  onChange: (n: number) => void
  size?: "lg" | "sm"
  placeholder?: string
}) {
  // null = no se está editando -> se muestra el valor numérico real.
  const [text, setText] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const display = text ?? moneyTextFromNumber(value)
  const negative = display.trim().startsWith("-")
  const lg = size === "lg"

  // Punto rodando (Miguel, 2026-11-24): los dígitos que se teclean SON
  // los centavos — 4-0-2-5 -> $40.25, sin presionar la tecla del punto.
  function edit(next: string) {
    const shown = rollingMoneyText(next)
    setText(shown)
    onChange(rollingMoneyFromText(next))
  }

  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1.5">
      <span className={cn("font-bold tracking-wide", lg ? "text-[11px]" : "text-[10px]", color ?? "text-neutral-400")}>
        {label}
      </span>
      <div
        className={cn(
          // flex-1: la caja estira a lo alto de su fila (en Edit trip el
          // cuadro PLATFORM FEE quedaba corto junto al HOUR con su fecha).
          "flex flex-1 items-center gap-1 rounded-xl border bg-[var(--s1)] focus-within:border-neutral-500",
          negative ? "border-[var(--n1-neg)]/70" : "border-[var(--n1-border)]",
          lg ? "min-h-[4.5rem] px-4 py-3.5" : "min-h-[3.5rem] px-2.5 py-2",
        )}
      >
        <span className={cn("shrink-0 text-neutral-500", lg ? "text-sm" : "text-xs")}>$</span>
        <input
          ref={inputRef}
          // type="text" a propósito: con type="number" el navegador descarta los
          // estados intermedios que el usuario está escribiendo ("-", "12.").
          // inputMode="decimal" mantiene el teclado numérico en el teléfono.
          type="text"
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={display}
          onFocus={() => setText(moneyTextFromNumber(value))}
          onBlur={() => {
            const clean = normalizeMoneyText(display)
            setText(null)
            onChange(moneyTextToNumber(clean))
          }}
          onChange={(e) => edit(e.target.value)}
          placeholder={placeholder}
          className={cn(
            "w-full min-w-0 bg-transparent font-barlow-condensed font-semibold outline-none placeholder:text-neutral-600",
            negative ? "text-[var(--n1-neg)]" : "text-white",
            lg ? "text-xl" : "text-sm",
          )}
        />
      </div>
    </label>
  )
}
