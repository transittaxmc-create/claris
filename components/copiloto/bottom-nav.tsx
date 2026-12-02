"use client"

import { Home, ClipboardList, Wallet, BarChart3, LayoutGrid, Receipt, Gauge, Sparkles, Boxes, BookOpen, Route, CreditCard, Calculator, Users } from "lucide-react"
import { cn } from "@/lib/utils"
import { txApp } from "@/lib/app-lang"

export type Tab =
  | "ENTRY"
  | "REGISTER"
  | "EXPENSES"
  | "DASH"
  | "V1DASH"
  | "FINANCE"
  | "REPORTS"
  | "AI"
  | "DATA"
  | "SOBRES"
  | "TOLLAUDIT"
  | "CREDIT"
  | "HELP"
  | "TAX2026"
  | "CRM"
  | "LIBRO"

const ITEMS: { key: Tab; label: string; icon: typeof Home }[] = [
  { key: "ENTRY", label: "TODAY", icon: Home },
  { key: "REGISTER", label: "EARNINGS", icon: ClipboardList },
  { key: "FINANCE", label: "MONEY", icon: Wallet },
  { key: "CRM", label: "CRM", icon: Users },
  { key: "REPORTS", label: "REPORTS", icon: BarChart3 },
]

// Menú principal de 6 (Miguel, Lista Única sección B, 2026-11-29):
// TODAY · EARNINGS · MONEY · CRM · REPORTS · MORE. El CRM sube de la
// hoja More a la barra. SUMMARY y ENVELOPES quedan guardadas en el
// Cajón (abajo). TAX 2026 volvió a More activo por decisión final
// de Miguel (2026-11-29 20:52 EST, tras el veredicto de diseño de
// Claude): NO va al Cajón. More activo queda con 8 entradas.
// Orden de la hoja More (Miguel, 2026-12-01): arriba va lo que se usa,
// lo importante — LIBRO primero. El resto conserva su orden.
export const TABS_EN_MAS: { key: Tab; label: string; hint: string; icon: typeof Home }[] = [
  { key: "LIBRO", label: "LIBRO", hint: "The book — accounts, journal, reconciliation and statements", icon: BookOpen },
  { key: "EXPENSES", label: "EXPENSES", hint: "Bills, receipts and categories", icon: Receipt },
  { key: "CREDIT", label: "CREDIT", hint: "Cards & builders — due dates, payoff plans, scores", icon: CreditCard },
  { key: "V1DASH", label: "DASHBOARD", hint: "v1-style hourly board", icon: Gauge },
  { key: "AI", label: "COPILOT AI", hint: "Questions, expenses and reconciliation", icon: Sparkles },
  { key: "DATA", label: "DATA & BACKUP", hint: "Backup, sync and reset", icon: Boxes },
  { key: "TOLLAUDIT", label: "TOLL AUDIT", hint: "E-ZPass statement vs GPS log — catch duplicates", icon: Route },
  { key: "HELP", label: "HOW IT WORKS", hint: "Guide, dual register, reconciliation, Bill/Receipt", icon: BookOpen },
  { key: "TAX2026", label: "TAX 2026", hint: "Checklist, 1099s and Schedule C prep for year-end", icon: Calculator },
]

// El Cajón (Miguel, Lista Única sección A2, 2026-11-29): páginas
// guardadas en espera al final de la hoja More, recuperables con un
// toque. NO se borra nada: quemarlas es paso posterior y depende de
// las decisiones D-4 (SUMMARY) y D-5 (ENVELOPES), aún no tomadas.
// TAX 2026 salió del Cajón y volvió a More activo por decisión
// final de Miguel (2026-11-29 20:52 EST, veredicto de Claude); al
// integrarse el Libro pasará de More a Libro → Fiscal.
export const TABS_EN_CAJON: { key: Tab; label: string; hint: string; icon: typeof Home }[] = [
  { key: "DASH", label: "SUMMARY", hint: "Day summary", icon: Gauge },
  { key: "SOBRES", label: "ENVELOPES", hint: "Set aside money per bill before it's due", icon: Wallet },
]

export function BottomNav({
  active,
  onChange,
  onOpenMore,
}: {
  active: Tab
  onChange: (t: Tab) => void
  onOpenMore: () => void
}) {
  const enMas = TABS_EN_MAS.some((item) => item.key === active) || TABS_EN_CAJON.some((item) => item.key === active)

  return (
    <nav className="flex shrink-0 items-stretch gap-1 border-t border-[var(--n1-border)] bg-[var(--s1)] px-1 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
      {ITEMS.map(({ key, label, icon: Icon }) => {
        const isActive = active === key
        return (
          <button
            key={key}
            type="button"
            onClick={() => onChange(key)}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex min-h-[44px] min-w-[44px] flex-1 flex-col items-center justify-center gap-1 rounded-xl py-1 transition-colors",
              isActive ? "text-[var(--cian)]" : "text-[var(--ink)]/40",
            )}
          >
            <Icon className="size-6" strokeWidth={isActive ? 2.5 : 2} />
            <span className="text-[11px] font-semibold tracking-tight">{txApp(label)}</span>
          </button>
        )
      })}

      <button
        type="button"
        onClick={onOpenMore}
        aria-current={enMas ? "page" : undefined}
        aria-label={txApp("MORE") === "MORE" ? "More sections" : "Más secciones"}
        className={cn(
          "flex min-h-[44px] min-w-[44px] flex-1 flex-col items-center justify-center gap-1 rounded-xl py-1 transition-colors",
          enMas ? "text-[var(--cian)]" : "text-[var(--ink)]/40",
        )}
      >
        <LayoutGrid className="size-6" strokeWidth={enMas ? 2.5 : 2} />
        <span className="text-[11px] font-semibold tracking-tight">{txApp("MORE")}</span>
      </button>
    </nav>
  )
}
