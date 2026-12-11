/** §165 — Miguel, 2026-12-11: «que se puedan ver clara, que no
 * sean cuadritos chiquitos». La bandeja MESSAGES en filas grandes:
 * nombre completo, texto 16px en dos líneas, estado legible,
 * banner de sesión §157 grande. Solo tamaños/acomodo. */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

let n = 0
const ok = (cond: boolean, label: string) => { assert.ok(cond, label); n++ }

const css = readFileSync(new URL("../components/copiloto/crm/crm-styles.ts", import.meta.url), "utf8")
const mensajes = readFileSync(new URL("../components/copiloto/crm/mensajes.tsx", import.meta.url), "utf8")
const screen = readFileSync(new URL("../components/copiloto/crm-screen.tsx", import.meta.url), "utf8")

// Fila: rejilla dos columnas, texto ancho, hora+estado a la derecha.
ok(css.includes(".crmx .row.msgrow{display:grid;grid-template-columns:minmax(0,1fr) auto"), "fila en rejilla")
ok(css.includes(".crmx .msgrow .rt{grid-row:1/span 2"), "nombre+texto ocupan el alto")
ok(css.includes(".crmx .msgrow .msgst{grid-column:2"), "estado bajo la hora")

// Nombre grande y COMPLETO (sin puntos suspensivos).
ok(/\.msgrow \.rt b\{font-size:17\.5px[^}]*white-space:normal/.test(css), "nombre 17.5px completo")

// §168 supersede: mensaje COMPLETO 17.5px sin clamp (ya no 2 líneas).
ok(/\.msgbody\{[^}]*-webkit-line-clamp:unset[^}]*font-size:17\.5px/.test(css), "texto completo 17.5px §168")

// Hora y estado legibles manejando.
ok(css.includes(".crmx .msgrow .time{grid-column:2;font-size:15px"), "hora 15px")
ok(css.includes(".crmx .msgrow .stchip{padding:5px 12px;font-size:13px"), "estado 13px")
ok(css.includes(".crmx .msgrow .dlvchip{font-size:13.5px"), "chip de entrega 13.5px")
ok(css.includes(".crmx .msgrow .flagchip{padding:5px 12px;font-size:13px"), "follow-up 13px")

// Carriles (SMS / WhatsApp Business / Impuestos en ⋯) grandes.
ok(css.includes(".crmx .laneseg{flex:1 1 0;padding:15px 4px;font-size:17px"), "carriles 17px §168")
ok(css.includes(".crmx .lanecount{min-width:24px;height:24px;font-size:13px"), "contador 13px")

// Banner de información y banner de sesión §157 legibles.
ok(css.includes(".crmx .infobanner{gap:9px;padding:11px 12px;font-size:14.5px"), "infobanner 14.5px")
ok(css.includes(".crmx .notebox.syncbanner{padding:14px;font-size:15.5px"), "banner sesión 15.5px")
ok(css.includes(".crmx .notebox.syncbanner .btn{padding:14px;font-size:16px"), "botón sign-in 16px")
ok(screen.includes('className="notebox syncbanner"'), "banner §157 lleva la clase")

// Detalle: burbuja y encabezado grandes; adjunto legible.
ok(css.includes(".crmx .am-bub{max-width:88%;padding:12px 14px;font-size:16.5px"), "burbuja 16.5px")
ok(css.includes(".crmx .msgsheet .sheet-h b{font-size:20px}"), "nombre en hoja 20px")
ok(mensajes.includes("fontSize: 14.5 }}>{filename}"), "adjunto 14.5px")

// Nada de lógica tocado: la fila sigue abriendo el mensaje y las
// reglas de envío intactas (nada sale sin Miguel).
ok(mensajes.includes('className="row msgrow" onClick={() => ctx.openMessage(m.id)}'), "fila abre el mensaje igual")
ok(!css.includes("§165") || css.indexOf("§165") > css.indexOf("§158"), "bloque §165 tras §158")

console.log(`messages-inbox-big-165: ${n}/${n} OK`)
