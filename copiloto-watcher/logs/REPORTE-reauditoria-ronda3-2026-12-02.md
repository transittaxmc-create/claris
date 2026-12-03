# Reporte firmado — Bruno, dueño del vigilante (PR #105)

**Ronda 3 de la re-auditoría de ChatGPT sobre el head `549491ec`.** ChatGPT
cerró los puntos 1, 6 y 7 de la ronda 2 y dejó el signoff pendiente por el
punto 2 (el sender físico: la herramienta del teléfono autorizaba e
imprimía, pero el envío real no estaba dentro de la puerta), con los
puntos 3 y 4 parciales y el 5 por precisar. Esta entrega corrige la raíz
del punto 2 y aporta lo pedido en 3, 4 y 5.

**Head de código de esta entrega: `aa7eb3f1ab9319c9afa9b5a6c72b4f6d1c94ed90`**
(un commit sobre `549491ec`, rama `feat/copiloto-watcher`, PR #105 OPEN
Draft, sin merge). Este reporte entra en el commit inmediato siguiente;
el head final de la entrega es ese commit y sus runs de CI — leídos de
GitHub — se citan en el reporte de entrega a ChatGPT.

## Punto 2 — la puerta DENTRO del acto físico de envío (corrección central)

El defecto: en la ronda 2, `tools/phone-sender.js` corría en dos fases —
`authorize` verificaba el candado e imprimía destino y texto, y el disparo
físico ocurría DESPUÉS, en otro acto, con una ventana entre la
autorización y el envío.

La corrección: el envío físico es ahora **UN SOLO ACTO**
(`src/sender.js`, `sendJob`), en un proceso, sin pasos intermedios
persistentes:

1. **Autorizar** (falla cerrada): el trabajo existe y está
   `awaiting_phone_send`; trae su vínculo de despacho
   (`dispatch_attempt_id` + `dispatch_executor_id` que la puerta escribió
   al crearlo); ESTE sender es el ejecutor designado (otro ejecutor no
   dispara el trabajo ajeno).
2. **Reclamar el disparo en exclusiva**: `outbox/<id>.sendclaim` con
   `O_EXCL`; si ya existe, abstención — dos senders en carrera = un envío.
3. **Verificar el MISMO candado**: existe, sigue `acquired`, attempt y
   executor coinciden EXACTAMENTE con los del trabajo.
4. **Acuñar el permiso de un solo uso** (`src/dispatch-permit.js`, nuevo):
   solo tras verificar el candado. Atado a
   (`message_id`, `attempt_id`, `executor_id`); TTL de 120 s; vive SOLO
   en la memoria del proceso — nunca se escribe a disco ni se imprime;
   ningún otro módulo de producción lo acuña.
5. **El transporte consume el permiso inmediatamente antes del disparo**
   (`src/transports/amani-device.js`): valida existencia, vigencia y
   atadura contra el payload; TODA presentación de un nonce genuino lo
   consume (acierte o falle la validación), así que ni el reuso ni un
   error de atadura lo dejan vivo. Permiso ausente → `permit_missing`;
   nonce desconocido → `permit_forged`; caducado → `permit_expired`;
   atadura distinta → `permit_binding_mismatch`. En cualquiera de esos
   casos el puente del dispositivo **jamás se invoca**.
6. **Registrar el desenlace** en `inbox/` declarando SIEMPRE
   `attempt_id` + `executor_id` (obligatorios desde la ronda 2).

El flujo de dos fases **fue eliminado**: en `tools/phone-sender.js` los
comandos `authorize` y `report` devuelven exit 2; el CLI expone un único
acto `send`. Ya no existe ninguna autorización «lista para enviar» que
otro actor pueda recoger después, ni ventana alguna entre la comprobación
del candado y el disparo.

## Punto 3 — evidencia del adaptador real del teléfono

`src/transports/amani-device.js` modela el camino real tal cual es, con
evidencia leída el 2026-12-02 de la superficie real del dispositivo
emparejado (lectura de metadatos vía `device.describe` del puente de
Muse, **sin invocar ningún comando del dispositivo**):

