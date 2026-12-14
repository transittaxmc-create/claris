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
  assert.ok((rec.match(/switchBtn\(/g)||[]).length>=2,"switch visible en la fila de MORE y en el panel")
  assert.ok(rec.includes("Turn camera on")&&rec.includes("Turn camera off"))
  assert.ok(rec.includes("permission is asked only then, never when the app opens"))
})
test("§222 luz azul solo grabando de verdad",()=>{
  assert.ok(rec.includes('const recording = state === "recording"'))
  assert.ok(rec.includes("{recording && ("))
  assert.ok(!rec.includes('if (state !== "recording") return null'),"el switch se ve también apagada")
})
test("§259 el switch vive en MORE junto al Photo button, no arriba a la derecha",()=>{
  assert.ok(rec.includes("Camera recording"),"nombre claro en MORE")
  assert.ok(rec.includes("CAMERA {status}"),"estado CAMERA OFF/REC visible")
  assert.ok(rec.includes('"REC"')&&rec.includes('"OFF"'))
  assert.ok(!rec.includes("createPortal")&&!rec.includes("position: \"fixed\""),"ya no flota arriba a la derecha")
  for(const f of ["components/copiloto/crm/hoy.tsx","components/copiloto/crm/trip-detail.tsx","components/copiloto/dash-screen.tsx"]){
    assert.ok(!read(f).includes("RecordingIndicator"),f+" sin la píldora flotante")
  }
  const app=read("components/copiloto/copiloto-app.tsx")
  const photo=app.indexOf('txApp("Photo button")')
  const cam=app.indexOf("<CameraRecordingSwitch />")
  assert.ok(photo>0&&cam>photo,"en MORE, después/junto al Photo button")
  assert.ok(cam-photo<3000,"junto al otro switch de cámara, no al final de MORE")
})
test("§259 cerrar MORE no para la grabación; solo su switch",()=>{
  const un=rec.slice(rec.indexOf("function unmountCore()"),rec.indexOf("function turnOn()"))
  assert.ok(!un.includes("setEnabled(false)")&&!un.includes("rec.stop"),"desmontar no apaga la cámara")
})
test("§259 cada segmento de 10s es grabación completa reproducible",()=>{
  assert.ok(!rec.includes("rec.start(SEGMENT_MS)"),"timeslice dejaba segmentos sin cabecera, imposibles de reproducir")
  assert.ok(rec.includes("core.cycling = true"),"ciclo stop/start por segmento")
  assert.ok(rec.includes("startSegment()"))
})
test("§259 si la cámara no arranca, lo dice: nunca finge grabar",()=>{
  assert.ok(rec.includes("it is NOT recording"))
  assert.ok(rec.includes('state === "denied"'))
})
