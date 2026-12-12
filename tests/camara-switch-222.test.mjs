import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"
const read=(p)=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8")
const rec=read("components/copiloto/recording-indicator.tsx")
test("§222 abrir la app nunca pide permiso de cámara",()=>{
  const mount=rec.slice(rec.indexOf("function mountCore()"),rec.indexOf("function unmountCore()"))
  assert.ok(!mount.includes("acquire"),"mountCore no debe adquirir cámara")
  assert.ok(!rec.includes('visibilityState === "visible"'),"volver a primer plano no reinicia cámara")
  assert.ok(rec.includes("enabled: false"),"apagada por defecto")
})
test("§222 solo el toque del switch enciende; apagada persiste",()=>{
  assert.ok(rec.includes('copiloto_camera_enabled_v1'))
  assert.ok(rec.includes("function turnOn()")&&rec.includes("function turnOff()"))
  const acq=rec.slice(rec.indexOf("async function acquire()"),rec.indexOf("function mountCore()"))
  assert.ok(acq.includes("if (!core.enabled) return"))
  assert.ok((rec.match(/role="switch"/g)||[]).length>=2,"switch visible en píldora y panel")
  assert.ok(rec.includes("Turn camera on")&&rec.includes("Turn camera off"))
  assert.ok(rec.includes("permission is asked only then, never when the app opens"))
})
test("§222 luz azul solo grabando de verdad",()=>{
  assert.ok(rec.includes('const recording = state === "recording"'))
  assert.ok(rec.includes("{recording && ("))
  assert.ok(!rec.includes('if (state !== "recording") return null'),"el switch se ve también apagada")
})
