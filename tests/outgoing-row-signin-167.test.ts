/** §167 — Miguel, foto Samsung 2026-12-11: fila saliente colapsada
 * (número vertical) + «Sign in on this phone» caía arriba de un
 * Settings largo con el formulario al final. */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

let n = 0
const ok = (cond: boolean, label: string) => { assert.ok(cond, label); n++ }

const css = readFileSync(new URL("../components/copiloto/crm/crm-styles.ts", import.meta.url), "utf8")
const mensajes = readFileSync(new URL("../components/copiloto/crm/mensajes.tsx", import.meta.url), "utf8")
const screen = readFileSync(new URL("../components/copiloto/crm-screen.tsx", import.meta.url), "utf8")
const ajustes = readFileSync(new URL("../components/copiloto/crm/ajustes.tsx", import.meta.url), "utf8")
const ctx = readFileSync(new URL("../components/copiloto/crm/ctx.ts", import.meta.url), "utf8")

// Causa raíz: OPEN ya no hereda width:100%; fila con min-width:0.
ok(css.includes(".crmx .outrow{display:flex;gap:8px"), "outrow flex")
ok(css.includes(".crmx .outrow .row.msgrow{flex:1 1 auto;min-width:0;width:auto}"), "fila saliente ancha")
ok(css.includes(".crmx .outrow .openbtn{flex:0 0 auto;width:auto"), "OPEN ancho propio")

// Nada vertical nunca: break-word, no anywhere, en nombre y texto.
ok(/\.msgrow \.rt b\{[^}]*overflow-wrap:break-word/.test(css), "nombre break-word")
ok(!/\.msgrow \.rt b\{[^}]*overflow-wrap:anywhere/.test(css), "nombre sin anywhere")
ok(!/\.msgrow \.rt small\{[^}]*overflow-wrap:anywhere/.test(css), "texto sin anywhere")

// Fila saliente = mismo patrón que entrante: → nombre, texto,
// hora derecha, estado debajo, chip de entrega en su línea.
ok(mensajes.includes('className="outrow"'), "outrow en mensajes")
ok(mensajes.includes("<b>→ {clientName(m)}</b>"), "nombre horizontal con flecha")
ok(mensajes.includes('className={"stchip st-" + m.status}'), "estado saliente visible")
ok(mensajes.includes('className="btn openbtn"'), "OPEN con clase propia")
ok(!mensajes.includes('style={{ flex: "0 0 auto" }} onClick={() => ctx.openMessage(m.id)}>{tx("OPEN")}'), "OPEN viejo fuera")

// Sign-in abre directo en el formulario CRM CLOUD, visible primero.
ok(ctx.includes("settingsCloud: boolean"), "flag settingsCloud")
ok(screen.includes("patchUi({ settings: true, settingsCloud: true })"), "banner abre en cloud")
ok(ajustes.includes("{ctx.ui.settingsCloud && ("), "panel cloud primero")
ok(ajustes.includes("{!ctx.ui.settingsCloud && ("), "sin duplicado al final")
ok(ajustes.includes("patchUi({ settings: false, settingsCloud: false })"), "cerrar limpia flag")

console.log(`outgoing-row-signin-167: ${n}/${n} OK`)
