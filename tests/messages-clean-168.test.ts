/** §168 — Miguel aprobó el previo («Sígalo así», 2026-12-11):
 * MESSAGES limpio y ancho. Arriba solo SMS · WhatsApp · Taxes · ⋯;
 * todo lo demás en ⋯ con nombre claro; tarjeta a todo ancho sin
 * OPEN duplicado y mensaje largo COMPLETO legible. */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

let n = 0
const ok = (cond: boolean, label: string) => { assert.ok(cond, label); n++ }

const css = readFileSync(new URL("../components/copiloto/crm/crm-styles.ts", import.meta.url), "utf8")
const msg = readFileSync(new URL("../components/copiloto/crm/mensajes.tsx", import.meta.url), "utf8")
const ctx = readFileSync(new URL("../components/copiloto/crm/ctx.ts", import.meta.url), "utf8")
const app = readFileSync(new URL("../components/copiloto/copiloto-app.tsx", import.meta.url), "utf8")
const manual = readFileSync(new URL("../components/copiloto/how-it-works-screen.tsx", import.meta.url), "utf8")

// Arriba SOLO esas 4 cosas, en ese orden, una fila.
const top = msg.slice(msg.indexOf('className="lanepills"'), msg.indexOf('className="lanelabel"'))
ok(top.includes('laneBtn("sms", "SMS")'), "arriba SMS")
ok(top.includes('laneBtn("wab", "WhatsApp")'), "arriba WhatsApp (no WhatsApp Business)")
ok(top.includes('laneBtn("taxes", "Taxes")'), "arriba Taxes")
ok(top.includes("⋯"), "arriba tres puntitos")
ok(top.indexOf('"sms"') < top.indexOf('"wab"') && top.indexOf('"wab"') < top.indexOf('"taxes"'), "orden SMS WhatsApp Taxes")
ok(!top.includes("AI Scanner"), "sin AI Scanner arriba")
ok(!top.includes("laneBtn(\"scanner\""), "sin carril scanner arriba")
ok(css.includes(".crmx .lanepills{flex-wrap:nowrap"), "una sola fila, no envuelve")
ok(css.includes(".crmx .laneseg{flex:1 1 0;padding:15px 4px;font-size:17px"), "pestañas grandes 17px")
ok(css.includes(".crmx .lanemore{flex:0 0 56px"), "⋯ de 56px como el previo")

// Línea clara bajo pestañas por carril (los tres + escondidos).
for (const label of ["TEXT MESSAGES · TRANSPORT (1400)", "WHATSAPP · TRANSPORT (1400)", "WHATSAPP · TAXES (8109)", "SCANNED RESERVATIONS", "WORK GROUPS", "UNLABELED GROUPS"])
  ok(msg.includes(label), "etiqueta " + label)

// ⋯ More: todo lo demás con nombre claro, sin duplicar Taxes.
const sheet = msg.slice(msg.indexOf("Hoja ⋯ «More»"), msg.indexOf("/** Detalle de mensaje"))
for (const label of ["Scanned reservations", "Bookings read from screenshots (AI Scanner)", "Work groups", "WhatsApp job-offer groups", "Unlabeled groups", "Groups not sorted yet — label each once", "Log a message by hand", "Write in a call or message yourself", "Message all tax clients", "One message, queued for your approval", "WhatsApp delivery check", "Technical check — only if messages stop"])
  ok(sheet.includes(label), "More: " + label)
ok(!sheet.includes('item("taxes"'), "Taxes no se duplica en More")
ok(sheet.includes("intake: true"), "Log a message abre intake real")
ok(sheet.includes("broadcast: true"), "Message all tax clients abre broadcast real")
ok(sheet.includes("zapCheck: true"), "delivery check abre el panel técnico")
ok(ctx.includes("zapCheck: boolean"), "zapCheck en UiState")
ok(msg.includes('view === "wab" && ctx.ui.zapCheck'), "panel ZapClaw solo desde ⋯, nunca encima solo")

// Sin duplicados arriba ni caja de enviados aparte.
ok(!msg.includes("OUTGOING MESSAGES"), "sin caja OUTGOING duplicada")
ok(!msg.includes('tx("OPEN")'), "sin botón OPEN duplicado")
ok(!msg.includes("openbtn"), "sin openbtn")
ok(!msg.includes('tx("LOG MESSAGE")'), "sin LOG MESSAGE arriba")
ok(!msg.includes('tx("BROADCAST")'), "sin BROADCAST arriba")

// Tarjeta todo ancho, entera tocable, mensaje largo completo.
ok(msg.includes('className="row msgrow" onClick={() => ctx.openMessage(m.id)}'), "tarjeta entera abre el mensaje")
ok(css.includes(".crmx .row.msgrow{width:100%;padding:15px 16px;margin-bottom:10px;border-radius:16px}"), "tarjeta a todo ancho")
ok(msg.includes('<small className="msgbody">{m.body || m.approvedReply || "—"}</small>'), "cuerpo completo sin slice")
ok(!msg.includes(".slice(0, 90)"), "sin corte de 90 caracteres")
ok(/\.msgbody\{[^}]*-webkit-line-clamp:unset[^}]*overflow:visible[^}]*font-size:17\.5px[^}]*line-height:1\.5/.test(css), "sin clamp, 17.5px/1.5 legible")
ok(!/\.msgbody\{[^}]*overflow-wrap:anywhere/.test(css), "nada vertical dígito por dígito en el cuerpo")
ok(css.includes(".crmx .msgrow .rt b{font-size:19px;overflow-wrap:anywhere}"), "nombre·número 19px horizontal")
ok(msg.includes('" · " + ph'), "nombre · número como el previo")
ok(msg.includes('tx("Tap to open")'), "Tap to open a la derecha")
ok(css.includes(".crmx .msgrow .chipsrow{grid-column:1/-1"), "chips abajo a todo ancho")
ok(css.includes(".crmx .msgrow .tapopen{margin-left:auto"), "tapopen a la derecha")

// Lo ya arreglado no regresa (§§156-167).
ok(msg.includes("infoBanner(m, ctx.clients)"), "§156 banner sigue")
ok(msg.includes("<AddToCalendar ctx={ctx} m={m} />"), "§141 Add to calendar sigue")
ok(manual.includes("§168 MESSAGES CLEAN AND WIDE"), "manual §168 en el mismo commit")
ok(manual.indexOf("§168") < manual.indexOf("§167 OUTGOING"), "§168 antes que §167 en el índice")

// Ampliación: los dos teléfonos convergen solos a la misma versión.
ok(app.includes("claris_app_reloaded_for_"), "auto-recarga una vez por sha")
ok(app.includes("window.setInterval(() => void revisar(), 60000)"), "rechequeo cada 60s")
ok(app.includes('window.addEventListener("pageshow", onShow)'), "rechequeo al restaurar")
ok(app.includes('document.addEventListener("visibilitychange", onVis)'), "rechequeo al volver al frente")
ok(app.includes("window.location.reload()"), "recarga automática, no banner eterno")

console.log(`messages-clean-168: ${n}/${n} OK`)
