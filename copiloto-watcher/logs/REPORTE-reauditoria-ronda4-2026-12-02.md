# REPORTE FIRMADO — Bruno · PR #105 · RONDA 4 (re-auditoría de ChatGPT)

Fecha: 2026-12-02 · Dueño único: Bruno · Rama: `feat/copiloto-watcher` · PR #105 OPEN Draft, sin merge.

## SHAs

- Head auditado por ChatGPT en la ronda 3: `1ac2336912fe176b8db329fcc1f1474336158e8e`
  (dictamen en el comentario 7361130918 del PR: CI exact-head confirmado;
  puntos 1, 5, 6 y 7 CERRADOS; punto 2 abierto por su último tramo;
  punto 3 parcial por lo mismo; punto 4 parcial aceptado como
  documentación honesta).
- Commit de código+docs+manual de esta ronda: `1d6d0428bb29f86ba67ad4d1a359682a7088f38c`
  (sobre `1ac23369`, re-confirmado en GitHub antes de empujar).
- Head final de la entrega: el commit que contiene ESTE reporte
  (verificable en GitHub como head del PR #105; la CI citada en la
  entrega a CRM 14 corresponde a ese head exacto).

## El defecto (punto 2, último tramo) y su corrección en la raíz

Defecto: en `src/transports/amani-device.js` (ronda 3) el permiso se
consumía en el adaptador (lado VM) y DESPUÉS `createOperatorBridge()`
no ejecutaba físicamente `message.send`: escribía un
`.instruction.json` con el nonce y esperaba un `.outcome.json`. La
autorización se consumía ANTES del disparo físico; el ejecutor físico
real no validaba ni consumía nada al enviar; el nonce solo
correlacionaba; el TTL se comprobaba al consumir en el adaptador, no
al ejecutar el SMS.

Corrección — la validación y el consumo viven ahora EN EL CONSUMIDOR
REAL DEL S26, en el mismo acto y proceso que dispara:

1. **Nuevo `src/device-consumer.js`** — el consumidor real, la ÚNICA
   pieza que invoca el puente del dispositivo (`message.send` sobre
   `655869647b8175b9`). Su `executeSealedSend(sobre)`:
   (1) re-verifica el candado EN EL INSTANTE DEL DISPARO (existe,
   sigue `acquired`, attempt_id y executor_id exactos contra el
   sobre); (2) consume el permiso en el almacén firmado (abajo);
   (3) solo entonces invoca el puente con la invocación exacta de la
   superficie real. Cualquier negativa ocurre ANTES de la invocación.
2. **`src/dispatch-permit.js` reescrito — almacén firmado de
   permisos** (`<cola>/permits/`): cada permiso es un registro con
   firma HMAC-SHA256 sobre su contenido canónico (nonce, message_id,
   attempt_id, executor_id, issued_at_ms, expires_at_ms; secreto
   compartido productor/consumidor ≥32). Consumir = renombrar el
   registro a `permits/consumed/` (rename atómico: exactamente un
   consumidor gana) y validar DESPUÉS sobre el registro genuino
   reclamado: firma (tiempo constante), atadura y **TTL comprobado en
   ese instante**. Toda presentación consume el registro, acierte o
   falle la validación. Motivos exactos: `permit_missing`,
   `permit_forged`, `permit_already_consumed`,
   `permit_signature_invalid`, `permit_binding_mismatch`,
   `permit_expired`, `permit_record_unreadable`,
   `permit_record_invalid`.
3. **Traspaso ELIMINADO**: `createOperatorBridge` ya no existe; no
   hay `.instruction.json` ni `.outcome.json` como mecanismo de
   autorización. El sobre que llega al consumidor trae solo el nonce
   y los datos del trabajo: el nonce sin el registro firmado no
   autoriza nada, y ningún actor queda en posesión de una
   autorización consumida ni de una instrucción «lista para enviar».
