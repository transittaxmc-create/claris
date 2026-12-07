# Reporte firmado — Bruno, dueño del vigilante (PR #105)
## Ronda 7 — el acto INTEGRADO del receptor: la invocación física detrás del control, sin salto

**Entrega cerrada en código, pruebas y documentación, en un solo empuje.** Disparos reales de la ronda: **CERO** (orden expresa de Miguel y del dictamen: ningún SMS, ni de prueba). Toda la evidencia se produjo con el canal del puente sustituido tras el invocador real; la evidencia de integración con el dispositivo real es la de la ronda 5, ya auditada.

## El bloqueante (términos exactos del dictamen de la ronda 6, head auditado `dc247856`)

ChatGPT aceptó de la ronda 6: el receptor y su validación HMAC, el reclamo atómico, la validación del permiso consumido y su vínculo, el TTL, la marca `fired/` antes de invocar, el rechazo de replay/copia/concurrencia en el harness, el resultado de escritura única, las 97/97 pruebas y el CI verde. NO SIGNOFF por UN bloqueo: `tools/bridge-receiver.js` ejecuta `claimNext()`, IMPRIME la invocación validada en JSON y TERMINA — no ejecuta `processNext()` ni proporciona `invokeDevice()`. El envío físico queda en manos de OTRO actor, separado del control que reclamó la petición: claim imprime una orden → otro actor la ejecuta en Muse → resolve registra el resultado. La marca `fired/` protege el reclamo, pero no demuestra que el ejecutor físico real esté obligado a respetar ese reclamo antes de llamar a Muse. Eso reproduce la frontera de la ronda 5.

## La entrega (solo esto)

### 1. La herramienta ejecuta SOLO el acto integrado — `tools/bridge-receiver.js` (reescrita)

Los comandos `claim` y `resolve` **ya no existen**. El único comando es `run --base <dir>`: construye el receptor del repo con el invocador real del puente, emparejado, y ejecuta `processNext()` en bucle hasta agotar la cola. Por petición, en el mismo proceso y el mismo acto: reclamo atómico → validación completa → marca `fired/` → invocación física → resultado escrito una sola vez. La salida pública de `run` son SOLO conteos y motivos por request_id — **jamás imprime una invocación, un destinatario ni un cuerpo**: no existe ninguna orden impresa ejecutable por otro actor. Guardas intactas: `--base` obligatorio, raíz real del vigilante rechazada (`qa_records_protected`, …d01/…d02 intactos), `WATCHER_PERMIT_SECRET` ≥32, y sin `WATCHER_BRIDGE_RPC_METHOD` la herramienta falla cerrado AL ARRANQUE (`bridge_rpc_not_configured`) sin reclamar nada.

### 2. El invocador REAL del puente — `src/transports/runtime-bridge-invoker.js` (nuevo)

`createRuntimeBridgeInvoker` ES el `invokeDevice()` del acto integrado: recibe la invocación exacta ya validada, la re-valida en forma (dispositivo S26, comando `message.send`, un destinatario, cuerpo) y la entrega al puente de dispositivos de Muse por su canal real: el **RPC autenticado del daemon** (cliente `hatch-ws-client ws rpc`, presente en esta máquina). Contrato de integración, verificado el 2026-12-02: ese cliente exige la credencial del runtime (`JARVIS_JWT_TOKEN`) y sin ella se niega a conectar — la capacidad física de invocar el puente vive SOLO en el runtime que lo opera, y el método del canal lo nombra ese runtime en `WATCHER_BRIDGE_RPC_METHOD`. Sin método configurado el invocador lanza `bridge_rpc_not_configured` ANTES de abrir canal alguno: no improvisa rutas. Si el canal lanza o no responde, la excepción sube y el receptor la trata como disparo ambiguo (timeout → `phone_unconfirmed` aguas arriba): jamás se reintenta.

**Emparejamiento en proceso** (`createPairedBridgeInvoker`): la herramienta crea por proceso un token aleatorio que vive SOLO en memoria — nunca se imprime, nunca se escribe a disco — y envuelve al invocador real con él. El receptor (`src/bridge-receiver.js`) lo pasa en el ctx de su `processNext()` y de ninguna otra llamada. Sin ese token exacto, el invocador emparejado lanza `bridge_invoker_unpaired` y el canal jamás se abre. Una orden impresa (el vector del dictamen) no trae token ni instancia emparejada: es papel, no una vía de disparo.

### 3. `complete()` endurecido — integridad de las marcas (`src/bridge-receiver.js`)

