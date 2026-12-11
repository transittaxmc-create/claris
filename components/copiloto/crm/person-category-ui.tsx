"use client"

/** §191: selector de categoría de UN toque (Miguel 2026-12-11):
 *  CLIENT · FAMILY · FRIENDS · SIBLINGS · BUSINESS · TO CLASSIFY.
 *  Mismo selector en la ficha y en el hilo del mensaje, para que
 *  clasificar sea siempre el mismo gesto simple. */
import {
  PERSON_CATEGORIES,
  PERSON_CATEGORY_LABEL,
  type PersonCategory,
} from "@/lib/crm/person-category"
import { tx } from "./i18n"

export function CategoryChip({ category }: { category: PersonCategory }) {
  return (
    <span
      className="chip"
      style={
        category === "client"
          ? { fontWeight: 800 }
          : category === "unclassified"
            ? { fontWeight: 800, borderStyle: "dashed" }
            : { fontWeight: 700 }
      }
    >
      {tx(PERSON_CATEGORY_LABEL[category])}
    </span>
  )
}

export function CategorySelector({
  value,
  onPick,
}: {
  value: PersonCategory
  onPick: (c: PersonCategory) => void
}) {
  return (
    <div>
      <div className="lab" style={{ margin: "10px 0 6px" }}>
        {tx("WHO IS THIS PERSON? — tap to classify")}
      </div>
      <div className="fchips" style={{ margin: 0 }}>
        {PERSON_CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            className={value === c ? "on" : ""}
            aria-pressed={value === c}
            onClick={() => onPick(c)}
          >
            {tx(PERSON_CATEGORY_LABEL[c])}
          </button>
        ))}
      </div>
      <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
        {value === "client"
          ? tx("Shows in your CLIENTS list and counts as a client.")
          : tx("Not a client: stays out of your CLIENTS list. Messages and history stay saved here in Copiloto.")}
      </div>
    </div>
  )
}