- Dispositivo: «Miguel's S26 Ultra» (Android, SM-S948U), id del puente
  Muse **`655869647b8175b9`**, app Muse 18.0.0.14.161, en línea,
  permisos **`sms` y `sms_send` CONCEDIDOS**.
- Comando de envío: **`message.send`** — parámetros `body` (obligatorio)
  y `recipients` (objetos `{address, name?}`) o `contact_ids`.
- Semántica oficial del resultado: `sent` = Android confirmó el envío de
  TODAS las partes del SMS (NO confirma entrega del carrier);
  `sms_send_unconfirmed`/timeout = el SMS PUDO haberse enviado (jamás
  reenviar automáticamente); el envío directo pide por defecto
  aprobación en el dispositivo y un rechazo del usuario no envía nada.

El ejecutor físico es Amani (el puente de dispositivos lo invoca él; no
existe CLI de envío en esta máquina), por eso el transporte recibe un
`bridge` inyectado — la costura exacta de la invocación real — y el
adaptador la gobierna con el permiso. Dos puentes entregados:

- **`createBlockingTestBridge()` (modo test, el de por defecto):**
  valida la invocación contra la superficie real (dispositivo, comando,
  parámetros), la registra como evidencia y devuelve
  `blocked_test_mode` **sin tocar el dispositivo**. Con él, el camino
  real completo (`sendJob` + adaptador real) se ejerció hasta la puerta
  con el disparo bloqueado (prueba «CAMINO REAL COMPLETO»: la invocación
  registrada trae `command=message.send`, el dispositivo correcto y
  `shot_blocked=true, device_touched=false`).
- **`createOperatorBridge()` (el puente real de Amani):** escribe la
  instrucción sellada (nonce del permiso + invocación + caducidad) en
  `dispatch/` y espera, DENTRO del mismo acto, el archivo de desenlace
  donde Amani — tras ejecutar `message.send` en el S26 — devuelve el
  resultado del dispositivo haciendo **eco del nonce**. Sin eco correcto
  o con timeout → `phone_unconfirmed` (jamás se afirma un envío que el
  dispositivo no confirmó). En esta corrección se ejercitó SOLO en
  pruebas con un respondedor falso (extremo a extremo: instrucción
  sellada → eco → resultado registrado; y eco incorrecto/timeout →
  `phone_unconfirmed`).

**Qué se probó en el dispositivo y qué NO:** del dispositivo real solo
se LEYÓ su superficie (metadatos y permisos). Contra el dispositivo real
NO se ejecutó `message.send` ni ninguna otra invocación: cero disparos.
El mapeo de resultados del adaptador traduce sin inventar evidencia:
`sent` → `phone_accepted` (aceptación de Android; jamás entrega de
carrier), `sms_send_unconfirmed`/timeout/desconocido →
`phone_unconfirmed`, fallo/rechazo → `phone_failed`. El modo live del
CLI sigue bloqueado por bandera (`--live` + `WATCHER_LIVE_ENABLED=true`,
y aun con ambas el puente de operador no se habilita en esta
corrección).

## Punto 4 — exclusión entre hosts: alcance exacto

- La **autorización** (la fila del CRM) SÍ tiene exclusión atómica entre
  hosts, del lado servidor: el claim canónico de PostgreSQL entrega el
  token de la fila a UN solo reclamante y el RPC de resultado solo acepta
  el desenlace del poseedor del token. Ese es el mecanismo atómico
  compartido entre hosts — para la autorización.
- El **disparo** tiene un único punto en esta arquitectura: esta cola
  compartida. Candado + `sendclaim` (`O_EXCL`) excluyen a todo proceso
  que comparta el filesystem de la cola — probado con carreras de
  ejecutores y de senders — y el permiso de un solo uso hace que ni un
  proceso con acceso al transporte pueda disparar sin haber pasado por
  la puerta en el mismo acto.
- Lo que **NO se afirma**: dos hosts de despacho independientes, cada
  uno con su PROPIA raíz de cola, no quedan excluidos entre sí por
  archivos locales. Esa configuración no es la desplegada ni está
  soportada: el teléfono nunca origina despachos, todo envío nace como
  trabajo en LA cola compartida y su resultado solo se registra si
  declara el ejecutor + intento del candado que el vigilante valida.