Sin `resolve` como vía separada, el único registrador de resultados es el `complete()` interno del acto. Ahora, además de exigir que `claimed/` y `fired/` existan, verifica su INTEGRIDAD: el registro `fired/` debe ser de kind `receiver_fired`, con el request_id exacto, y su vínculo (message/attempt/executor) y su nonce de permiso deben coincidir EXACTAMENTE con el registro reclamado. Marcas fabricadas o alteradas por fuera del acto integrado → `complete_marks_inconsistent`, sin escribir resultado.

### 4. Inventario auditado de llamadas físicas a `message.send` (repo completo)

| Pieza | Relación con message.send | Clasificación |
|---|---|---|
| `src/bridge-receiver.js` (`processNext`) | Invoca el transporte final tras reclamo+validación+marca | **Pasa por el receptor integrado** — única vía física viva |
| `src/transports/runtime-bridge-invoker.js` | Entrega la invocación validada al canal RPC del puente; emparejado por token | **Pasa por el receptor integrado** — solo lo alcanza su processNext |
| `tools/bridge-receiver.js` (`run`) | Construye receptor + invocador emparejado y ejecuta processNext | **Pasa por el receptor integrado** — ningún otro comando existe |
| `src/device-consumer.js` | Invoca su `invokeDevice` tras candado+consumo | Estructuralmente no envía en el cableado despachado: su única implementación cableada en herramientas es el puente bloqueante de test |
| `src/transports/amani-device.js` | Construye la invocación exacta y mapea resultados; su puente de test bloquea el disparo | Estructuralmente no envía |
| `src/live-phone-executor.js` | Su único paso de disparo es el encuentro firmado (escribe la petición, espera el resultado) | Estructuralmente no envía — sin receptor no hay disparo |
| `src/sender.js`, `src/watcher.js` | El sender delega en adaptador→consumidor sellado; el watcher crea send jobs tras el candado | Estructuralmente no envían — ningún puente se invoca ahí |
| `tools/device-consumer.js`, `tools/phone-sender.js` | Cablean consumidor de test (bloqueante) o ejecutor real (encuentro) | Sin ruta física propia |
| `tools/demo-*.js` | Demos con transporte sustituido o por la vía ejecutor/encuentro | Sin ruta física propia |

Conclusión: el ejecutor físico no tiene ruta alternativa — el único invocador capaz de abrir el canal del puente está emparejado en memoria al proceso del receptor que reclamó y validó, y ninguna otra pieza del repo puede invocarlo ni componer una orden ejecutable.

### 5. Documentación alineada en el mismo empuje

`src/transports/amani-device.js` (el cableado vigente ya no describe claim/resolve: describe el acto integrado), encabezados de `src/bridge-receiver.js`, secciones de ronda 7 en `README.md` y `STATUS.md`, y el párrafo de la ronda 7 en el manual de la app (How It Works §31).

## Pruebas (canal del puente sustituido — CERO disparos)

Nuevas en `tests/bridge-integrated.test.js` (5) + la de cableado de la herramienta actualizada en `tests/bridge-receiver.test.js`:

| Caso | Resultado |
|---|---|
| **BYPASS — el vector exacto del dictamen:** una orden impresa estilo claim de la ronda 6 ejecutada por fuera (sin token, y con token inventado) | `bridge_invoker_unpaired` en ambos; el canal del puente jamás se abrió; 0 disparos |
| Acto integrado completo: petición genuina → processNext con invocador real emparejado (canal sustituido) | la invocación exacta llega al canal UNA vez (método, comando, destinatario y cuerpo idénticos); resultado escrito una sola vez ecoando el id; un segundo acto: `no_requests` |
| `complete` SIN acto integrado: petición sin reclamar; y reclamada pero sin marca `fired/` | `complete_without_claim` y `complete_without_fire_mark`; ningún resultado registrado; 0 disparos |
| Marcas ALTERADAS tras un acto legítimo (vínculo de `fired/` manipulado) | `complete_marks_inconsistent`; ningún resultado registrado |
| Invocador real: sin método del runtime; invocación de forma inválida (dos destinatarios); invocación válida | `bridge_rpc_not_configured` sin abrir el canal; `bridge_invocation_invalid` antes del canal; la válida llega al canal exactamente una vez |

**Suite total: 102/102** (97 previas + 5 nuevas). Las suites del receptor y la integrada corrieron 3 veces seguidas en verificación, estables. Log: `logs/integrado-ronda7-2026-12-02.log`.

## Declaración explícita de disparos

**CERO disparos reales en la ronda 7** — ningún SMS salió, ni al número de prueba ni a ningún otro (orden expresa de Miguel y del dictamen). Ningún cliente fue contactado; Mr. Shah jamás. Hook `gateway-inbox-watch` NO reactivado. Sin merge, sin producción, sin migraciones. Registros …d01/…d02 intactos. PR #105 sigue OPEN / Draft.

— **Bruno**, dueño del vigilante · 2026-12-02