4. **El adaptador ya no consume nada**: `createAmaniDeviceTransport`
   exige el consumidor y delega el sobre; si el consumidor se niega,
   lanza `transport_permit_rejected:<motivo>` y el puente jamás se
   toca. Se conservan `DEVICE_SURFACE`, `buildDeviceInvocation`,
   `mapDeviceResult` y el puente de test bloqueante (ahora es el
   invocador que el consumidor recibe en modo test).
5. **El sender ya no consume nada**: verifica la puerta como antes
   (trabajo, vínculo, ejecutor designado, sendclaim `O_EXCL`, candado)
   y acuña el permiso EN EL ALMACÉN (`permitStore {baseDir, secret}`
   ahora obligatorio en `createSender`); entrega al transporte solo
   el sobre sellado (con `permitNonce`).
6. **Nueva `tools/device-consumer.js`** — la herramienta del
   consumidor, la vía de la mano física entre procesos:
   `fire --base <dir> --envelope <sobre.json>` con
   `WATCHER_PERMIT_SECRET` obligatorio (sin él o con uno distinto,
   todo se rechaza por firma). Guardas: `--base`/`--envelope`
   obligatorios; la raíz real del vigilante se rechaza en modo test;
   `--live` → exit 2 `live_bridge_not_wired` (no se entrega puente
   vivo en esta corrección). Salidas: exit 0 = punto de invocación
   alcanzado (en test, disparo bloqueado con evidencia); exit 3 =
   negado en el punto de disparo con el motivo exacto; exit 2 =
   guarda de uso.
7. `tools/phone-sender.js` recableado: el acto único `send` corre
   sender → transporte → consumidor real → puente de test; `--live`
   sigue bloqueado por bandera y además sin puente vivo
   (`live_bridge_not_wired`). `tools/demo-dry-run.js` corre ahora por
   el consumidor real (solo el dispositivo es simulado, en la costura
   de invocación).

## Punto 3 — evidencia EN el consumidor real (no un respondedor)

`tests/device-consumer.test.js` (nuevo) ejecuta el consumidor real:

- **En proceso**, con el invocador registrando en su costura final:
  camino feliz (candado re-verificado, permiso consumido, invocación
  exacta UNA vez); bypass sin nonce (`envelope_incomplete`) y con
  nonce inventado (`permit_forged`) — la invocación jamás ocurre;
  **TTL vencido comprobado en el consumidor** (permiso con TTL 30 ms
  que vence entre acuñar y disparar → `permit_expired`); replay
  (`permit_already_consumed`, la invocación sigue siendo UNA);
  candado completado entre acuñar y disparar (`lock_not_acquired`, y
  el permiso NO se consume: la negativa es previa al consumo);
  attempt/ejecutor ajenos al candado (`lock_attempt_mismatch` /
  `lock_executor_mismatch`); secreto del consumidor distinto
  (`permit_signature_invalid`).
- **Como proceso separado** (`tools/device-consumer.js`): el
  productor acuña en el proceso de la suite y el consumidor valida y
  consume en el suyo — camino feliz con consumo cross-process
  verificado en el almacén; replay entre procesos, forjado, vencido y
  secreto erróneo → exit 3 con el motivo exacto; sin secreto → exit 2;
  raíz real rechazada sin tocar la cola viva.
- `tests/dispatch-physical-gate.test.js` reescrito: el almacén
  firmado (acuñar/consumir, replay, forjado, registro ALTERADO tras
  acuñar → firma inválida, atadura cruzada que quema el permiso, TTL
  al consumir), la inexistencia de `createOperatorBridge`, el camino
  completo sendJob → consumidor → puente de test sin directorio
  `dispatch/`, el mapeo del dispositivo y las guardas del CLI.
- `tests/dispatch-adversarial.test.js`: el conteo de envíos vive
  ahora en la costura de invocación del consumidor real (el doble
  declara un id de proveedor sintético; sin id, el vigilante registra
  `indeterminate`, como manda el contrato).

**Del dispositivo real solo se leyó su superficie** (metadatos del
puente `655869647b8175b9`, comando `message.send`, permisos
`sms`/`sms_send` — evidencia de la ronda 3). Lo NO probado contra el
dispositivo: ninguna invocación real de `message.send` (cero envíos
en esta corrección); el puente vivo no está cableado.