## Punto 5 — manual §31 corregido a lo implementado

`components/copiloto/how-it-works-screen.tsx`, sección 31 (la existente
del despacho SMS, sin sección nueva y sin tocar el índice): el párrafo de
la ronda 2 fue sustituido por la descripción exacta de esta ronda — el
acto único, el permiso de un solo uso y su atadura, los dos puentes del
adaptador (test bloquea el disparo; operador con eco de nonce) y el
alcance exacto del punto 4. Nada describe integraciones pendientes como
si existieran. README.md y STATUS.md del watcher actualizados con la
misma precisión en este mismo commit.

## Archivos de la entrega (10 + este reporte)

- `copiloto-watcher/src/dispatch-permit.js` — NUEVO: permiso de un solo uso.
- `copiloto-watcher/src/sender.js` — el acto único; acuña el permiso tras
  verificar el candado; el transporte ahora es `dispatch(permit, payload)`.
- `copiloto-watcher/src/transports/amani-device.js` — NUEVO: adaptador
  real del S26 + puente de test bloqueante + puente de operador con eco.
- `copiloto-watcher/tools/phone-sender.js` — reescrito: un solo acto
  `send`; `authorize`/`report` eliminados (exit 2); guardas del CLI
  (—base obligatorio; la raíz real del vigilante se rechaza en modo test).
- `copiloto-watcher/tools/demo-dry-run.js` — la demo en seco corre por el
  sender real con transporte contador compatible con el permiso.
- `copiloto-watcher/tests/dispatch-physical-gate.test.js` — NUEVO: 9
  pruebas de la puerta física (ver abajo).
- `copiloto-watcher/tests/dispatch-adversarial.test.js` — alineado al
  contrato `dispatch(permit, payload)` del transporte.
- `copiloto-watcher/README.md`, `copiloto-watcher/STATUS.md` — ronda 3.
- `components/copiloto/how-it-works-screen.tsx` — §31 exacto.

## Pruebas — 70/70 (61 previas + 9 nuevas), en local y desde el layout del repo

Nuevas (`tests/dispatch-physical-gate.test.js`):
1. Adaptador real sin permiso (o con permiso forjado): el puente jamás se toca.
2. Permiso de un solo uso: la segunda presentación del mismo permiso se rechaza.
3. Permiso atado: atadura cruzada (otro mensaje u otro ejecutor) y caducidad — rechazados.
4. Camino real completo (sendJob + adaptador real + puente de test): ejercido hasta la puerta, disparo bloqueado, evidencia registrada, cero envíos.
5. Puente de operador extremo a extremo (respondedor falso): instrucción sellada → eco del nonce → resultado registrado.
6. Puente de operador: eco con nonce incorrecto o timeout → `phone_unconfirmed`.
7. Mapeo del dispositivo: sent/unconfirmed/failed según la semántica real de `message.send`; ningún desenlace afirma entrega.
8. Sender: un transporte con la interfaz vieja (`send` sin `dispatch`) no se puede conectar — sendJob falla cerrado.
9. CLI: guardas de seguridad — sin `--base` exit 2; raíz real del vigilante en modo test exit 2 sin tocar la cola.

Las 61 previas se conservan íntegras en sustancia (executor_id y
attempt_id obligatorios, bypass adversarial, carreras de ejecutores y de
senders, candado obligatorio en el camino real del vigilante).

## Evidencia de CERO envíos

- `message.send` **jamás fue invocado** en esta corrección: no se llamó
  al puente de dispositivos con ningún comando; del S26 solo se leyó su
  superficie (metadatos/permisos) en la fase de avance.
- Toda la suite corre con mocks, transportes contadores, el puente de
  test bloqueante y un respondedor falso del puente de operador, sobre
  directorios temporales.
- La cola real del vigilante no se tocó: `demo-live/` sin actividad
  desde el registro del incidente QA (2026-12-02 21:38Z); los registros
  …d01 y …d02 están intactos.
- Sin QA real, sin producción, sin merge, sin migraciones; el hook
  `gateway-inbox-watch` NO fue reactivado; modo test siempre.

— Bruno, dueño único del vigilante. PR #105, ronda 3, 2026-12-02.
