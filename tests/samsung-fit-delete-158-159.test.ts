// §158 calce Samsung + §159 borrar booking Completed (2026-12-11).
import { readFileSync } from "node:fs"
import { mergeCloudList } from "../lib/crm/merge"

let n = 0
const ok = (c: unknown, m: string) => { n++; if (!c) throw new Error(m) }
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8")

// §158: regla de calce solo en pantallas bajas; iPhone 956 no la activa.
const css = read("../app/globals.css")
ok(css.includes("@media (max-height: 850px) and (max-width: 480px)"), "regla pantallas bajas")
ok(css.includes(".today-fit { zoom: 1.03; }"), "§281 TODAY letra un poco más grande")
ok(css.includes(".today-fit { zoom: 0.94; }"), "§281 pantallas bajas 0.94, antes 0.92")
ok(read("../components/copiloto/crm/crm-styles.ts").includes(".crmx .sheet{max-height:100dvh"), "hojas alto completo")
ok(css.includes("text-size-adjust: 100%;"), "sin inflar texto en Samsung")
ok(read("../components/copiloto/entry-screen.tsx").includes("today-fit flex h-full"), "TODAY marcado")

// §159: borrar siempre, tumba siempre, editar paid sigue cerrado.
const screen = read("../components/copiloto/crm-screen.tsx")
ok(!screen.includes("a paid trip can't be deleted"), "ya no bloquea el borrado")
ok(screen.includes("pendingDeletes.current.reservations.add(id); persistPendingDeletes(\"reservations\")"), "tumba siempre")
const detail = read("../components/copiloto/crm/trip-detail.tsx")
ok(detail.includes("Marked paid / in the books — editing stays locked, but you can still delete"), "aviso claro")
ok(detail.includes("Deleting removes the record from this phone and the cloud"), "confirmación avisa")
ok(!detail.includes("the original entry stays. Corrections are made with a compensating entry."), "sin callejón sin salida")

// La tumba gana sobre la copia de la nube: no resucita al sincronizar.
const merged = mergeCloudList({
  cloud: [{ id: "r-test", body: "Margaret", updatedAt: "2026-12-06T12:00:00Z" }],
  local: [],
  syncedBefore: new Set(["r-test"]),
  hydrated: true,
  pullOk: true,
  tombstoneIds: new Set(["r-test"]),
})
ok(merged.merged.length === 0, "borrado no resucita")

console.log(`samsung-fit-delete-158-159: ${n}/${n}`)
