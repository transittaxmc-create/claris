/**
 * Diseño del CRM nuevo — CSS del prototipo aprobado de Claude
 * (copiloto-crm-v7-completo.html) con alcance bajo la clase raíz .crmx:
 * ningún selector toca el resto de Copiloto (shell oscuro) y el shell
 * no hereda nada de aquí. Tema claro decidido: var(--n1-ink-4), tarjetas
 * blancas, navy var(--n1-navy-4), señal var(--yellow), Barlow / Barlow Condensed. Los
 * bloques de tema oscuro del prototipo NO se incluyen: el diseño
 * verificado y aprobado por Miguel en su teléfono es el claro.
 * CORRECCIÓN DE MIGUEL (2026-11-28 ~16:13 EST, desde su teléfono): el
 * tema claro NO es el diseño — "Es blanco. Y yo no lo quiero así." El
 * diseño que manda es el AZUL OSCURO del prototipo de Claude (el que su
 * teléfono mostraba en dark mode): fondo var(--n1-v-08111f), tarjetas var(--n1-card-old),
 * texto var(--ink), señal var(--yellow), misma tipografía Barlow. Las variables
 * de abajo son EXACTAMENTE las del bloque dark del prototipo.
 * body.car del prototipo no aplica: en React el modo CURRENT TRIP
 * simplemente no pinta el encabezado ni la barra inferior.
 */