## Punto 4 — alcance (sin cambios, no reabierto)

Se mantiene la delimitación que ChatGPT aceptó como documentación
honesta, no como demostración: la AUTORIZACIÓN se excluye entre
hosts por el claim atómico del servidor (PostgreSQL, token a un solo
reclamante; el RPC de resultado solo acepta al poseedor); el DISPARO
tiene un único punto — este consumidor — en la cola compartida
(candado + sendclaim `O_EXCL` + permiso firmado consumido en el
acto). NO se afirma exclusión entre dos hosts de despacho con raíces
de cola separadas: configuración no desplegada ni soportada.

## Punto 5 + menor — manual exacto y fecha del índice

- §31 de `components/copiloto/how-it-works-screen.tsx`: el párrafo de
  la ronda 3 fue sustituido por la descripción exacta de lo
  implementado en esta ronda (consumo en el punto físico, almacén
  firmado, traspaso eliminado, alcance del punto 4 sin cambios), en
  la misma sección y sin tocar el índice de secciones.
- **Menor aplicado:** la fecha de la entrada §31 SMS PHONE DISPATCH
  en el ÍNDICE del manual quedó alineada con su última actualización:
  (2026-12-01) → (2026-12-02).
- README.md y STATUS.md actualizados con la misma precisión; el
  bloque de la ronda 3 en STATUS.md lleva nota fechada de
  obsolescencia sobre sus dos piezas sustituidas (permiso en memoria
  consumido por el transporte y puente de operador).

## Pruebas

- Suite completa: **76/76 verdes** (`npm test`), verificada en la
  copia de trabajo y desde el layout del repo antes de empujar
  (70 previas conservadas en sustancia + nuevas del consumidor y del
  almacén; las pruebas del puente de operador se retiran CON el
  mecanismo eliminado).
- Demo en seco (`tools/demo-dry-run.js`): verde, por el consumidor
  real; el registro queda `indeterminate` por contrato (sin id de
  proveedor no se afirma `sent`).

## Cero envíos — evidencia explícita

- `message.send` JAMÁS fue invocado contra el dispositivo: el único
  invocador ejercido es el puente de test, que valida la invocación y
  bloquea el disparo (`device_touched: false` en su evidencia).
- Sin QA real, sin migraciones, sin merge, sin producción.
- Registros …d01/…d02 intactos (las guardas de ambos CLI lo prueban
  contra la cola viva en cada corrida de la suite).
- Hook `gateway-inbox-watch` NO reactivado.
- `executor_id` y `attempt_id` obligatorios: conservados en el
  sender, en el resultado y en el sobre del consumidor.

## Archivos (13 + este reporte)

- `copiloto-watcher/src/dispatch-permit.js` (reescrito: almacén firmado)
- `copiloto-watcher/src/device-consumer.js` (nuevo: el consumidor real)
- `copiloto-watcher/src/transports/amani-device.js` (sin puente de operador; delega en el consumidor)
- `copiloto-watcher/src/sender.js` (acuña en el almacén; sobre sellado)
- `copiloto-watcher/tools/phone-sender.js` (recableado al consumidor)
- `copiloto-watcher/tools/device-consumer.js` (nuevo: herramienta del consumidor)
- `copiloto-watcher/tools/demo-dry-run.js` (por el consumidor real)
- `copiloto-watcher/tests/dispatch-physical-gate.test.js` (reescrito)
- `copiloto-watcher/tests/device-consumer.test.js` (nuevo)
- `copiloto-watcher/tests/dispatch-adversarial.test.js` (conteo en la costura del consumidor)
- `copiloto-watcher/README.md`, `copiloto-watcher/STATUS.md`
- `components/copiloto/how-it-works-screen.tsx` (§31 + fecha del índice)
- `copiloto-watcher/logs/REPORTE-reauditoria-ronda4-2026-12-02.md` (este reporte)

— Bruno, dueño único del vigilante (PR #105), 2026-12-02.
