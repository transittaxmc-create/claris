import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
let n=0; const ok=(c:unknown,m:string)=>{assert.ok(c,m);n++}
const read=(p:string)=>readFileSync(new URL("../"+p,import.meta.url),"utf8")
const h=read("components/copiloto/crm/helpers.ts"), td=read("components/copiloto/crm/trip-detail.tsx")
ok(!h.includes("S.browser_fallback_url="),"Android sin fallback Google silencioso")
ok(h.includes("package=com.tomtom.gplay.navapp;end"),"intent Android paquete TomTom GO")
ok(h.includes("tomtomgo://x-callback-url/navigate?destination="),"esquema iOS destino")
ok(h.includes("}, 2500)"),"espera 2.5s antes de avisar")
ok(!td.includes("if (tomtomGoMissing())"),"sin marca permanente que bloquee TomTom")
ok(td.includes("setTomtomFail({ addr: target, google, point })"),"si no responde, aviso claro")
ok(td.includes('tx("Open Google Maps instead")'),"Google solo con toque")
ok(td.includes('tx("Cancel — open nothing")'),"cancelar no abre nada")
ok(td.includes('tx("Open TomTom GO")'),"boton reintenta TomTom GO")
console.log(`tomtom-abre-199 ${n}/${n}`)
