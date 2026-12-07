# Reporte firmado — Bruno, dueño del vigilante (PR #105)
## Ronda 5 — el permiso se consume DENTRO del ejecutor real del S26

**Entrega cerrada.** El punto único que la re-auditoría de la ronda 4
dejó abierto está corregido y demostrado sobre la ruta real del
dispositivo: el consumidor/verificador del permiso de un solo uso ES
ahora el ejecutor telefónico real del Samsung. No hay simulación en la
demostración: la carrera corrió por el puente real de dispositivos de
Muse contra el S26 de Miguel y el almacén de mensajes del propio
teléfono es la evidencia del resultado.

## El dictamen que se responde

ChatGPT (ronda 4, sobre `1d6d0428`) cerró todo lo demás y no firmó por
UN punto: la validación y el consumo ocurrían en el consumidor de la
VM frente a un puente inyectado cuya única implementación cableada
era la de test, que bloquea el disparo — el ejecutor físico real nunca
verificó ni consumió en el acto. Su término, dos veces: el
consumidor/verificador tiene que ser el ejecutor real del Samsung
(ruta real `message.send` vía el puente de dispositivos de Muse,
device `655869647b8175b9`), verificando EN EL ACTO de enviar; dos
intentos concurrentes por la misma autorización → exactamente UN
disparo.

## Head exacto y commits

- Head de código de esta ronda: **`b67df11b054939f434bae79eac8d24cb854c0dea`**
  (sobre `73a75029`, head verificado por lectura antes de empujar; un
  solo commit, un solo pusher). PR #105 sigue OPEN / Draft, sin merge.
- Este reporte y el log de la demostración entran en el commit
  documental inmediato, como en las rondas anteriores.

## Qué cambió

**Nuevo — `src/live-phone-executor.js` (el ejecutor real):**
- `createLivePhoneExecutor(...).executeSealedSend(sobre)`: UN acto, un
  proceso, una función — (1) re-verifica el candado en el instante
  (existe, `acquired`, attempt_id y executor_id exactos contra el
  sobre); (2) CONSUME el permiso en el almacén firmado
  (`consumeDispatchPermit`: reclamo atómico por rename; firma HMAC,
  atadura y TTL validados sobre el registro genuino en ese instante);
  (3) solo tras el consumo invoca el disparo. Sin permiso válido NO
  hay disparo y el rechazo queda escrito como constancia en
  `executor/rejections/` (motivo exacto, vínculo y hora).
- `createBridgeRendezvousFire(...)`: el paso de disparo contra el
  puente real. La petición de disparo se crea SOLO después del
  consumo, dentro del mismo acto (`executor/requests/<id>.json`, id
  aleatorio de un solo uso; el resultado debe ecoarlo). No es una
  autorización: nace cuando el permiso ya murió, no sirve a ningún
  otro acto y sin un consumo fresco y genuino no existe. Timeout del
  puente → desenlace ambiguo `phone_unconfirmed`, jamás reintentado.
- Diferencia expresa con el traspaso eliminado en la ronda 3: allí la
  autorización se consumía ANTES de la instrucción y el ejecutor
  físico no validaba nada; aquí el orden es el inverso — validar y
  consumir ocurre dentro del acto del ejecutor real, inmediatamente
  antes del disparo, y la petición al puente es un efecto posterior
  al consumo.

**Cableado live (tras la bandera `WATCHER_LIVE_ENABLED=true`):**
- `tools/device-consumer.js fire --live` y `tools/phone-sender.js
  send --live` usan el ejecutor real. El error `live_bridge_not_wired`
  de la ronda 4 ya no existe. El modo test conserva intactos el
  consumidor de la ronda 4 y el puente bloqueante.
- Guarda nueva también en live: la raíz real del vigilante se rechaza
  (`qa_records_protected`) — los registros QA …d01/…d02 no se tocan en
  ningún modo.

**Demostración:** `tools/demo-live-executor-race.js` (siembra en cola
desechable fuera del repo y lanza dos actos reales concurrentes +
replay; destino solo desde el entorno, fallo cerrado sin él).

**Documentación:** README y STATUS con la sección de la ronda 5;
manual de la app (How It Works §31) actualizado en el mismo despliegue.

## Demostración con el ejecutor REAL — resultado

Log completo sanitizado: `logs/demo-live-executor-ronda5-2026-12-02.log`.

- Línea base: `message.search` en el S26 por el texto de la demo → 0.
- Carrera (dos procesos reales de la herramienta del consumidor, a la
  vez, MISMO sobre sellado y MISMO permiso):
  - Acto A: consumió el permiso, creó la única petición de disparo y
    el puente real ejecutó `message.send` → Android confirmó el
    envío. Desenlace registrado: `phone_accepted` (aceptación del
    teléfono; la entrega de carrier NO se afirma).
  - Acto B: **rechazado EN el ejecutor** — `permit_already_consumed`,
    exit 3, sin crear petición de disparo.
  - Peticiones de disparo creadas: **exactamente 1**.
- Replay con el mismo sobre: rechazado (`permit_already_consumed`),
  sin peticiones nuevas. Constancias de ambos rechazos en
  `executor/rejections/`; permisos vivos al cierre: 0.
- **Evidencia del lado del dispositivo:** `message.search` posterior
  en el S26 → `returnedCount=1`: exactamente UN SMS saliente con el
  texto de la ronda 5, al número de prueba, 2026-12-02 18:12:24 EST
  (`content://sms/180`).

## Pruebas — 86/86 verdes

76 previas intactas + 10 nuevas (`tests/live-executor.test.js`):
camino feliz del ejecutor (consume y dispara una vez) · CARRERA de
dos actos contra el mismo permiso (un disparo, un rechazo con
constancia) · replay · nonce forjado · atadura/candado cruzado · TTL
vencido comprobado en el ejecutor · candado cerrado entre acuñar y
disparar (no consume, no dispara) · puente de encuentro real
(petición con la invocación exacta, resultado con eco de id) ·
timeout ambiguo del puente · cableado live de ambas herramientas.

## CI sobre el head exacto

Head `b67df11b`: GitHub Actions, job **copiloto-watcher — npm test**
en verde en AMBAS suites del commit — run de push `46992693426`
(check `143863686650`, success) y run del PR (synchronize)
`46992702254` (check `143863718432`, success). El workflow entró en su
día por la cuenta del dueño (la App no tiene permiso `workflows`):
esta ronda no dependió de ningún permiso nuevo.

## Disparos reales de la ronda — declaración explícita

**UNO (1)** disparo real en total: el SMS QA de la demostración, al
número de prueba del propio Miguel (***8109), indispensable para
demostrar el ejecutor real sin simulación, dentro del máximo
autorizado para esta ronda. A clientes: **cero**. Mr. Shah: jamás.
Hook `gateway-inbox-watch`: **no reactivado**. Registros …d01/…d02:
**intactos**. Sin merge, sin producción, sin migraciones. La pausa de
envíos sigue vigente hasta la firma de ChatGPT sobre esta entrega.

— **Bruno**, dueño del vigilante · 2026-12-02