export const CRM_CSS = `
.crmx{
  --bg:var(--bg-app); --surface:var(--s1); --surface-2:var(--s2); --ink:#F1F5FB; --muted:var(--n1-muted-2); --line:var(--n1-border);
  --bg-app:#0F1E36; --s0:#0B172B; --s1:#172A47; --s2:#1E3558; --n1-border:#2D4A75; --cian:#3DDCF2; --cobalto:#4C8DFF; --yellow:#FFC11A; --s-neutral:#262633;
  --signal:var(--yellow); --on-signal:var(--n1-navy-4);
  --go:var(--n1-pos-4); --go-bg:var(--n1-pos-bg); --ok-solid:var(--n1-pos-5); --on-ok:var(--n1-pos-ink);
  --due:var(--n1-neg-soft); --due-bg:var(--n1-neg-bg);
  --note-bg:var(--n1-note-bg); --bar:var(--n1-bar-blue); --focus:var(--n1-focus);
  --meter-bg:var(--n1-bg-deep); --meter-lab:var(--n1-muted-3);
  color-scheme:dark;
  --display:'Barlow Condensed','Arial Narrow',system-ui,sans-serif;
  --body:'Barlow',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;
}.crmx *{box-sizing:border-box}.crmx{background:var(--bg);color:var(--ink);font:15px/1.35 var(--body);-webkit-tap-highlight-color:transparent;min-height:100%}.crmx button, .crmx input, .crmx select, .crmx textarea{font:inherit;color:inherit}.crmx a{color:inherit;text-decoration:none}.crmx .crmx-app{max-width:480px;margin:0 auto;min-height:100%;display:flex;flex-direction:column;background:var(--bg)}/* Safe-area superior (Puntos 3+34, Miguel 2026-11-28): este header NO suma env(safe-area-inset-top) a su padding — el CRM se monta DENTRO de la raíz de copiloto-app.tsx, que es la ÚNICA dueña del margen superior (env(safe-area-inset-top) + 10px de respiro). Sumarlo aquí lo contaría dos veces y abriría una banda excesiva. Los 14px de arriba son solo relleno de diseño, los mismos que conserva el header de TODAY en finanzas: total arriba = inset + 10 + 14, encabezado completo bajo la isla. */.crmx header.top{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 16px 10px;background:var(--surface);border-bottom:1px solid var(--line)}.crmx .brand{display:flex;align-items:center;gap:12px;min-width:0}.crmx .logo{height:58px;border:none;cursor:pointer;background:none;padding:0;display:flex;align-items:center}.crmx .logo img{height:54px;width:auto;display:block;mix-blend-mode:screen}.crmx .brand b{display:block;font:700 18px/1 var(--display);letter-spacing:.5px}.crmx .brand small{display:block;color:var(--muted);font-size:12.5px;margin-top:2px;white-space:nowrap}.crmx .recind{display:flex;align-items:center;gap:5px;margin-top:3px;color:var(--muted);font:700 9.5px var(--body);letter-spacing:1.6px;cursor:pointer}.crmx .recind svg{width:13px;height:13px;flex:none}.crmx .recind .recdot{width:7px;height:7px;border-radius:50%;background:var(--n1-pos-7);flex:none;animation:dotpulse 1.6s ease-in-out infinite}.crmx .top-actions{display:flex;gap:8px;align-items:center;flex:none}.crmx .carbtn{display:flex;align-items:center;gap:6px;border:1px solid var(--line);background:var(--surface-2);border-radius:999px;padding:6px 12px;font-weight:600;font-size:13px}.crmx .carbtn[aria-pressed="true"]{background:var(--signal);color:var(--on-signal);border-color:transparent}.crmx main{flex:1;padding:12px 8px 88px;overflow:auto}.crmx .hero{background:var(--surface);border-radius:18px;padding:16px;margin-bottom:12px;box-shadow:0 1px 2px color-mix(in srgb, var(--n1-navy-4) 4%, transparent)}.crmx .state{margin:0 0 6px;font-size:13px;color:var(--muted);font-weight:600}.crmx .who{margin:0 0 10px;font:700 28px/1 var(--display);display:flex;align-items:center;gap:8px}.crmx .route{list-style:none;margin:0 0 12px;padding:0}.crmx .route li{display:flex;align-items:center;gap:10px;margin-bottom:6px;font-size:15px}.crmx .route i{width:22px;height:22px;border-radius:50%;background:var(--surface-2);display:grid;place-items:center;font-size:12px;font-weight:700;flex-shrink:0}.crmx .chips{display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap}.crmx .chip{background:var(--surface-2);border-radius:999px;padding:4px 10px;font-size:13px;font-weight:600}.crmx .heads{display:flex;align-items:center;gap:6px;margin:0 0 12px;color:var(--muted);font-size:14px}.crmx .go{width:100%;background:var(--signal);color:var(--on-signal);border:none;border-radius:14px;padding:14px;font:700 16px var(--display);letter-spacing:.5px;margin-bottom:10px}.crmx .pair{display:grid;grid-template-columns:1fr 1fr;gap:8px}.crmx .sec{display:flex;align-items:center;justify-content:center;gap:6px;background:var(--surface-2);border-radius:12px;padding:12px;font-weight:600;font-size:14px;border:none;cursor:pointer}.crmx .meter{background:var(--surface);border:1px solid var(--line);color:var(--ink);border-radius:16px;padding:14px 16px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center}.crmx .lab{margin:0;font-size:12px;color:var(--meter-lab);font-weight:600;letter-spacing:.5px}.crmx .digits{margin:2px 0 0;font:700 32px/1 var(--display)}.crmx .meter dl{display:flex;gap:16px;margin:0}.crmx .meter dt{font-size:11px;color:var(--meter-lab)}.crmx .meter dd{margin:0;font:700 18px/1 var(--display)}.crmx .queue .sh{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}.crmx .queue h2{margin:0;font:700 18px var(--display)}.crmx .mini{display:inline-flex;align-items:center;gap:4px;border:none;background:var(--signal);color:var(--on-signal);border-radius:10px;padding:8px 12px;font-weight:700;font-size:13px;cursor:pointer}.crmx .list{display:flex;flex-direction:column;gap:6px}.crmx .row{display:flex;align-items:center;gap:10px;width:100%;background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:10px 12px;text-align:left;cursor:pointer}.crmx .time{font:700 16px/1 var(--display);min-width:52px}.crmx .time small{display:block;font-size:11px;font-weight:600;color:var(--muted)}.crmx .rt{flex:1;min-width:0}.crmx .rt b{display:block;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.crmx .rt small{display:block;color:var(--muted);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.crmx .fare{font:700 15px var(--display)}.crmx .foot{text-align:center;color:var(--muted);font-size:12px;margin-top:16px}.crmx .link{background:none;border:none;color:var(--focus);font-weight:600;text-decoration:underline;cursor:pointer}.crmx nav.bottom{position:fixed;bottom:0;left:0;right:0;max-width:480px;margin:0 auto;background:var(--surface);border-top:1px solid var(--line);display:flex;padding:6px 8px calc(6px + env(safe-area-inset-bottom))}/* Punto 33 (2026-11-28): icono sobre la etiqueta (columna) + min-width:0 + sin padding lateral — en fila el contenido mínimo medía 455.6px y CHARGES quedaba fuera; en columna las 6 etiquetas caben completas a 360px (Barlow Bold 11px: la más ancha, MESSAGES/MENSAJES ≈ 55px ≤ 57.3px por botón). */.crmx nav.bottom button{flex:1;min-width:0;background:none;border:none;padding:8px 0;min-height:44px;font-size:11px;font-weight:700;color:var(--muted);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;position:relative;cursor:pointer;white-space:nowrap}.crmx nav.bottom button[aria-current="true"]{color:var(--yellow);box-shadow:inset 0 -3px 0 var(--yellow)}.crmx .badge{position:static;flex:none;background:var(--due);color:var(--bg);border-radius:999px;min-width:18px;height:18px;font-size:10px;font-weight:700;display:grid;place-items:center;padding:0 4px}.crmx .hero, .crmx .row, .crmx .meter{transition:transform .15s ease}.crmx .row:active{transform:scale(.98)}.crmx .go:active{transform:scale(.99)}.crmx .card{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:14px;margin-bottom:12px}.crmx .card h3{margin:0 0 8px;font:700 18px var(--display)}.crmx .fld{margin-bottom:10px}.crmx .fld label{display:block;font-size:12px;font-weight:600;color:var(--muted);margin-bottom:4px}.crmx .fld input, .crmx .fld select, .crmx .fld textarea{width:100%;border:1.5px solid var(--line);border-radius:12px;padding:13px 12px;background:var(--surface);font-size:16px}.crmx .fld select{padding-right:34px}.crmx input, .crmx select, .crmx textarea{font-size:16px}.crmx .fld input[inputmode="numeric"], .crmx .fld input[inputmode="decimal"]{font-size:18px;font-weight:600}.crmx .fld input, .crmx .fld select{min-height:50px}.crmx .fld input:not([type="checkbox"]):not([type="radio"]):not([type="file"]), .crmx .fld select{height:52px}.crmx .fld input[type="date"], .crmx .fld input[type="time"]{-webkit-appearance:none;appearance:none;width:100%;min-width:0;text-align:left}.crmx .fld input[type="date"]::-webkit-date-and-time-value, .crmx .fld input[type="time"]::-webkit-date-and-time-value{text-align:left;margin:0}.crmx .grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;align-items:end}.crmx .grid3>.fld{min-width:0}.crmx .setsec{font:700 15px var(--display);color:var(--ink);margin:18px 0 6px}.crmx .fld textarea{resize:vertical}.crmx .fld input.req-empty{border-color:var(--signal)}.crmx .fld input.req-filled, .crmx .fld select.req-filled, .crmx .fld textarea.req-filled{border-color:var(--go)}.crmx .fld input.addr-warn{border-color:var(--due)}.crmx .fld input.addr-ok{border-color:var(--go)}.crmx .addr-msg{font-size:12px;margin-top:4px;font-weight:600}.crmx .addr-msg.ok{color:var(--go)}.crmx .addr-msg.warn{color:var(--due)}.crmx .addr-msg.checking{color:var(--muted)}.crmx .grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:end}.crmx .grid2>.fld{min-width:0}.crmx .fld input, .crmx .fld select, .crmx .fld textarea{min-width:0;max-width:100%}.crmx .fld label{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.crmx .btn{display:flex;align-items:center;justify-content:center;gap:6px;border-radius:12px;padding:12px;font-weight:700;font-size:14px;border:1px solid var(--line);background:var(--surface-2);cursor:pointer;width:100%}.crmx .btn.primary{background:var(--signal);color:var(--on-signal);border-color:transparent}.crmx .btn.green{background:var(--ok-solid);color:var(--on-ok);border-color:transparent}.crmx .btn.danger{background:none;color:var(--due);border-color:var(--due)}.crmx .btn[disabled]{background:var(--surface-2);color:var(--muted);border-color:var(--line);opacity:.75;cursor:not-allowed}.crmx .btnrow{display:flex;gap:8px;margin-top:10px}.crmx .btnrow .btn{flex:1}.crmx .btn.nowrap{white-space:nowrap;flex:none}.crmx .msg-actions{position:sticky;bottom:0;background:var(--surface);padding-top:8px;padding-bottom:2px;z-index:3}.crmx .stchip{display:inline-block;border-radius:999px;padding:2px 9px;font-size:11px;font-weight:700;border:1px solid var(--line)}.crmx .row.msgrow{flex-wrap:wrap}.crmx .msgrow .msgst{margin-left:auto;text-align:right;flex-shrink:0}.crmx .msgrow .dlvrow{flex:0 0 100%;margin-top:6px}.crmx .msgrow .flagrow{flex:0 0 100%;margin-top:6px}.crmx .msgrow .msgmeta{white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere}.crmx .msgrow .dlvchip{display:block;text-align:center;white-space:normal;overflow-wrap:anywhere}.crmx .st-Active{background:var(--go-bg);color:var(--go);border-color:transparent}.crmx .st-Follow-up{background:var(--note-bg);color:var(--ink);border-color:transparent}.crmx .st-Lead{background:var(--surface-2);color:var(--focus);border-color:transparent}.crmx .st-Inactive{background:var(--surface-2);color:var(--muted);border-color:transparent}.crmx .st-pending{background:var(--due-bg);color:var(--due);border-color:transparent}.crmx .st-approved{background:var(--note-bg);color:var(--ink);border-color:transparent}.crmx .st-sent{background:var(--go-bg);color:var(--go);border-color:transparent}.crmx .st-discarded{background:var(--surface-2);color:var(--muted);border-color:transparent}.crmx .flagchip{display:inline-block;border-radius:999px;padding:2px 9px;font-size:11px;font-weight:700;background:var(--note-bg);color:var(--ink)}.crmx .missing{font-size:12px;color:var(--due);font-weight:600;margin:8px 0}.crmx .pricepanel{background:var(--meter-bg);color:var(--n1-white);border-radius:16px;padding:14px 16px;margin:2px 0 12px}.crmx .pricepanel .pp-head{display:flex;justify-content:space-between;align-items:center;gap:8px}.crmx .pricepanel .pp-lab{font-size:12px;color:var(--meter-lab);font-weight:600;letter-spacing:.5px}.crmx .pricepanel .pp-price{font:700 34px/1 var(--display)}.crmx .pricepanel .pp-row{display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:2px 0;color:var(--meter-lab)}.crmx .pricepanel .pp-row b{color:var(--n1-white);font-weight:600;text-align:right}.crmx .pricepanel .pp-note{font-size:11px;color:var(--meter-lab);margin-top:8px}.crmx .pricepanel .pp-warn{font-size:12px;color:var(--signal);font-weight:600;margin-top:6px}.crmx .pricepanel .pp-use{margin-top:10px;width:100%;background:var(--signal);color:var(--on-signal);border:none;border-radius:10px;padding:10px;font-weight:700;font-size:13px;cursor:pointer}.crmx .pricepanel .pp-use2{margin-top:6px;width:100%;background:transparent;color:var(--signal);border:1px solid var(--signal);border-radius:10px;padding:9px;font-weight:700;font-size:13px;cursor:pointer}.crmx .dealbanner{background:var(--signal);color:var(--on-signal);font-weight:700;font-size:12px;letter-spacing:.4px;text-align:center;border-radius:10px;padding:8px 10px;margin:0 0 10px}.crmx .addrwrap{position:relative}.crmx .addrwrap.hasgps input{padding-right:72px}.crmx .gpsbtn{position:absolute;top:8px;right:6px;display:inline-flex;align-items:center;gap:5px;border:1px solid var(--signal);background:var(--signal);color:var(--on-signal);border-radius:8px;padding:7px 11px;font:500 14px var(--body);cursor:pointer;min-height:34px}.crmx .gpsbtn .gpsdot{margin-right:0}.crmx .gpsbtn.on{color:var(--on-signal);border-color:var(--go)}.crmx .gpsbtn.on .gpsdot{background:var(--go)}.crmx .calnav{display:flex;align-items:center;gap:8px;margin-bottom:10px}.crmx .caltitle{flex:1;text-align:center;font:700 17px var(--display)}.crmx .calgrid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}.crmx .caldow{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-bottom:6px}.crmx .caldow span{text-align:center;font-size:11px;font-weight:700;color:var(--muted)}.crmx .cal-day{position:relative;background:var(--surface);border:1.5px solid var(--line);border-radius:12px;min-height:52px;padding:5px 4px;cursor:pointer;color:var(--ink);display:flex;flex-direction:column;align-items:flex-start;gap:3px;font-size:16px;overflow:hidden}.crmx .cal-day.out{opacity:.38}.crmx .cal-day.today{border-color:var(--signal)}.crmx .cal-day.sel{background:var(--signal);color:var(--on-signal);border-color:transparent}.crmx .cal-num{font:700 14px var(--display)}.crmx .cal-marks{display:flex;align-items:center;gap:3px;flex-wrap:wrap}.crmx .cal-dot{width:8px;height:8px;border-radius:50%;background:var(--signal);border:1px solid var(--ink);display:inline-block}.crmx .cal-bar{display:block;text-align:center;max-width:100%;background:var(--ink);color:var(--bg);border-radius:6px;padding:2px 6px;font:700 11px/1.3 var(--body);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.crmx .cal-day .cal-bar{font-size:10px;padding:1px 4px}.crmx .cal-day.sel .cal-bar{background:var(--on-signal);color:var(--ink)}.crmx .cal-legend{font-size:12px;color:var(--muted);display:flex;align-items:center;gap:6px;margin:8px 0 12px}.crmx .cal-weekrow{display:flex;gap:10px;width:100%;background:var(--surface);border:1.5px solid var(--line);border-radius:14px;padding:10px 12px;margin-bottom:8px;text-align:left;cursor:pointer;color:var(--ink);align-items:flex-start;font-size:16px}.crmx .cal-weekrow.sel{border-color:var(--ink)}.crmx .cal-weekrow.today{border-color:var(--signal)}.crmx .cal-wd{min-width:64px}.crmx .cal-wd b{display:block;font:700 15px var(--display)}.crmx .cal-wd small{color:var(--muted);font-size:11px}.crmx .cal-witems{flex:1;display:flex;flex-direction:column;gap:4px}.crmx .cal-blockchip{background:var(--ink);color:var(--bg);border-radius:8px;padding:3px 8px;font-size:12px;font-weight:600}.crmx .cal-reschip{background:var(--note-bg);color:var(--ink);border-radius:8px;padding:3px 8px;font-size:12px;font-weight:600}.crmx .cal-free{color:var(--muted);font-size:12px}.crmx .cal-blockrow{display:flex;justify-content:space-between;align-items:center;gap:8px;background:var(--surface-2);border-radius:12px;padding:10px 12px;margin-bottom:8px}.crmx .cal-resrow{display:flex;align-items:center;gap:10px;border:1px solid var(--line);border-radius:14px;padding:10px 12px;margin-bottom:4px;background:var(--surface)}.crmx .cal-resmain{flex:1;display:flex;gap:10px;align-items:center;background:none;border:none;text-align:left;cursor:pointer;color:inherit;padding:0;font-size:16px}.crmx .cal-rem{font-size:12px;color:var(--muted);margin:0 0 10px 4px}.crmx .err{font-size:12px;color:var(--due);font-weight:700;margin:6px 0}.crmx .notebox{background:var(--note-bg);border-radius:12px;padding:10px 12px;font-size:13px;margin:10px 0}.crmx .kv{font-size:14px;margin:4px 0;color:var(--ink);display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}.crmx .kv span{color:var(--muted);font-weight:600;flex:none}.crmx .kv b{overflow-wrap:anywhere;font:700 15px var(--display)}.crmx .searchbar{width:100%;border:1.5px solid var(--line);border-radius:12px;padding:11px 12px;background:var(--surface);font-size:16px;margin-bottom:10px}.crmx .fchips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}.crmx .fchips button{border:1px solid var(--line);background:var(--surface);border-radius:999px;padding:6px 12px;font-weight:700;font-size:12px;cursor:pointer}.crmx .fchips button.on{background:var(--signal);color:var(--on-signal);border-color:transparent}.crmx .stats{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:12px}.crmx .stat{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:10px;text-align:center}.crmx .stat b{display:block;font:700 22px var(--display)}.crmx .stat small{color:var(--muted);font-weight:600;font-size:11px}.crmx .avatar{width:42px;height:42px;border-radius:50%;background:var(--ink);color:var(--bg);display:grid;place-items:center;font-weight:700;flex-shrink:0}.crmx .airportbox{border:1px solid var(--line);background:var(--surface-2);border-radius:14px;padding:12px;margin-bottom:10px}.crmx .sheetwrap{position:fixed;inset:0;z-index:60;background:color-mix(in srgb, var(--n1-navy-4) 45%, transparent);display:flex;align-items:flex-end;justify-content:center}.crmx .sheet{background:var(--bg);width:100%;max-width:480px;max-height:92vh;max-height:92dvh;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;border-radius:22px 22px 0 0;padding:10px 12px calc(16px + env(safe-area-inset-bottom));animation:sheetup .22s ease}.crmx .sheet::before{content:'';display:block;width:44px;height:5px;border-radius:99px;background:var(--bar);margin:2px auto 8px}
@keyframes sheetup{from{transform:translateY(24px);opacity:.6}to{transform:none;opacity:1}}
@keyframes softblink{0%,100%{opacity:1}50%{opacity:.3}}
@keyframes dotpulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.66)}}

@keyframes dotblink{0%,54%{opacity:1}55%,100%{opacity:0}}
@keyframes dothalo{0%{box-shadow:0 0 0 0 rgba(132,224,0,.55)}100%{box-shadow:0 0 0 8px rgba(132,224,0,0)}}
@keyframes dothalored{0%{box-shadow:0 0 0 0 color-mix(in srgb, var(--n1-v-b92626) 50%, transparent)}100%{box-shadow:0 0 0 8px color-mix(in srgb, var(--n1-v-b92626) 0%, transparent)}}.crmx .zpop{position:fixed;inset:0;background:color-mix(in srgb, var(--n1-navy-4) 45%, transparent);display:grid;place-items:center;z-index:80;padding:18px}.crmx .zpop .zcard{background:var(--surface);border-radius:18px;padding:22px;width:100%;max-width:340px;text-align:center;box-shadow:0 18px 50px color-mix(in srgb, var(--n1-navy-4) 35%, transparent)}.crmx .zpop .zbig{font:700 23px var(--body);color:var(--ink);word-break:break-all;margin:10px 0 4px}.crmx .msgbtn{display:flex;align-items:center;gap:5px;border:1px solid var(--line);background:var(--surface-2);border-radius:999px;padding:4px 12px;min-height:40px;font:700 11px var(--body);letter-spacing:.4px;color:var(--ink);cursor:pointer}.crmx .msgbtn .blinkdot{width:10px;height:10px;border-radius:50%;flex:none}.crmx .msgbtn .blinkdot.st-ok{background:var(--go);animation:none;box-shadow:none}.crmx .msgbtn .blinkdot.st-pend{background:var(--go);animation:dotblink 1.1s linear infinite,dothalo 1.1s ease-out infinite}.crmx .msgbtn .blinkdot.st-late{background:var(--due);animation:dotblink .8s linear infinite,dothalored .8s ease-out infinite}.crmx .msgbtn .blinkdot.still{animation:none;opacity:1;box-shadow:none}.crmx .msgbtn .mb-count{background:var(--signal);color:var(--on-signal);border-radius:999px;min-width:18px;height:18px;display:grid;place-items:center;padding:0 5px;font-size:11px;font-weight:800}.crmx .dotsbtn{width:56px;height:44px;flex:none;border:1px solid var(--line);background:var(--surface-2);border-radius:999px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;font:700 9.5px var(--body);letter-spacing:.8px;text-transform:uppercase;color:var(--muted);cursor:pointer;padding:0}.crmx .dotsbtn svg{width:17px;height:17px;flex:none}.crmx .vphoto{margin:2px 0 10px}.crmx .vphoto img{width:100%;height:150px;object-fit:cover;border-radius:12px;border:1px solid var(--line);display:block;background:var(--surface-2)}.crmx .vphoto .vnote{font-size:11.5px;color:var(--muted);font-weight:600;margin-top:4px}.crmx .locline{font-size:12.5px;color:var(--muted);margin-top:6px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.crmx .carview .locline{color:var(--n1-v-c9d4e4);font-size:15px;margin-top:2px}.crmx .gpsdot.bad{background:var(--due)}.crmx .gpslive{font-size:12px;font-weight:600;color:var(--ink)}.crmx .gpslive small{color:var(--muted);font-weight:600}.crmx .cal-blockrow.nodisp{background:var(--surface-2);border:1.5px dashed var(--line)}.crmx .cal-blockchip.nodisp{background:var(--surface-2);color:var(--muted);border:1px dashed var(--line)}.crmx .cal-bar.nodisp{background:var(--bar)}.crmx .blinkdot{width:14px;height:14px;border-radius:50%;background:var(--on-signal);flex:none;animation:dotpulse 1.6s ease-in-out infinite}.crmx .blinkdot.still{animation:none;opacity:.5}.crmx .gpsdot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--go);margin-right:5px;vertical-align:1px}.crmx .gpsdot.off{background:var(--bar)}.crmx .lanepills{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}.crmx .lanebar{display:flex;gap:8px;margin-bottom:10px;background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:6px}.crmx .laneseg{flex:4;min-width:0;display:flex;align-items:center;justify-content:center;gap:8px;background:var(--surface-2);color:var(--ink);border:none;border-radius:10px;padding:10px 6px;font-weight:700;font-size:14px;cursor:pointer}.crmx .laneseg.on{background:var(--signal);color:var(--on-signal)}.crmx .lanecount{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;border-radius:999px;background:var(--ink);color:var(--bg);font-weight:700;font-size:12px;padding:0 6px}.crmx .laneseg.on .lanecount{background:var(--on-signal);color:var(--signal)}.crmx .lanecount.new{background:var(--yellow);color:var(--n1-navy-4)}.crmx .lanemore{flex:2;min-width:0;position:relative;background:var(--surface-2);color:var(--ink);border:none;border-radius:10px;font-size:20px;font-weight:700;cursor:pointer;padding:10px 6px}.crmx .lanemore.on{background:var(--signal);color:var(--on-signal)}.crmx .lanedot{position:absolute;top:6px;right:6px;width:8px;height:8px;border-radius:50%;background:var(--yellow)}.crmx .sheet .card{box-shadow:0 1px 2px color-mix(in srgb, var(--n1-navy-4) 5%, transparent)}.crmx .sheet.pay{background:var(--meter-bg);color:var(--n1-white)}.crmx .prog{display:flex;gap:4px;margin:4px 0 6px}.crmx .prog i{flex:1;height:6px;border-radius:99px;background:var(--surface-2)}.crmx .prog i.done{background:var(--ok-solid)}.crmx .prog i.now{background:var(--signal)}.crmx .proglabels{display:flex;gap:4px;margin:0 0 12px}.crmx .proglabels small{flex:1;text-align:center;font-size:9.5px;font-weight:700;color:var(--muted);letter-spacing:.2px;line-height:1.15}.crmx .proglabels small.done{color:var(--go)}.crmx .proglabels small.now{color:var(--ink)}.crmx .seg{display:flex;background:var(--surface-2);border-radius:12px;padding:4px;gap:4px}.crmx .seg.wrap{flex-wrap:wrap}.crmx .seg.wrap button{flex:1 1 28%}.crmx .seg button{flex:1;border:none;background:transparent;border-radius:9px;padding:10px 4px;font-weight:700;font-size:13px;cursor:pointer;color:var(--muted);display:flex;align-items:center;justify-content:center;gap:6px}.crmx .seg button.on{background:var(--surface);color:var(--ink);box-shadow:0 1px 3px color-mix(in srgb, var(--n1-navy-4) 18%, transparent)}.crmx .placechips{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.crmx .placechips button{display:inline-flex;align-items:center;gap:8px;border-radius:8px;padding:8px 14px;border:1px solid color-mix(in srgb, var(--yellow) 40%, transparent);background:var(--surface-2);font:500 14px var(--body);color:var(--n1-ink-4);box-shadow:0 2px 4px color-mix(in srgb, var(--n1-black) 25%, transparent);cursor:pointer;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.crmx .placechips button.on{background:var(--yellow);border:1px solid var(--yellow);color:var(--n1-navy-4)}.crmx .placechips button::before{content:'';width:6px;height:6px;border-radius:50%;background:var(--yellow);flex:none}.crmx .pill{display:inline-block;border-radius:999px;padding:2px 9px;font-size:11px;font-weight:700}.crmx .pill.paid{background:var(--go-bg);color:var(--go)}.crmx .pill.unpaid{background:var(--due-bg);color:var(--due)}.crmx .bars{display:flex;align-items:flex-end;gap:6px;height:110px;margin-top:10px}.crmx .bar{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;height:100%;justify-content:flex-end}.crmx .bar i{display:block;width:100%;max-width:34px;background:var(--bar);border-radius:6px 6px 2px 2px;min-height:3px}.crmx .bar.today i{background:var(--signal)}.crmx .bar small{font-size:10px;font-weight:700;color:var(--muted)}.crmx .bar b{font:700 11px var(--display)}.crmx .crmxtoast{position:fixed;left:50%;transform:translate(-50%,20px);bottom:calc(86px + env(safe-area-inset-bottom));z-index:80;background:var(--ink);color:var(--bg);border-radius:999px;padding:11px 20px;font-weight:700;font-size:14px;opacity:0;pointer-events:none;transition:.25s;max-width:92vw;text-align:center}.crmx .crmxtoast.show{opacity:1;transform:translate(-50%,0)}.crmx .carview{text-align:center;padding-top:6vh}.crmx .carview .ctime{font:700 30px var(--display);color:var(--muted)}.crmx .carview .cname{font:700 54px/1.05 var(--display);margin:10px 0}.crmx .carview .croute{font-size:24px;font-weight:600;margin:8px 0;color:var(--ink)}.crmx .carview .cfare{font:700 40px var(--display);margin:10px 0}.crmx .carview .cgo{width:100%;background:var(--signal);color:var(--on-signal);border:none;border-radius:20px;padding:30px 16px;font:700 30px var(--display);letter-spacing:.5px;margin:18px 0 12px}.crmx .carview .cexit{width:100%;background:var(--surface);border:1.5px solid var(--line);border-radius:16px;padding:18px;font-weight:700;font-size:18px}.crmx .navrow{display:flex;gap:12px;margin-top:12px;margin-bottom:4px;justify-content:flex-start}.crmx .navbtn{flex:none;width:56px;height:44px;display:flex;align-items:center;justify-content:center;background:var(--surface-2);border:1px solid var(--line);border-radius:10px;cursor:pointer;text-decoration:none}.crmx .navbtn svg{width:24px;height:24px;display:block}.crmx .navbtn:active{background:var(--signal);border-color:var(--ink);transform:scale(.96)}.crmx .carview .navrow{margin:0 0 12px}.crmx .cleg{font-size:17px;font-weight:600;margin:2px 0 8px;color:var(--ink)}.crmx .cartitle{font:700 13px var(--display);letter-spacing:2.5px;color:var(--muted);margin:0 0 4px}.crmx .carcard{display:flex;gap:12px;align-items:center;text-align:left;background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:10px 12px;margin:12px auto 4px;max-width:420px}.crmx .carcard img{width:128px;height:88px;object-fit:contain;flex:none}.crmx .carcard .carinfo{flex:1;min-width:0}.crmx .carcard .carlab{font:700 10.5px var(--display);letter-spacing:2px;color:var(--muted)}.crmx .carcard .carplate{display:inline-block;margin:4px 0 3px;background:var(--surface-2);border:2px solid var(--line);border-radius:10px;padding:5px 12px;font:800 29px/1.1 var(--display);letter-spacing:2px;color:var(--ink);white-space:nowrap}.crmx .carcard .carname{font:700 16px/1.2 var(--display);margin:2px 0;color:var(--ink)}.crmx .carcard .cardet{font-size:13px;color:var(--muted);font-weight:600}.crmx .hrow{display:flex;align-items:center;gap:8px;margin-top:3px;flex-wrap:nowrap}.crmx .hrow .recind{margin-top:0;flex:none}.crmx .amanibtn{position:relative;display:flex;align-items:center;gap:5px;color:var(--muted);background:none;border:none;cursor:pointer;padding:5px 7px;margin:-5px -7px -5px -2px;flex:none}.crmx .amanibtn svg{width:13px;height:13px;flex:none}.crmx .amanibtn .am-count{position:absolute;top:-5px;right:-8px;background:var(--ink);color:var(--bg);border-radius:999px;min-width:16px;height:16px;display:grid;place-items:center;padding:0 4px;font-size:10px;font-weight:800;letter-spacing:0}.crmx .amanibtn:active{color:var(--ink)}.crmx .amaniback{position:fixed;inset:0;z-index:90;background:color-mix(in srgb, var(--n1-navy-4) 45%, transparent)}.crmx .amanipanel{position:fixed;top:calc(88px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);width:min(460px,calc(100vw - 10px));height:min(68dvh,640px);z-index:91;background:var(--surface);border:1px solid var(--line);border-radius:20px;box-shadow:0 18px 44px color-mix(in srgb, var(--n1-navy-4) 28%, transparent);display:flex;flex-direction:column;overflow:hidden;animation:amup .22s ease}
@keyframes amup{from{transform:translate(-50%,16px);opacity:.6}to{transform:translate(-50%,0);opacity:1}}.crmx .am-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:14px 16px 10px;border-bottom:1px solid var(--line)}.crmx .am-title{font:700 17px var(--display);letter-spacing:.4px}.crmx .am-sub{color:var(--muted);font-size:12.5px;margin-top:2px;font-weight:600}.crmx .am-x{flex:none;width:34px;height:34px;border-radius:10px;border:1px solid var(--line);background:var(--surface-2);font-size:15px;cursor:pointer;color:var(--ink)}.crmx .am-back{flex:none;height:40px;padding:0 14px;border-radius:999px;border:none;background:var(--signal);color:var(--on-signal);font:700 14px var(--body);cursor:pointer}.crmx .am-tabs{display:flex;gap:6px;padding:10px 12px 0}.crmx .am-tab{flex:1;border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:10px;padding:9px 6px;font:700 12.5px var(--body);letter-spacing:.6px;cursor:pointer}.crmx .am-tab[aria-selected="true"]{background:var(--signal);color:var(--on-signal);border-color:transparent}.crmx .am-body{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px}.crmx .am-note{background:var(--surface-2);border-radius:12px;padding:9px 12px;font-size:12.5px;color:var(--muted);font-weight:600;margin-bottom:10px}.crmx .am-msg{display:flex;flex-direction:column;margin-bottom:10px}.crmx .am-bub{max-width:82%;padding:10px 12px;border-radius:16px;font-size:15px;line-height:1.4;white-space:pre-wrap;word-break:break-word}.crmx .am-msg.me{align-items:flex-end}.crmx .am-msg.me .am-bub{background:var(--signal);color:var(--on-signal);border-bottom-right-radius:6px}.crmx .am-msg.am{align-items:flex-start}.crmx .am-msg.am .am-bub{background:var(--surface-2);color:var(--ink);border-bottom-left-radius:6px}.crmx .am-meta{font-size:11px;color:var(--muted);font-weight:600;margin-top:4px}.crmx .am-ex{display:inline-block;background:var(--signal);color:var(--on-signal);border-radius:6px;padding:1px 6px;font-size:10px;font-weight:800;letter-spacing:.6px;margin-bottom:5px}.crmx .am-agentrow{display:flex;align-items:center;gap:4px;padding:10px 12px 0;flex-wrap:wrap}.crmx .am-alab{font-size:12px;font-weight:700;color:var(--muted);letter-spacing:.4px}.crmx .am-achip{flex:1 1 0;min-width:0;min-height:36px;text-align:center;border:1px solid var(--line);background:var(--surface-2);color:var(--muted);border-radius:999px;padding:6px 2px;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.crmx .am-achip[aria-pressed="true"]{background:var(--signal);color:var(--on-signal);border-color:transparent}.crmx .am-composer{display:flex;gap:8px;padding:10px 12px 4px}.crmx .am-composer textarea{flex:1;border:1.5px solid var(--line);border-radius:12px;padding:11px 12px;font-size:16px;font-family:inherit;resize:none;max-height:96px;background:var(--surface);color:var(--ink)}.crmx .am-send{flex:none;align-self:flex-end;background:var(--surface-2);color:var(--ink);border:1px solid var(--line);border-radius:12px;padding:12px 16px;font:700 14px var(--body);cursor:pointer}.crmx .am-hint{padding:2px 12px 10px;font-size:12px;color:var(--muted);font-weight:600}.crmx .am-door{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;border:none;border-top:1px solid var(--line);background:var(--surface);padding:12px 16px;font:600 14px var(--body);color:var(--ink);cursor:pointer;text-align:left}.crmx .am-door small{display:block;color:var(--muted);font-size:12px;font-weight:600}.crmx .am-chev{color:var(--muted);font-size:18px;flex:none}.crmx .am-seg{display:flex;flex-direction:column;gap:8px}.crmx .am-item{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:11px 12px}.crmx .am-item b{font-size:14.5px;display:block;margin-bottom:3px}.crmx .am-item p{margin:0;color:var(--muted);font-size:13px;font-weight:500}.crmx .am-st{display:inline-block;border-radius:999px;padding:2px 9px;font-size:10.5px;font-weight:800;letter-spacing:.5px;margin-bottom:6px}.crmx .am-st.curso{background:var(--signal);color:var(--on-signal)}.crmx .am-st.pend{background:var(--surface-2);color:var(--muted)}.crmx .am-st.esp{background:var(--due-bg);color:var(--due)}.crmx .am-st.dec{background:var(--go-bg);color:var(--go)}.crmx .am-st.resp{background:var(--go-bg);color:var(--go)}.crmx .am-act{display:flex;align-items:center;gap:7px;padding:7px 12px;background:var(--note-bg);border-bottom:1px solid var(--line);font-size:12px;color:var(--ink);flex:none}.crmx .am-actdot{width:7px;height:7px;border-radius:50%;background:var(--signal);flex:none}.crmx .am-acttxt{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:700}.crmx .am-act .am-ex{margin:0}.crmx .am-shead{font-family:'Barlow Condensed',sans-serif;font-weight:700;font-size:12.5px;letter-spacing:1.4px;color:var(--muted);margin:2px 0 8px}.crmx .am-shead2{margin-top:14px}
.crmx .am-pick{display:flex;align-items:center;justify-content:space-between;gap:8px;width:calc(100% - 24px);margin:10px 12px 0;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--surface);color:var(--ink);font:700 15px var(--body);cursor:pointer;text-align:left}
.crmx .am-pick small{display:block;margin-top:2px;font-size:12px;font-weight:600;color:var(--muted)}
.crmx .am-agentlist{display:flex;flex-direction:column;gap:6px;max-height:240px;overflow-y:auto;padding:8px 12px 0}
.crmx .am-agentline{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;text-align:left;border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:12px;padding:10px 12px;cursor:pointer}
.crmx .am-agentline b{font-size:14.5px}
.crmx .am-agentline span{flex:none;font-size:12px;font-weight:700;color:var(--muted)}
.crmx .am-agentline span.ready{color:var(--go)}
.crmx .am-agentline span.key{color:var(--due)}
.crmx .am-agentline[aria-pressed="true"]{border-color:var(--signal);background:color-mix(in srgb, var(--signal) 14%, var(--surface))}
.crmx .am-keyrow{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 2px 2px;font-size:12.5px;font-weight:700;color:var(--muted)}
.crmx .am-keyrow button{border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:999px;padding:6px 14px;font-weight:800;cursor:pointer}
.crmx .am-bub .am-meta{margin-top:0;margin-bottom:3px}
>>>>>>> 030f599 (Show each CRM agent with an honest status instead of a cramped chip row.)
/* ── Suplemento estructural del puerto a React (NO es diseño nuevo):
   ayudas de layout que el prototipo resolvía con la estructura de su
   HTML de un solo archivo — pila de texto de las filas, cabecera y
   acciones de las hojas, caja del QR. Todo el diseño (colores,
   tipografía, tarjetas, botones, chips, carriles, calendario, cobro)
   viene de la CSS del prototipo de arriba, sin tocar. */
.crmx .row-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;text-align:left}
.crmx .row-t{font-weight:700;font-size:14.5px;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.crmx .row-s{font-size:12px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.crmx .sheet-h{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
.crmx .sheet-h b{font:700 18px var(--display);letter-spacing:.02em}
.crmx .x{flex:none;width:34px;height:34px;border-radius:10px;border:1px solid var(--line);background:var(--surface);font-size:15px;cursor:pointer;color:var(--ink);line-height:1}
.crmx .sheet-actions{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}
.crmx .sheet-actions .btn{flex:1}
.crmx .sheet-actions.sticky{position:sticky;bottom:0;background:var(--surface);padding:10px 0 4px;border-top:1px solid var(--line)}
.crmx .sec-t{font:700 12px var(--body);letter-spacing:.08em;color:var(--muted);margin:16px 0 6px;text-transform:uppercase}
.crmx .empty{border:1px dashed var(--line);border-radius:12px;padding:14px;text-align:center;color:var(--muted);font-size:13.5px;background:var(--surface)}
.crmx .qrbox{display:flex;justify-content:center;padding:10px;background:var(--n1-white);border:2px solid var(--signal);border-radius:14px;margin:10px 0}
.crmx .top-actions .amanibtn{width:40px;height:40px;border-radius:50%;background:var(--surface-2);border:1px solid var(--line);display:grid;place-items:center;margin:0;padding:0;color:var(--ink);cursor:pointer;flex:none}.crmx .top-actions .amanibtn svg{width:21px;height:21px}.crmx .top-actions .amanibtn:active{color:var(--signal)}.crmx .inboxbtn{position:relative;width:40px;height:40px;flex:none;border:1px solid var(--line);background:var(--surface-2);border-radius:50%;display:grid;place-items:center;color:var(--ink);cursor:pointer;padding:0}.crmx .inboxbtn svg{width:20px;height:20px}.crmx .inboxbtn .ib-badge{position:absolute;top:-5px;right:-5px;background:var(--due);color:var(--bg);border-radius:999px;min-width:18px;height:18px;font-size:10px;font-weight:800;display:grid;place-items:center;padding:0 4px;border:2px solid var(--surface)}.crmx .inboxbtn .ib-dot{position:absolute;bottom:-1px;right:-1px;width:11px;height:11px;border:2px solid var(--surface)}.crmx .inboxbtn .blinkdot.st-ok{background:var(--go);animation:none;box-shadow:none}.crmx .inboxbtn .blinkdot.st-pend{background:var(--go);animation:dotblink 1.1s linear infinite,dothalo 1.1s ease-out infinite}.crmx .inboxbtn .blinkdot.st-late{background:var(--due);animation:dotblink .8s linear infinite,dothalored .8s ease-out infinite}.crmx .inboxbtn .blinkdot.still{animation:none;opacity:1;box-shadow:none}.crmx .rnote{font-size:13.5px;color:var(--ink);background:none;border:none;padding:0;text-align:left;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.45}.crmx .notebox{font-weight:400;font-size:13px;line-height:1.45}.crmx .notebox b.nl{display:block;font:700 10.5px var(--body);letter-spacing:1.2px;text-transform:uppercase;margin-bottom:3px;opacity:.85}.crmx nav.bottom .navic{display:inline-flex;flex:none}.crmx nav.bottom .navic svg{width:17px;height:17px}.crmx .noteblock{background:var(--surface-2);border:1px solid var(--line);border-radius:12px;padding:9px 12px;margin:0 0 12px}.crmx .noteblock .nl{display:block;font:700 10.5px var(--body);letter-spacing:1.2px;text-transform:uppercase;color:var(--muted);margin-bottom:3px}.crmx .noteblock .rnote{margin:0}.crmx .infobanner{display:flex;gap:7px;align-items:flex-start;background:var(--note-bg);border:1px solid var(--signal);color:var(--ink);border-radius:10px;padding:8px 10px;font-size:12.5px;font-weight:700;line-height:1.35;margin:0 2px 10px}.crmx .infobanner .ib-ic{flex:none;color:var(--signal)}.crmx .crmback{display:flex;align-items:center;padding:8px 12px 0}.crmx .backbtn{display:inline-flex;align-items:center;gap:5px;min-height:44px;padding:0 16px 0 11px;border:1px solid var(--line);background:var(--surface-2);color:var(--ink);border-radius:999px;font:700 14px var(--body);letter-spacing:.4px;cursor:pointer}.crmx .backbtn svg{width:16px;height:16px;flex:none}.crmx .backbtn:active{background:var(--surface)}
/* Reporte Meta #1 — página Hoy (2026-11-30): pasadas abiertas con
   borde rojo persistente y acciones duales, métricas con
   micro-encabezado RESERVATIONS, botón NEW RESERVATION ancho
   completo, expansión de Upcoming y barra de Undo real. */
.crmx .card.pastopen{border-top:3px solid var(--due)}
.crmx .pastrow{border-top:1px solid var(--line);margin-top:10px;padding-top:10px}
.crmx .pastmain{display:block;width:100%;background:none;border:none;padding:0;text-align:left;cursor:pointer;color:inherit}
.crmx .pastname{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.crmx .pastname b{font:700 16px var(--display)}
.crmx .pastwhen{display:block;color:var(--ink);font-size:13px;font-weight:600;margin-top:2px}
.crmx .pastaddr{display:block;color:var(--muted);font-size:12.5px;margin-top:1px;overflow-wrap:anywhere}
.crmx .pastacts{display:flex;gap:8px;margin-top:9px}
/* Lote TODAY (Miguel, 2026-11-30, screenshot 17:15): Completed y
   Canceled salían de distinto ancho y alto. Gemelos por geometría
   EXPLÍCITA, no por contenido: flex 1 1 0 con min-width 0 (mitad y
   mitad exactas de la fila), MISMA altura fija de 48px, mismo
   padding y misma tipografía, texto centrado en ambos ejes. El par
   de confirmación de Canceled (Confirm cancel / Keep) vive en un
   contenedor que ocupa EXACTAMENTE la mitad de Canceled, para que
   Completed conserve su mitad también en ese estado. */
.crmx .pastacts .minibtn{flex:1 1 0;min-width:0;height:48px;padding:0 10px;display:flex;align-items:center;justify-content:center;text-align:center}
.crmx .pastacts .pastconfirm{flex:1 1 0;min-width:0;display:flex;gap:8px}
.crmx .minibtn{flex:1;border-radius:10px;padding:9px 10px;font-weight:700;font-size:13px;border:1px solid var(--line);background:var(--surface-2);color:var(--ink);cursor:pointer;min-height:40px}
.crmx .minibtn.go{background:var(--ok-solid);color:var(--on-ok);border-color:transparent}
.crmx .minibtn.danger{background:none;color:var(--due);border-color:var(--due)}
.crmx .minibtn.danger.armed{background:var(--due);color:var(--bg)}
.crmx .meter.res{display:block}
.crmx .meterrow{display:flex;justify-content:space-between;align-items:center}
.crmx .reshead{font:700 10.5px var(--body);letter-spacing:1.4px;color:var(--muted);margin:0 0 8px}
.crmx .breakdown{margin:4px 0 0;font-size:12px;color:var(--muted);font-weight:600}
.crmx .queue .newres{text-transform:uppercase;letter-spacing:.6px;font-size:15px;padding:13px;margin-bottom:10px}
.crmx .upchev{color:var(--muted);font-size:12px;flex:none}
.crmx .upexp{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-top:6px}
.crmx .uplab{font:700 10.5px var(--body);letter-spacing:1.2px;color:var(--muted);margin:6px 0 2px}
.crmx .upaddr{font-size:14px;margin:0;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.crmx .undobar{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(86px + env(safe-area-inset-bottom));z-index:85;background:var(--ink);color:var(--bg);border-radius:999px;padding:9px 9px 9px 18px;font-weight:700;font-size:14px;display:flex;align-items:center;gap:12px;max-width:92vw;box-shadow:0 10px 28px color-mix(in srgb, var(--n1-black) 40%, transparent)}
.crmx .undobar button{background:var(--signal);color:var(--on-signal);border:none;border-radius:999px;padding:8px 16px;font-weight:800;font-size:13px;cursor:pointer;flex:none}
/* Hoja de mensaje del CRM (MessageDetailSheet) — layout fijo (spec de diseño de Gemini, 2026-11-30; foto de Miguel del mismo día: el encabezado tapaba la primera burbuja y las dos barras pegajosas de abajo se montaban una sobre otra y sobre el último mensaje, cortando el botón APPROVE). La hoja pasa a ser una columna flex: encabezado fijo arriba (z-index 100), la lista de mensajes es lo ÚNICO que scrollea en el medio, y UNA sola barra de acciones fija abajo (z-index 101) con dos filas — fila 1: la acción principal (APPROVE & QUEUE / RETURN TO PENDING) a ancho completo, texto que nunca se corta; fila 2: los botones de cliente/reserva/seguimiento en fila sin wrap, con scroll horizontal si la pantalla es angosta. El espacio del encabezado y de la barra queda reservado por el propio layout (flex), no por cálculo de padding: nada pasa por debajo de ninguno de los dos. Delete/Ignore viven al final del área de scroll (msgtail), siempre alcanzables sin tapar mensajes. */
.crmx .sheet.msgsheet{display:flex;flex-direction:column;overflow:hidden;padding:0}
.crmx .sheet.msgsheet::before{flex:none}
.crmx .msgsheet-head{flex:none;position:relative;z-index:100;background:var(--bg);padding:0 12px}
.crmx .msgsheet-scroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;padding:8px 12px 12px}
.crmx .msgbar{flex:none;position:relative;z-index:101;background:var(--surface);border-top:1px solid var(--line);padding:10px 12px calc(10px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:8px}
.crmx .msgbar-main .btn{white-space:nowrap}
.crmx .msgbar-row{display:flex;flex-wrap:nowrap;gap:6px;overflow:visible}
/* Hoja de Settings (SettingsSheet) — el MISMO arreglo de la hoja de mensajes (orden de Miguel, 2026-12-04, §91: entró a Settings, bajó por Document Information / Payment Info y NO había forma de regresar — la ✕ vive en el encabezado y el encabezado scrolleaba con todo el contenido). La hoja pasa a columna flex: el encabezado queda FIJO fuera del scroll (Back + ✕ siempre visibles, en teléfono y en escritorio) y SOLO el contenido scrollea en el medio. Ningún otro elemento se mueve. */
.crmx .sheet.setsheet{display:flex;flex-direction:column;overflow:hidden}
.crmx .sheet.setsheet::before{flex:none}
.crmx .setsheet-head{flex:none;position:relative;z-index:100;background:var(--bg)}
.crmx .setsheet-scroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y}
/* §93: el punto de estado de cada llave (orden de Miguel, 2026-12-04: "show green" — ver de un vistazo si la llave está buena). Lo pinta el MISMO chequeo de estado que ya corre al abrir Settings (§91): verde = el chequeo confirmó la llave guardada y activa; rojo = el chequeo no pudo completarse; gris = sin llave todavía o chequeo en curso (nunca se queda pegado, §91). */
.crmx .notebox.keystat{display:flex;align-items:center;gap:8px}
.crmx .keydot{display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--muted);flex:none}
.crmx .keydot.ok{background:var(--n1-pos-7)}
.crmx .keydot.bad{background:var(--due)}
/* Ítem 1 (2026-11-30, foto de Margaret): la primera línea del texto
   del SUGGESTED REPLY se veía recortada arriba dentro del textarea.
   Causa: el textarea heredaba el line-height del shorthand de .crmx
   (1.35 sobre Barlow, cuya caja de línea natural es más alta) y el
   navegador recortaba el ascenso de la primera línea contra el
   padding superior. Regla propia para los textarea de campo:
   line-height 1.45 explícito y respiro superior — la primera línea
   se pinta ENTERA. */
.crmx .fld textarea{line-height:1.45;padding-top:12px}
.crmx .msgtail{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
.crmx .msgtail .btn{flex:1}
/* FREQUENT PLACES con historial (2026-11-30): las direcciones del cliente del formulario se pintan como FILAS completas bajo los 3 lugares fijos — mismo estilo visual que los chips (fondo surface-2, borde amarillo tenue, punto amarillo), pero a ancho completo y con el texto entero: la dirección completa y la terminal se leen sin cortar (los chips llevan ellipsis y escondían la terminal). */
.crmx .placerows{display:flex;flex-direction:column;gap:8px;margin:8px 0 10px}
.crmx .placerow{display:flex;align-items:flex-start;gap:8px;width:100%;text-align:left;border-radius:8px;padding:8px 14px;border:1px solid color-mix(in srgb, var(--yellow) 40%, transparent);background:var(--surface-2);font:500 14px var(--body);color:var(--n1-ink-4);box-shadow:0 2px 4px color-mix(in srgb, var(--n1-black) 25%, transparent);cursor:pointer;white-space:normal;overflow-wrap:anywhere}
.crmx .placerow::before{content:'';width:6px;height:6px;border-radius:50%;background:var(--yellow);flex:none;margin-top:7px}
/* ── TRIP DETAIL + RECEIPT fieles a las fotos objetivo (Bruno, 2026-12-01) ── */
/* Pulido Trip Detail (inventario #01 de Claude, implementado por Bruno, 2026-12-01): TODOS los hex
   de Trip Detail/Receipt viven en variables --td-* sobre .crmx (B1). Tres niveles de botón (B2):
   primaria = --td-btn-primary (sólido); secundaria = --td-btn-2 + borde --td-line-3;
   contorno = transparente + borde del color de la acción. Verde de éxito UNIFICADO (B3):
   relleno --td-ok-fill y texto --td-ok-text, nada más. */
.crmx{--td-bg-0:var(--bg-app);--td-bg-1:var(--s0);--td-card-0:var(--s1);--td-card-1:var(--s0);--td-line:var(--n1-border);--td-line-2:var(--n1-border);--td-line-3:var(--n1-border);--td-ink:var(--ink);--td-ink-2:var(--ink);--td-ink-3:var(--ink);--td-mut:var(--muted);--td-mut-2:var(--muted);--td-mut-3:var(--muted);--td-step-txt:var(--ink);--td-step-idle:#3A4A63;--td-step-now-bg:var(--s2);--td-link:var(--yellow);--td-link-soft:var(--yellow);--td-avatar-0:var(--s2);--td-avatar-1:var(--s1);--td-btn-primary:var(--yellow);--td-btn-2:var(--s2);--td-act-0:var(--s1);--td-act-1:var(--s0);--td-outline:var(--yellow);--td-ok-fill:var(--ok-solid);--td-ok-text:var(--go);--td-ok-wash:var(--go-bg);--td-red:var(--due);--td-red-text:var(--due);--td-red-2:var(--due);--td-red-2-text:var(--due);--td-warn-border:var(--yellow);--td-warn-text:var(--yellow);--td-route-dot:var(--yellow);--td-paid-0:var(--ok-solid);--td-paid-1:var(--ok-solid);--td-paid-border:var(--go);--td-owes-0:#A8731F;--td-owes-1:#8A5A12;--td-owes-border:var(--yellow)}
.crmx .tdscreen,.crmx .rcscreen{position:fixed;inset:0;overflow-y:auto;-webkit-overflow-scrolling:touch;background:linear-gradient(180deg,var(--td-bg-0) 0%,var(--td-bg-1) 60%);color:var(--ink)}
.crmx .tdscreen{z-index:55}.crmx .rcscreen{z-index:65}
.crmx .tdwrap{max-width:480px;margin:0 auto;padding:calc(env(safe-area-inset-top,0px) + 10px) 14px calc(env(safe-area-inset-bottom,0px) + 20px)}
.crmx .td-head{display:flex;align-items:center;gap:6px;padding:2px 0 12px}
.crmx .td-back{display:inline-flex;align-items:center;gap:1px;background:none;border:none;color:var(--td-link);font:600 16.5px var(--body);cursor:pointer;padding:6px 4px;min-width:86px}
.crmx .td-title{flex:1;text-align:center;font:700 19px var(--body);color:#fff}
.crmx .td-headspace{min-width:86px}
.crmx .td-routebar{display:flex;width:fit-content;margin:0 0 0 auto;align-items:center;gap:4px;background:none;border:none;padding:0;cursor:pointer;color:var(--signal);font:800 13px var(--body);letter-spacing:.04em;text-decoration:none}
.crmx .td-fullroute{display:inline-flex;align-items:center;gap:4px;color:var(--signal);font:800 13px var(--body);letter-spacing:.05em;text-decoration:none;min-width:86px;justify-content:flex-end}
.crmx .td-share{display:inline-flex;align-items:center;gap:5px;background:none;border:none;color:var(--td-link);font:600 16.5px var(--body);cursor:pointer;padding:6px 4px;min-width:86px;justify-content:flex-end}
.crmx .tdcard{background:linear-gradient(180deg,var(--td-card-0),var(--td-card-1));border:1px solid var(--td-line-2);border-radius:18px;padding:14px 16px;margin-bottom:10px}
.crmx .td-mapcard{padding:0;overflow:visible}
.crmx .td-maphead{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 14px 6px}
.crmx .td-maphead strong{font-size:15px;font-weight:800;color:var(--td-ink)}
.crmx .td-mapshare{display:inline-flex;align-items:center;gap:6px;max-width:46%;font-size:11.5px;font-weight:700;color:var(--td-mut);border:1px solid var(--td-line-2);border-radius:999px;padding:4px 9px;line-height:1.2;text-align:right}
.crmx .td-mapshare i{width:8px;height:8px;border-radius:50%;background:#64748B;flex:none}
.crmx .td-mapshare.on{color:#4ADE80}
.crmx .td-mapshare.on i{background:#22C55E;box-shadow:0 0 6px #22C55E}
.crmx .td-mapview{position:relative;height:clamp(96px,26vw,116px);overflow:hidden;background:#0A1526}
.crmx .td-maptile{position:absolute;width:256px;height:256px;max-width:none;user-select:none}
.crmx .td-maproute{position:absolute;inset:0;pointer-events:none}
.crmx .td-mapmark{position:absolute;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;pointer-events:none;z-index:3}
.crmx .td-mapmarklabel{margin-top:1px;background:rgba(6,14,27,.88);color:#fff;font-size:10.5px;font-weight:700;border-radius:6px;padding:1px 6px;white-space:nowrap}
.crmx .td-mapme{position:absolute;transform:translate(-50%,-50%);width:32px;height:32px;border-radius:50%;background:#2563EB;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;z-index:4;pointer-events:none}
.crmx .td-mapattr{position:absolute;right:6px;bottom:5px;font-size:10px;font-weight:600;color:rgba(255,255,255,.85);background:rgba(6,14,27,.65);border-radius:5px;padding:1px 5px;z-index:5;pointer-events:none}
.crmx .td-mapeta{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:10px 14px 12px;flex-wrap:wrap}
.crmx .td-mapeta span{min-width:0;font-size:14.5px;font-weight:800;color:var(--td-ink);line-height:1.25}
.crmx .td-mapeta small{font-size:12px;font-weight:700;color:var(--td-mut);white-space:nowrap}
.crmx .td-mapmsg{margin:0;padding:0 14px 14px;font-size:13px;font-weight:600;color:var(--td-mut);line-height:1.35}
.crmx .td-mapoff{padding:2px 14px 14px}
.crmx .td-mapoff p{margin:0;font-size:14px;font-weight:700;color:var(--td-ink);line-height:1.3}
.crmx .td-mapoff .sub{margin-top:4px;font-size:13px;font-weight:600;color:var(--td-mut)}
.crmx .td-toprow{display:flex;align-items:center;gap:12px}
.crmx .td-avatar{width:56px;height:56px;border-radius:50%;background:linear-gradient(180deg,var(--td-avatar-0),var(--td-avatar-1));display:grid;place-items:center;flex:none;overflow:hidden}
.crmx .td-name{font:700 19px var(--body);color:var(--td-ink);line-height:1.15;white-space:normal;overflow-wrap:anywhere}
.crmx .td-pill{display:inline-flex;align-items:center;gap:6px;border:1.5px solid var(--td-ok-fill);color:var(--td-ok-text);background:var(--td-ok-wash);border-radius:8px;padding:6px 12px;font:700 13.5px var(--body);flex:none}
.crmx .td-pill.grey{border-color:var(--td-step-idle);color:var(--td-mut-2);background:rgba(58,74,99,.25)}
.crmx .td-clientaddr{display:flex;align-items:flex-start;gap:5px;margin-top:3px;color:var(--td-mut);font:600 13.5px var(--body);line-height:1.3;white-space:normal;overflow-wrap:anywhere}
.crmx .td-meta{display:flex;align-items:center;gap:14px;margin-top:8px;color:var(--td-mut);font:600 14.5px var(--body);flex-wrap:wrap}
.crmx .td-meta span{display:inline-flex;align-items:center;gap:6px}
.crmx .td-hr{height:1px;background:var(--td-line);margin:14px 0}
.crmx .td-vehrow{display:flex;gap:12px;align-items:center}
.crmx .td-veh{display:flex;gap:10px;align-items:center;flex:1.55;min-width:0}
.crmx .td-veh .vn{font:700 15.5px var(--body);color:var(--td-ink);line-height:1.2;overflow-wrap:anywhere}
.crmx .td-veh .vp{font:600 14.5px var(--body);color:var(--td-mut);margin-top:2px}
.crmx .td-flight{flex:1;border-left:1px solid var(--td-line);padding-left:12px;display:flex;gap:9px;align-items:center;min-width:0}
.crmx .td-flight .fn{font:700 16.5px var(--body);color:var(--td-ink)}
.crmx .td-flight .fa{font:600 13.5px var(--body);color:var(--td-mut);margin-top:1px}
.crmx .td-checkrow{display:flex;gap:10px;align-items:stretch;margin-top:14px}
.crmx .td-btn-blue{flex:1;background:var(--td-btn-primary);color:var(--on-signal);border:none;border-radius:8px;padding:13px 10px;font:700 16px var(--body);display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer}
.crmx .td-btn-blue:disabled{opacity:.55}
.crmx .td-fpill{display:inline-flex;align-items:center;gap:6px;border:1.5px solid var(--td-ok-fill);color:var(--td-ok-text);background:var(--td-ok-wash);border-radius:8px;padding:6px 13px;font:700 14.5px var(--body)}
.crmx .td-fpill.yellow{border-color:var(--td-warn-border);color:var(--td-warn-text);background:rgba(255,193,26,.10)}
.crmx .td-fpill.red{border-color:var(--td-red-2);color:var(--td-red-2-text);background:rgba(199,62,66,.12)}
.crmx .tdsteps{display:flex;align-items:flex-start}
.crmx .tdstep{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;text-align:center;position:relative}
.crmx .tdstep::before{content:"";position:absolute;top:15.5px;left:-50%;width:100%;height:3px;background:var(--td-step-idle)}
.crmx .tdstep:first-child::before{display:none}
.crmx .tdstep.segdone::before{background:var(--td-ok-fill)}
.crmx .tdstep .dot{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:var(--td-step-idle);color:var(--td-step-txt);font:700 14px var(--body);z-index:1;border:2px solid var(--td-step-idle)}
.crmx .tdstep.done .dot{background:var(--td-ok-fill);border-color:var(--td-ok-fill);color:#fff}
.crmx .tdstep.now .dot{background:var(--td-step-now-bg);border-color:var(--td-link);color:var(--td-link-soft)}
.crmx .tdstep small{font:600 11.5px var(--body);color:var(--td-mut-3);margin-top:6px;line-height:1.2;max-width:100%}
@media (max-width:370px){.crmx .tdstep small{font-size:10px;letter-spacing:-.01em}}
.crmx .tdstep.done small{color:var(--td-step-txt)}.crmx .tdstep.now small{color:#fff}
/* Botón de etapa: nivel secundario, como quedó publicado.
   NOTA (2026-12-01 ~20:20 EST): el relleno azul sólido que trae la
   foto CLARA de ChatGPT ("I'M ON MY WAY") se construyó en este lote
   y se REVIERTE en el mismo lote — Miguel escogió la foto OSCURA
   como base, descartó la clara y dejó "I'm On My Way" MARCADO como
   decisión suya pendiente (ni se suma ni se descarta). El botón
   queda exactamente como está en producción hasta que él diga. */
.crmx .td-stagebtn{flex:1;min-width:0;min-height:48px;background:var(--td-btn-2);border:1.5px solid var(--td-line-3);color:var(--td-ink-2);border-radius:8px;padding:12px 8px;font:700 14px var(--body);display:flex;align-items:center;justify-content:center;gap:7px;cursor:pointer;white-space:normal;text-align:center;line-height:1.15;text-wrap:balance}
.crmx .td-stagebtn.live{background:var(--yellow);color:var(--on-signal);border-color:var(--yellow)}
.crmx .td-stagebtn.done{background:var(--td-act-1);color:var(--td-ok-text);cursor:default}
.crmx .td-fare4{display:flex;align-items:stretch}
.crmx .td-fcol{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;padding:2px 2px;text-align:center;min-width:0}
.crmx .td-fcol+.td-fcol{border-left:1px solid var(--td-line)}
.crmx .td-fcol .fi{display:grid;place-items:center;height:26px}
.crmx .td-fcol .fl{font:700 13px var(--body);letter-spacing:.02em;white-space:nowrap}
.crmx .td-fcol b{font:800 16.5px var(--body);color:#fff;white-space:nowrap}
.crmx .td-addr-lab{display:flex;align-items:flex-start;gap:9px}
.crmx .td-addr-lab .ic{flex:none;width:24px;display:grid;place-items:center}
.crmx .td-addr-lab .lb{font:700 17px var(--body);color:var(--td-link);padding-top:1px}
.crmx .td-eta{margin-left:auto;text-align:right;flex:none}
.crmx .td-eta b{font:700 15px var(--body);color:#fff}
.crmx .td-eta span{display:block;color:var(--signal);font:700 13px var(--body);margin-top:1px}
.crmx .td-addr{font:500 15.5px var(--body);color:var(--td-ink-3);margin:7px 0 13px 0;line-height:1.35;overflow-wrap:anywhere;text-wrap:pretty}
.crmx .td-navrow{display:flex;gap:8px;align-items:stretch}
.crmx .td-nav{flex:1;min-width:0;min-height:48px;background:var(--td-btn-2);border:1px solid var(--td-line-3);color:var(--td-ink-2);border-radius:8px;padding:12px 8px;font:600 13.5px var(--body);display:flex;align-items:center;justify-content:center;gap:6px;text-decoration:none;cursor:pointer;white-space:normal;text-align:center;line-height:1.2;text-wrap:balance}
.crmx .td-nav:focus-visible,.crmx .td-stagebtn:focus-visible,.crmx .td-act:focus-visible,.crmx .td-call:focus-visible,.crmx .td-routebar:focus-visible,.crmx .td-edit:focus-visible,.crmx .td-del:focus-visible{outline:2px solid var(--yellow);outline-offset:2px}
.crmx .td-eta b,.crmx .td-fcol b,.crmx .td-proof .who b,.crmx .td-mapeta span{font-variant-numeric:tabular-nums}
.crmx .td-navtile{width:47px;height:47px;border-radius:8px;display:grid;place-items:center;flex:none;border:1px solid var(--td-line-3);text-decoration:none}
.crmx .td-navtile-lab{width:auto;min-width:64px;padding:4px 8px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;font:700 10.5px var(--body);line-height:1.1}
.crmx .td-frow{display:flex;justify-content:space-between;align-items:center;padding:6.5px 0;font-size:15.5px}
.crmx .td-proof{display:flex;flex-direction:column;gap:2px;padding:8px 0;border-top:1px solid var(--td-line)}
.crmx .td-proof:first-of-type{border-top:none;padding-top:2px}
.crmx .td-proof .who{display:flex;justify-content:space-between;align-items:baseline;gap:6px 12px;flex-wrap:wrap;min-width:0;font:600 15px var(--body);margin:0}
.crmx .td-proof .who span{color:var(--td-ink);font-weight:700;white-space:nowrap}
.crmx .td-proof .who b{color:var(--yellow);font-weight:700;white-space:nowrap}
.crmx .td-proof .place{color:var(--td-mut);font-weight:600;font-size:14px;line-height:1.35;overflow-wrap:anywhere}
.crmx .td-frow span{color:var(--td-mut);font-weight:600}
.crmx .td-frow b{color:#fff;font-weight:700}
.crmx .td-frow b.green{color:var(--td-ok-text)}
.crmx .td-frow.total{border-top:1px solid var(--td-line);margin-top:5px;padding-top:11px}
.crmx .td-frow.total span{color:#fff;font:800 16.5px var(--body);letter-spacing:.05em}
.crmx .td-frow.total b{font-size:19px}
.crmx .td-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px}
.crmx .td-act{background:linear-gradient(180deg,var(--td-act-0),var(--td-act-1));border:1px solid var(--td-line-3);border-radius:10px;padding:14px 12px;color:var(--td-ink-2);display:flex;gap:10px;align-items:center;text-align:left;cursor:pointer;width:100%}
.crmx .td-act .t1{font:700 15.5px var(--body);line-height:1.2}
.crmx .td-act .t2{font:500 13px var(--body);color:var(--td-mut-3);margin-top:1px}
.crmx .td-edrow{display:flex;gap:10px;margin-bottom:4px}
.crmx .td-edit{flex:1;border:1.5px solid var(--td-btn-primary);color:var(--yellow);background:color-mix(in srgb, var(--yellow) 12%, transparent);border-radius:8px;padding:13px;font:700 16px var(--body);display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer}
.crmx .td-del{flex:1;border:1.5px solid var(--td-red);color:var(--td-red-text);background:rgba(229,72,77,.07);border-radius:8px;padding:13px;font:700 16px var(--body);display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer}
.crmx .rc-check{width:46px;height:46px;border-radius:50%;background:var(--td-ok-fill);display:grid;place-items:center;flex:none}
.crmx .rc-title{font:700 21px var(--body);color:var(--td-ink);line-height:1.15}
.crmx .rc-sub{color:var(--td-mut-2);font:500 14px var(--body);margin-top:3px}
.crmx .rc-paid{background:linear-gradient(180deg,var(--td-paid-0),var(--td-paid-1));color:#fff;border:2px solid var(--td-paid-border);border-radius:8px;padding:9px 17px;font:800 16.5px var(--body);flex:none;box-shadow:inset 0 1px 0 rgba(255,255,255,.45),inset 0 -2px 0 rgba(0,0,0,.18),0 3px 8px rgba(0,0,0,.35)}
.crmx .rc-paid.owes{background:linear-gradient(180deg,var(--td-owes-0),var(--td-owes-1));border-color:var(--td-owes-border)}
.crmx .rc-row{display:flex;gap:12px;align-items:flex-start}
.crmx .rc-ic{width:27px;flex:none;display:grid;place-items:center}
.crmx .rc-name{font:700 18px var(--body);color:var(--td-ink)}
.crmx .rc-sub2{color:var(--td-mut-2);font:500 14.5px var(--body);margin-top:2px}
.crmx .rc-pins{display:flex;flex-direction:column;align-items:center;width:27px;flex:none}
.crmx .rc-dots{width:0;border-left:2.5px dotted var(--td-route-dot);flex:1;min-height:30px;margin:3px 0}
.crmx .rc-frow{display:flex;justify-content:space-between;padding:5.5px 0;font-size:17px}
.crmx .rc-frow span{color:var(--td-ink-3);font-weight:600}
.crmx .rc-frow b{color:#fff;font-weight:700}
.crmx .rc-total{display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--td-line);margin-top:9px;padding-top:13px}
.crmx .rc-total span{font:800 21px var(--body);color:#fff}
.crmx .rc-total b{font:800 26px var(--body);color:var(--td-ok-text)}
.crmx .rc-btnrow{display:flex;gap:10px;margin-bottom:10px}
.crmx .rc-btn{flex:1;background:var(--td-act-1);border:2px solid var(--td-outline);color:var(--td-ink-2);border-radius:14px;padding:14px 8px;font:700 15.5px var(--body);display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer}
.crmx .rc-done{width:100%;background:var(--td-btn-primary);color:var(--on-signal);border:none;border-radius:16px;padding:18px;font:800 19px var(--body);cursor:pointer}
.crmx .td-call{margin-left:auto;display:inline-flex;align-items:center;gap:6px;background:var(--td-btn-primary);color:var(--on-signal);border-radius:8px;padding:7px 14px;font:700 13.5px var(--body);text-decoration:none;flex:none}
/* D4 (inventario #01 de Claude): confirmación PROPIA para Delete — hoja con el estilo de la
   pantalla en vez del window.confirm nativo. Botones a radio 8px y niveles B2. */
.crmx .td-confirm{position:fixed;inset:0;z-index:80;background:rgba(4,10,20,.62);display:flex;align-items:flex-end;justify-content:center}
.crmx .td-confirm-card{width:100%;max-width:480px;background:linear-gradient(180deg,var(--td-card-0),var(--td-card-1));border:1px solid var(--td-line-2);border-radius:18px 18px 0 0;padding:20px 16px calc(16px + env(safe-area-inset-bottom));text-align:center}
.crmx .td-confirm-title{font:700 17px var(--body);color:var(--td-ink)}
.crmx .td-confirm-sub{font:500 13.5px var(--body);color:var(--td-mut-2);margin-top:6px;line-height:1.45}
.crmx .td-confirm-row{display:flex;gap:10px;margin-top:16px}
.crmx .td-confirm-cancel{flex:1;background:var(--td-btn-2);border:1px solid var(--td-line-3);color:var(--td-ink-2);border-radius:8px;padding:13px;font:700 15.5px var(--body);cursor:pointer}
.crmx .td-confirm-del{flex:1;background:none;border:1.5px solid var(--td-red);color:var(--td-red-text);border-radius:8px;padding:13px;font:700 15.5px var(--body);cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px}
/* Reorganización de la rejilla de acciones (decisión de Miguel, 2026-12-01
   ~20:23 EST): Message entra como primera tile y Receipt cierra a ancho
   completo — mismas funciones, organizadas, sin cápsulas (radio 10px). */
.crmx .td-act.wide{grid-column:1 / -1;justify-content:center}
/* Popup de mensaje MANUAL desde el viaje (decisión de Miguel, 2026-12-01
   ~20:26 EST): preseteados por etapa + respuesta en el sitio; nada se
   envía hasta que él confirma en el popup. Reusa el caparazón td-confirm. */
.crmx .td-confirm-card.msg{text-align:left}
.crmx .td-msg-chips{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0 2px}
.crmx .td-msg-chip{background:var(--td-btn-2);border:1px solid var(--td-line-3);color:var(--td-ink-2);border-radius:8px;padding:7px 11px;font:600 13px var(--body);cursor:pointer}
.crmx .td-msg-chip.on{background:var(--td-btn-primary);border-color:var(--td-btn-primary);color:var(--on-signal)}
.crmx .td-msg-in{background:var(--td-act-1);border:1px solid var(--td-line);border-radius:10px;padding:10px 12px;font-size:13.5px;line-height:1.45;margin-top:12px;color:var(--td-ink-2)}
.crmx .td-msg-in .lb{font:700 11px var(--body);letter-spacing:.04em;color:var(--td-mut-3);text-transform:uppercase;display:block;margin-bottom:4px}
.crmx .td-msg-ta{width:100%;min-height:92px;background:var(--td-bg-1);color:var(--td-ink);border:1px solid var(--td-line-2);border-radius:10px;padding:10px 12px;font:500 14.5px/1.45 var(--body);margin-top:10px;resize:vertical;box-sizing:border-box}
.crmx .td-msg-note{font-size:12px;color:var(--td-mut-3);margin-top:8px}
.crmx .td-msg-send{flex:1;background:var(--td-btn-primary);color:var(--on-signal);border:none;border-radius:8px;padding:13px;font:700 15.5px var(--body);cursor:pointer}
/* ---------------------------------------------------------------------------
   §90 (2026-12-04) — ESCRITORIO: la app deja de vivir en una columna de
   teléfono. Miguel abrió claris-lime en su laptop y todo el CRM se veía en
   una columna angosta de 480px, descuadrado, con la pantalla vacía a los
   lados ("qué feo se ve en la computadora"). Desde 1024px el marco del CRM
   se abre a 1560px centrado — grande, cuadrado, todo a la vista, estilo
   VS Code — y el panel de chat crece como ventana de trabajo. En el
   teléfono NO aplica ninguna de estas reglas: ahí solo manda el ajuste
   leve de margen (main 12px -> 8px y el panel casi a todo el ancho).
   --------------------------------------------------------------------------- */
@media (min-width:1024px){
.crmx .crmx-app{max-width:1560px}
.crmx nav.bottom{max-width:1560px}
.crmx main{padding:20px 28px 96px}
.crmx .sheet{max-width:760px}
.crmx .tdwrap{max-width:1120px}
.crmx .td-confirm-card{max-width:760px}
.crmx .amanipanel{width:min(920px,calc(100vw - 64px));height:min(80dvh,780px)}
}

/* ── TRIP DETAIL compacto (Claude, ojo de diseño → orden de Miguel 2026-12-05): MISMO orden de secciones del §97, mismos colores y tipografías; solo menos aire, acciones en fila y barra fija. Acotado a .tdscreen: Receipt no se toca. ── */
.crmx .tdscreen .tdcard{padding:12px 14px;margin-bottom:8px}
.crmx .tdscreen .td-hr{margin:10px 0}
.crmx .tdscreen .td-meta{margin-top:6px}
.crmx .tdscreen .td-checkrow{margin-top:10px}
.crmx .tdscreen .td-grid{grid-template-columns:repeat(4,1fr);gap:7px;margin-bottom:9px}
.crmx .tdscreen .td-act{flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:3px;padding:10px 4px 9px}
.crmx .tdscreen .td-act>span{display:block;text-align:center}
.crmx .tdscreen .td-act .t1{font-size:13px;line-height:1.15}
.crmx .tdscreen .td-act .t2{font-size:11px;line-height:1.15;margin-top:2px}
.crmx .tdscreen .td-act.wide{flex-direction:row;gap:10px;padding:12px}
.crmx .tdscreen .td-act.wide>span{text-align:left}
/* ── TRIP DETAIL tarjeta única de ruta (§103, 2026-12-05): la maqueta de Claude manda — etapas + Pickup/Stop/Destination en UNA tarjeta con la línea de ruta A-B-C; la hora de cada parada en negrita con los minutos en amarillo; Message a ancho completo abre la rejilla y Receipt entra a la fila de 4. La barra fija del §99 SALE: repetía el botón de etapa (salía dos veces) y la foto lo muestra una sola vez, en su parada. Acotado a .tdscreen. ── */
.crmx .tdscreen .td-route-stops{position:relative}
.crmx .tdscreen .td-route-stops::before{content:"";position:absolute;left:12px;top:18px;bottom:18px;border-left:2px dotted var(--td-line-3)}
.crmx .tdscreen .td-stop{display:flex;gap:11px;position:relative;padding:8px 0}
.crmx .tdscreen .td-stop:first-child{padding-top:0}
.crmx .tdscreen .td-stop:last-child{padding-bottom:0}
.crmx .tdscreen .td-stop-badge{width:26px;height:26px;border-radius:50%;border:1.5px solid #5EA9FF;color:#5EA9FF;background:var(--td-card-0);display:grid;place-items:center;font:800 13px var(--body);flex:none;z-index:1;margin-top:1px}
.crmx .tdscreen .td-stop-main{flex:1;min-width:0}
.crmx .tdscreen .td-stop .td-addr{margin:3px 0 9px}
.crmx .tdscreen .td-stop .td-eta{display:flex;flex-direction:column;align-items:flex-end}
.crmx .tdscreen .td-stop .td-eta b{font:700 15px var(--body);color:var(--td-ink)}
.crmx .tdscreen .td-stop .td-eta span{color:var(--signal);font:700 12px var(--body)}
.crmx .tdscreen .td-act.wide{margin-bottom:7px}
/* Hoja de cobro — REFERENCIA ÚNICA Y OBLIGATORIA: la foto de Miguel
   del 2026-12-05 (Trip Detail con la hoja de cobro, idéntica, sin
   interpretar). La hoja ocupa la pantalla completa sobre el fondo
   azul oscuro: "‹ Back" dorado + "Trip Detail" centrado; total enorme
   centrado con el lápiz a la derecha; "Cliente {nombre} · {fecha}" y
   la ruta centradas DEBAJO, sin prefijos; el desglose en su propia
   tarjeta azul más clara, filas SIN líneas divisorias y el Tip ($)
   como una línea más; "Propina rápida" centrada con tres pastillas
   AZULES de texto azul claro (como la foto, no amarillas); "METHOD"
   centrado; parrilla 4×2 de baldosas con el logo y el nombre debajo,
   la elegida con borde dorado y ✓ blanca en la esquina; CHARGE
   amarillo grande con ✓ y CHARGE LATER azul oscuro. Prefijo pay2-.
   §107 (Miguel, 2026-12-05 13:14 EST): la hoja se compactó SOLO en
   medidas (paddings, márgenes, alturas de baldosa y del total) para
   que TODO quepa en UNA pantalla sin scroll; ningún elemento, texto,
   color, logo ni orden cambió.
   §108 (Miguel, 2026-12-05 13:26 EST): la hoja es fixed a pantalla
   completa (viewport-fit: cover) y su padding superior NO sumaba
   env(safe-area-inset-top): la fila ‹ Back / Trip Detail y la parte
   alta del total quedaban DENTRO de la zona de la barra de estado /
   Dynamic Island — en su iPhone el total salía cortado y borroso y
   la fila superior no se veía. Los previos de escritorio nunca lo
   mostraron porque ahí el inset vale 0. Ahora el padding superior
   es calc(env(safe-area-inset-top) + 10px), el mismo patrón que el
   panel de §102: en escritorio sigue valiendo 10px y en el iPhone
   TODO el encabezado baja completo bajo la isla. */
.crmx .sheetwrap.paywrap{align-items:stretch;background:var(--meter-bg)}
.crmx .sheetwrap.paywrap .sheet.pay{height:100dvh;max-height:100dvh;border-radius:0;max-width:480px;padding:calc(env(safe-area-inset-top) + 10px) 16px calc(10px + env(safe-area-inset-bottom))}
.crmx .sheetwrap.paywrap .sheet.pay::before{margin:0 auto 5px}
.crmx .pay2-top{display:grid;grid-template-columns:1fr auto 1fr;align-items:center}
.crmx .pay2-back{justify-self:start;background:none;border:none;color:var(--yellow);font:700 16px var(--body);cursor:pointer;padding:3px 2px}
.crmx .pay2-title{font:700 17px var(--display);letter-spacing:.02em;color:#D9E3F2}
.crmx .pay2-head{text-align:center;margin-top:6px}
.crmx .pay2-total{display:inline-flex;align-items:center;gap:12px}
.crmx .pay2-amount{font:800 42px/1 var(--display);color:#fff;letter-spacing:.01em}
.crmx .pay2-pencil{font-size:22px;color:#fff;line-height:1}
.crmx .pay2-client{margin:8px 0 0;font-size:16.5px;color:#fff;overflow-wrap:anywhere}
.crmx .pay2-client b{font-weight:800}
.crmx .pay2-dim{color:var(--muted);font-weight:600}
.crmx .pay2-route{margin:3px 0 0;font-size:15px;font-weight:600;color:#A9BCD9;overflow-wrap:anywhere}
.crmx .pay2-box{margin-top:12px;background:linear-gradient(180deg,#22426E,var(--s2));border:1px solid #33507F;border-radius:18px;padding:9px 18px 10px}
.crmx .pay2-row{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:16.5px;color:#fff;padding:4px 0}
.crmx .pay2-row span:first-child{font-weight:600}
.crmx .pay2-row b{font-weight:700;text-align:right}
.crmx .pay2-tipinput{flex:none}
.crmx .pay2-tipinput input{background:transparent;border:none;outline:none;text-align:right;color:#fff;font:700 16.5px var(--body);width:112px;padding:2px 0}
.crmx .pay2-tipinput input::placeholder{color:color-mix(in srgb,#fff 58%,transparent)}
.crmx .pay2-tipinput input:disabled{opacity:.6}
.crmx .pay2-seclab{margin:11px 0 7px;text-align:center;font:700 15.5px var(--display);letter-spacing:.05em;color:#fff}
.crmx .pay2-tipbtns{display:flex;gap:9px}
.crmx .pay2-tipbtn{flex:1;background:#1E3A5F;border:1px solid #6E8FBC;border-radius:999px;padding:7px 0;font:600 16.5px var(--body);color:#A9C6EE;cursor:pointer}
.crmx .pay2-tipbtn:active{transform:scale(.98)}
.crmx .pay2-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px}
.crmx .pay2-tile{position:relative;background:#1B3257;border:1.5px solid #2A4A77;border-radius:16px;padding:8px 4px 7px;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:4px;min-height:88px;cursor:pointer;color:#fff}
.crmx .pay2-tile.on{border-color:var(--yellow);box-shadow:0 0 0 1px var(--yellow)}
.crmx .pay2-badge{position:absolute;top:-9px;right:-7px;width:22px;height:22px;border-radius:50%;background:#fff;color:#0B1D33;font:800 12.5px/22px var(--body);text-align:center;box-shadow:0 1px 4px color-mix(in srgb,var(--n1-navy-4) 45%,transparent);z-index:1}
.crmx .pay2-zone{display:flex;align-items:center;justify-content:center;height:46px;max-width:100%}
.crmx .pay2-zone img{max-height:46px;max-width:100%;width:auto;display:block;border-radius:8px}
.crmx .pay2-zone.light{background:#fff;border-radius:10px;padding:5px 8px;width:84%;height:42px}
.crmx .pay2-zone.light img{border-radius:0;max-height:30px}
.crmx .pay2-stripe{display:flex;flex-direction:column;align-items:center;justify-content:center;height:46px;gap:1px}
.crmx .pay2-stripe img{height:29px;width:auto;display:block}
.crmx .pay2-script{font:italic 800 13px/1.1 var(--body);color:#fff}
.crmx .pay2-name{font-size:12px;font-weight:700;line-height:1.1;text-align:center}
.crmx .pay2-charge{width:100%;margin-top:12px;background:var(--yellow);color:#0B1D33;border:none;border-radius:14px;padding:13px 0;font:800 17px var(--display);letter-spacing:.02em;cursor:pointer}
.crmx .pay2-charge:active{transform:scale(.99)}
.crmx .pay2-later{width:100%;margin-top:8px;background:#1E3A5F;color:#fff;border:1px solid #33507F;border-radius:14px;padding:11px 0;font:700 15.5px var(--display);letter-spacing:.02em;cursor:pointer}
.crmx .pay2-later:active{transform:scale(.99)}
/* Recibo blanco de la pantalla de PAGADO (misma información que el PNG). */
.crmx .pay2-receipt{background:#fff;color:#0D1B2E;border-radius:16px;padding:16px;text-align:left;margin-top:14px}
.crmx .pay2-r-title{margin:0 0 8px;font:700 17px var(--display);letter-spacing:1px;color:#0D1B2E}
.crmx .pay2-r-meta{display:flex;justify-content:space-between;gap:10px;font-size:13.5px;padding:3px 0}
.crmx .pay2-r-meta span{color:#5A6B84;font-weight:600;flex:none}
.crmx .pay2-r-meta b{font-weight:600;text-align:right;overflow-wrap:anywhere}
.crmx .pay2-r-rows{margin-top:8px;border-top:1px solid #E3E9F2}
.crmx .pay2-r-rows>div{display:flex;justify-content:space-between;gap:10px;font-size:14px;padding:6px 0;border-bottom:1px solid #EDF1F7}
.crmx .pay2-r-total{display:flex;justify-content:space-between;gap:10px;font:700 16.5px var(--display);padding:9px 0 3px}
.crmx .pay2-r-stripe{margin-top:8px}
.crmx .pay2-r-stripe img{height:24px;width:auto;display:block}
.crmx .pay2-r-secure{margin:8px 0 0;color:#1E9E57;font-weight:700;font-size:13.5px}
.crmx .pay2-r-thanks{margin:12px 0 0;text-align:center;color:#5A6B84;font-size:13px;font-weight:600}
/* §158: en pantallas bajas (Samsung en Chrome ~412x780) las hojas
   usan el alto completo; en el iPhone (956px) no se activa. */
@media (max-height:850px) and (max-width:480px){.crmx .sheet{max-height:100dvh;border-radius:0}}
/* §165 (Miguel, 2026-12-11: «que se puedan ver clara, que no sean
   cuadritos chiquitos»): la BANDEJA (MESSAGES, todos los carriles)
   en filas grandes y claras. Medido antes a 440 y 412px: nombre
   15px, texto 12px en UNA línea truncada, estado 11px, banner
   13px, burbuja 15px — y el texto quedaba en una columna estrecha
   porque hora y estado le comían el ancho en la misma línea.
   Ahora: mismos elementos y mismo orden, rejilla de dos columnas
   (nombre+texto anchos a la izquierda; hora y estado apilados a
   la derecha), nombre completo sin puntos suspensivos, texto
   16px en dos líneas. Solo tamaños y acomodo de la bandeja: el
   diseño, TODAY y las reglas de envío no cambian. */
.crmx .row.msgrow{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:12px;row-gap:8px;align-items:start;padding:14px}
.crmx .msgrow .rt{grid-row:1/span 2;min-width:0}
.crmx .msgrow .rt b{font-size:17.5px;line-height:1.2;white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:break-word}
.crmx .msgrow .rt small{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;margin-top:4px;color:var(--ink);opacity:.85;font-size:16px;line-height:1.45;white-space:normal;overflow-wrap:break-word}
.crmx .msgrow .time{grid-column:2;font-size:15px;min-width:0;text-align:right;white-space:nowrap}
.crmx .msgrow .time small{font-size:12px;margin-top:2px}
.crmx .msgrow .msgst{grid-column:2;margin-left:0;text-align:right}
.crmx .msgrow .flagrow,.crmx .msgrow .dlvrow{grid-column:1/-1;margin-top:0}
.crmx .msgrow .stchip{padding:5px 12px;font-size:13px;line-height:1.3}
.crmx .msgrow .dlvchip{font-size:13.5px;text-align:left}
.crmx .msgrow .flagchip{padding:5px 12px;font-size:13px}
/* §167 (Miguel, 2026-12-11, foto Samsung): la fila SALIENTE se
   colapsó — el botón OPEN heredaba width:100% de .btn y dejaba la
   fila en una columna de un dígito (número vertical). Patrón
   WhatsApp/Messages: nombre/número horizontal, texto 2 líneas,
   hora+estado a la derecha, OPEN de ancho propio. */
.crmx .outrow{display:flex;gap:8px;align-items:stretch;padding:8px 0;border-top:1px solid var(--line)}
.crmx .outrow .row.msgrow{flex:1 1 auto;min-width:0;width:auto}
.crmx .outrow .openbtn{flex:0 0 auto;width:auto;align-self:center;padding:14px 16px;font-size:15px}
.crmx .lanepills{gap:8px}
.crmx .laneseg{padding:12px 6px;font-size:15.5px;line-height:1.2}
.crmx .lanecount{min-width:24px;height:24px;font-size:13px;padding:0 7px}
.crmx .lanemore{font-size:22px;padding:12px 6px}
.crmx .infobanner{gap:9px;padding:11px 12px;font-size:14.5px;line-height:1.45}
.crmx .notebox.syncbanner{padding:14px;font-size:15.5px;line-height:1.45}
.crmx .notebox.syncbanner b{font-size:17px}
.crmx .notebox.syncbanner .btn{padding:14px;font-size:16px}
.crmx .empty{padding:18px 14px;font-size:15.5px;line-height:1.45}
.crmx .am-bub{max-width:88%;padding:12px 14px;font-size:16.5px;line-height:1.45}
.crmx .msgsheet .sheet-h b{font-size:20px}
.crmx .msgsheet .chip{padding:5px 12px;font-size:13.5px}
/* §168 (Miguel aprobó el previo 2026-12-11 «Sígalo así»): MESSAGES
   limpio y ancho. Arriba solo SMS · WhatsApp · Taxes · ⋯ grandes en
   una fila; tarjeta a todo ancho, sin caja dentro de caja, sin OPEN
   duplicado, mensaje COMPLETO legible (sin clamp), chips abajo y
   «Tap to open» a la derecha. Mismos colores/diseño base. */
.crmx .lanepills{flex-wrap:nowrap;gap:6px;margin-bottom:0}
.crmx .laneseg{flex:1 1 0;padding:15px 4px;font-size:17px;font-weight:800;border-radius:12px;white-space:nowrap}
.crmx .lanemore{flex:0 0 56px;padding:15px 4px;font-size:22px;border-radius:12px}
.crmx .lanelabel{font-size:14px;color:var(--muted);font-weight:700;letter-spacing:.06em;margin:14px 6px 8px}
.crmx .row.msgrow{width:100%;padding:15px 16px;margin-bottom:10px;border-radius:16px}
.crmx .msgrow .rt b{font-size:19px;overflow-wrap:anywhere}
.crmx .msgrow .rt small.msgbody{display:block;-webkit-line-clamp:unset;overflow:visible;margin-top:7px;font-size:17.5px;line-height:1.5;overflow-wrap:break-word;white-space:pre-wrap}
.crmx .msgrow .chipsrow{grid-column:1/-1;display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:3px}
.crmx .msgrow .tapopen{margin-left:auto;color:var(--muted);font-size:14.5px;font-weight:700;white-space:nowrap}
.crmx .moresheet .row{margin-bottom:9px;padding:14px 15px;border-radius:14px}
.crmx .moresheet .row-t{font-size:17.5px;white-space:normal}
.crmx .moresheet .row-s{font-size:14.5px;white-space:normal;line-height:1.35;margin-top:2px}

/* §171 — bloque superior compacto (Miguel en vivo: «el primer bloque
   encima del mapa no quedó arreglado, todavía hay mucho espacio»):
   franja del cliente pegada y organizada, sin hueco vacío; el mapa
   a la mitad y el Trip Detail completo manda en pantalla. */
.crmx .tdwrap{padding-top:calc(env(safe-area-inset-top,0px) + 6px)}
.crmx .td-head{padding:0 0 8px}
.crmx .tdscreen .tdcard{padding:10px 14px;margin-bottom:8px}
.crmx .tdscreen .td-avatar{width:46px;height:46px}
.crmx .tdscreen .td-meta{margin-top:5px}
.crmx .tdscreen .td-hr{margin:8px 0}
.crmx .tdscreen .td-mapcard{padding:0}
.crmx .td-maphead{padding:6px 12px;gap:8px;flex-wrap:wrap}
.crmx .td-mapview{height:clamp(88px,24vw,104px)}
.crmx .td-mapeta{padding:6px 12px 8px}
/* §211 ajuste leve Claude/Miguel 2026-12-11: mapa ~35% pantalla, pickup/destination compacto recogido un poquito arriba, cliente una fila, padding 16, CTA visible. Mismos elementos, no overcrowded. */
.crmx .tdscreen .td-mapview{height:clamp(210px,35dvh,320px)}
.crmx .tdscreen .tdcard{padding:16px}
.crmx .tdscreen .td-toprow{flex-wrap:nowrap}
.crmx .tdscreen .td-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.crmx .tdscreen .td-meta{flex-wrap:nowrap;margin-top:4px;overflow:hidden}
.crmx .tdscreen .td-stop{padding:8px 0}
.crmx .tdscreen .td-hr{margin:10px 0}
.crmx .tdscreen .td-stagebtn{min-height:52px}
/* §212 (Miguel fotos 2026-12-11 22:15 EST): Trip Detail v7 de verdad.
   Header cabe en una línea, mapa franja arriba con selector en esquina,
   cliente una fila, botones sin duplicar, secciones respiran. */
.crmx .td-head{flex-wrap:nowrap;gap:8px}
.crmx .td-back{flex:none;white-space:nowrap}
.crmx .td-title{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:18px}
.crmx .td-routebar{flex:none;white-space:nowrap;font-size:12.5px}
.crmx .tdscreen .td-mapview{height:clamp(190px,32dvh,300px);border-radius:18px}
.crmx .tdscreen .td-mapcard{padding:0;border-radius:18px;overflow:hidden}
.crmx .td-mapgps{position:absolute;left:8px;top:8px;z-index:6;background:rgba(6,14,27,.78)}
.crmx .td-mapnavsel{position:absolute;right:8px;top:8px;z-index:6}
.crmx .tdscreen .td-clientrow{gap:8px 10px;flex-wrap:wrap}
.crmx .tdscreen .td-clientrow .td-call{margin-left:auto}
.crmx .tdscreen .td-avatar{width:42px;height:42px}
.crmx .td-clientmeta{display:flex;align-items:center;gap:10px;margin-top:2px;color:var(--td-mut);font:600 13px var(--body);white-space:nowrap}
.crmx .td-clientmeta span{display:inline-flex;align-items:center;gap:5px}
.crmx .td-returnchip{color:var(--yellow);font-weight:800}
.crmx .tdscreen .td-pill{padding:5px 9px;font-size:12px;white-space:nowrap}
.crmx .tdscreen .td-call{margin-left:0;padding:9px 12px;white-space:nowrap;font-size:13px}
.crmx .tdscreen .td-nav,.crmx .tdscreen .td-stagebtn{min-height:50px;padding:10px 8px}
.crmx .td-returnline{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:12px;padding:14px 16px;min-height:56px;border:1px solid color-mix(in srgb,var(--yellow) 55%,transparent);border-radius:14px;background:color-mix(in srgb,var(--yellow) 7%,transparent);font-size:15px}
.crmx .td-returntime{display:inline-flex;align-items:center;gap:6px;margin-left:auto;color:var(--td-mut);font-weight:700}
.crmx .td-returntime input{background:var(--td-btn-2);color:var(--td-ink);border:1px solid var(--td-line-3);border-radius:8px;padding:5px 7px;font:700 13px var(--body)}
.crmx .tdscreen .td-grid3{grid-template-columns:repeat(3,1fr)}
@media (max-width:430px){
.crmx .tdscreen .td-pill{font-size:11px;padding:4px 7px}
}
/* §213 (Miguel 22:22-22:28 EST): un solo status, mapa marco finito,
   ETA pegado al borde, cliente con reloj, botones pulgar. */
.crmx .td-mapgps{padding:7px;border-radius:50%}
.crmx .td-mapeta{padding:5px 12px 7px}
.crmx .td-clientclock{display:inline-flex;align-items:center;gap:5px;color:var(--td-mut);font:700 12.5px var(--body);white-space:nowrap}
.crmx .tdscreen .td-nav,.crmx .tdscreen .td-stagebtn{min-height:46px}
.crmx .tdscreen .td-stop{padding:7px 0}
.crmx .tdscreen .td-addr{font-size:15px}
/* §214 (Miguel 2026-12-11 22:40 EST, mockup completo): «Quita el
   número de ahí… se ve overflow» + «Arregla esos botones», muy
   crowded. Call compacto icono + «Call», sin número visible (llama
   al número del cliente de la reserva), aire entre nombre / In
   Progress fecha-hora / Call y botones que respiran en la página. */
.crmx .tdscreen .td-clientrow{gap:10px 12px;align-items:center}
.crmx .tdscreen .td-clientrow .td-avatar{flex:none}
.crmx .tdscreen .td-clientrow .td-pill,.crmx .tdscreen .td-clientclock{flex:none}
.crmx .tdscreen .td-clientrow .td-call{flex:none;margin-left:auto;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;padding:10px 16px;font-size:14px}
.crmx .tdscreen .tdcard{margin-bottom:12px}
.crmx .td-navrow{gap:12px}
.crmx .tdscreen .td-nav,.crmx .tdscreen .td-stagebtn{min-height:50px;padding:12px 10px}
.crmx .tdscreen .td-grid{gap:12px;margin-bottom:12px}
.crmx .tdscreen .td-act.wide{margin-bottom:12px}


/* §215 (Miguel foto 23:05 EST vs mockup completo 👍): en su teléfono
   NO se veía como el mockup. Header con sitio para la camarita
   flotante (FULL ROUTE ya no se corta), cliente en grid de una fila
   (nombre completo, estado+reloj apilados, Call normal), mapa
   franja con ETA pill en el borde, botones de pulgar no huge. */
.crmx .td-head{padding-right:54px;gap:6px}
.crmx .td-back{font-size:15px}
.crmx .td-title{font-size:17px}
.crmx .td-routebar{font-size:12px;letter-spacing:.02em}
.crmx .tdscreen .td-mapview{height:clamp(168px,27dvh,232px)}
.crmx .td-mappin{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;border:2.5px solid #fff;color:#0A1526;font:800 14px var(--body);box-shadow:0 2px 10px rgba(0,0,0,.5)}
.crmx .td-mapmark{transform:translate(-50%,-50%);z-index:4}
.crmx .td-mapme{z-index:5}
.crmx .td-mapetapill{position:absolute;left:10px;bottom:10px;z-index:6;background:rgba(6,14,27,.88);border:1px solid var(--td-line-3);color:#fff;border-radius:999px;padding:6px 12px;font:800 13px var(--body);white-space:nowrap}
.crmx .td-mapnavsel{right:8px;top:8px}
.crmx .tdscreen .td-clientrow{display:grid;grid-template-columns:36px minmax(0,1fr) auto auto;align-items:center;gap:7px;flex-wrap:nowrap}
.crmx .td-clientmain{min-width:0}
.crmx .tdscreen .td-name{font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.crmx .td-clientmeta{font-size:11.5px;gap:4px;margin-top:3px;overflow:hidden;text-overflow:ellipsis}
.crmx .td-clientstatus{display:flex;flex-direction:column;align-items:flex-end;gap:5px;min-width:0}
.crmx .tdscreen .td-pill{font-size:11.5px;padding:4px 8px}
.crmx .td-clientclock{font-size:10.5px;letter-spacing:-.01em}
.crmx .tdscreen .td-clientrow .td-call{margin-left:0;min-height:42px;padding:9px 10px;font-size:12.5px}
.crmx .tdscreen .tdcard{padding:13px 12px}
.crmx .tdscreen .td-nav,.crmx .tdscreen .td-stagebtn{min-height:44px;padding:9px 10px;font-size:13.5px}
.crmx .td-navrow{gap:10px}
.crmx .td-chargesub{margin-top:5px;color:var(--td-mut);font:600 12.5px var(--body)}
@media (max-width:380px){
.crmx .tdscreen .td-clientrow{grid-template-columns:34px minmax(0,1fr) auto auto;gap:6px}
.crmx .tdscreen .td-name{font-size:15.5px}
.crmx .td-clientmeta{font-size:10.5px}
.crmx .tdscreen .td-pill{font-size:10.5px;padding:3px 6px}
.crmx .td-clientclock{font-size:9.5px}
.crmx .tdscreen .td-clientrow .td-call{padding:8px 9px;font-size:12px}
.crmx .td-title{font-size:16px}
.crmx .td-routebar{font-size:11px}
}
`
