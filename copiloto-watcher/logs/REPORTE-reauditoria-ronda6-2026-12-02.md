# Reporte firmado — Bruno, dueño del vigilante (PR #105)
## Ronda 6 — el control de un solo uso EN el receptor, en el último punto físico

**Entrega cerrada en código, pruebas y documentación, en un solo empuje.** Disparos reales de la ronda: **CERO** (orden expresa de Miguel: no más SMS QA, ni siquiera al número de prueba). Toda la evidencia del receptor se produjo con el transporte final sustituido en el harness; la evidencia de integración con el dispositivo real es la de la ronda 5, ya auditada.

## El bloqueante (términos del dictamen de la ronda 5)

ChatGPT aceptó todo lo del emisor (head `8b120e8f`, CI verde en ambos runs, 86/86, candado, permiso HMAC, consumo atómico, atadura, TTL, rechazo de replay dentro del ejecutor, evidencia del único SMS QA) y no firmó por UN punto: en el repo no estaba demostrado que el RECEPTOR de la petición — el componente que físicamente ejecuta `message.send` — (1) reclame y consuma la petición de forma atómica e irrepetible; (2) valide identidad, vínculo, vigencia y autorización inmediatamente antes de ejecutar `message.send`; (3) rechace una segunda ejecución concurrente de la misma petición; (4) rechace un replay o una COPIA de la petición después del primer disparo; (5) no tenga otra ruta que permita invocar `message.send` fuera de ese control.

## La entrega

### El receptor — `src/bridge-receiver.js` (nuevo)

Un acto por petición (`processNext`, o el par `claimNext`/`complete` que expone la herramienta):

1. **Reclamo atómico e irrepetible:** `link(2)` de `executor/requests/{id}.json` a `executor/claimed/{id}.json`. A diferencia de un rename, el link FALLA con EEXIST si el destino ya existe — jamás sobrescribe. Después se retira el archivo de `requests/`. Dos receptores concurrentes: exactamente uno reclama. `claimed/` es permanente: una COPIA de la petición re-creada en `requests/` tras el disparo muere en el mismo EEXIST.
2. **Validación sobre el registro genuino ya reclamado**, inmediatamente antes del disparo:
   - **Identidad:** kind exacto (`device_fire_request`) y `request_id` idéntico al nombre del archivo reclamado.
   - **Integridad:** firma HMAC-SHA256 válida sobre el canon de `src/fire-request.js` (nuevo): request_id, nonce del permiso consumido, vínculo (message_id, attempt_id, executor_id), device_id, destinatario y SHA-256 del cuerpo, con vigencia firmada. El receptor además RECOMPUTA el hash del cuerpo real de la invocación y lo contrasta con el declarado.
   - **Invocación exacta:** el dispositivo esperado (S26 `655869647b8175b9`), comando `message.send`, un solo destinatario, cuerpo no vacío.
   - **Autorización:** `inspectPermitState` (nuevo en `src/dispatch-permit.js`) verifica SIN consumir que el permiso nombrado en la petición existe ya CONSUMIDO en el almacén firmado, con SU firma genuina verificada y su vínculo EXACTAMENTE igual al de la petición, y que no existe a la vez un registro vivo con ese nonce. Una petición forjada no puede fabricar ese registro; una petición cuyo permiso sigue vivo no está autorizada.
   - **Vigencia:** TTL propio firmado de la petición (120 s); vencida → `request_expired`, sin disparo.
   - Todo rechazo deja CONSTANCIA en `executor/receiver-rejections/` y la petición queda muerta en `claimed/`: jamás vuelve a `requests/`.
3. **Registro de disparo de un solo uso, ANTES de invocar:** `executor/fired/{id}.json` con flag `wx`. Si ya existe → `request_already_fired`, sin disparo. Y si el resultado ya existe → `result_already_written` antes de disparar: es la cerradura que frena una copia aunque alguien borre el archivo de reclamo (probado).
4. **Disparo y resultado:** el transporte final se invoca UNA vez con la invocación ya validada; el resultado crudo se escribe UNA sola vez en `executor/results/{id}.json` (flag `wx`, ecoando el request_id — el formato que el ejecutor espera). Si el transporte lanza, el resultado es un timeout: disparo ambiguo, `phone_unconfirmed` aguas arriba, jamás reintentado (el registro `fired/` ya bloquea cualquier segundo intento).

### El emisor — peticiones firmadas (`src/live-phone-executor.js`, modificado)

`createBridgeRendezvousFire` ahora exige el secreto compartido (≥32) y el nonce del permiso YA consumido en el contexto del acto: la petición nace firmada (HMAC del canon, con `permit_nonce`, `body_sha256`, `issued_at_ms`, `expires_at_ms`). Sin nonce o sin vínculo completo, la petición NO se escribe (`rendezvous_request_unsigned`, falla cerrado). Las herramientas (`tools/device-consumer.js`, `tools/phone-sender.js`) pasan el secreto del almacén al encuentro.

### La mano del puente — `tools/bridge-receiver.js` (nuevo)

La mano física opera SOLO por esta herramienta, sin discreción: `claim` corre el reclamo atómico y la validación completa y — solo si todo valida — emite la invocación exacta a ejecutar por el puente de dispositivos; `resolve` entrega el resultado crudo y el receptor lo escribe una sola vez. Sin validación no hay invocación que ejecutar. La herramienta protege la raíz real del vigilante (…d01/…d02 intactos) y exige `WATCHER_PERMIT_SECRET`.

### Punto (5) — por qué no hay otra ruta a message.send (inventario del repo)

- `src/device-consumer.js` (consumidor sellado de test) invoca su `invokeDevice` solo tras re-verificar candado y consumir el permiso, y en todo el repo está cableado ÚNICAMENTE al puente bloqueante de test (`createBlockingTestBridge`), que valida la invocación y devuelve `blocked_test_mode` sin tocar el dispositivo: estructuralmente no puede enviar.
- `src/live-phone-executor.js` (ejecutor real) NO puede invocar el dispositivo: su único paso de disparo es el encuentro, que escribe la petición firmada y espera el resultado. Sin receptor no hay disparo.
- `src/bridge-receiver.js` es la ÚNICA pieza que toma una petición y la lleva al transporte final, y solo tras reclamo+validación+registro de disparo. Su única herramienta es `tools/bridge-receiver.js`.
- `src/sender.js` llega al transporte solo a través del adaptador (`createAmaniDeviceTransport`), que delega en el consumidor sellado cableado (test o ejecutor real). `src/watcher.js` crea send jobs solo tras adquirir el candado (corrección de la ronda 1) y no invoca ningún puente.
- Conclusión: toda ruta que puede terminar en un `message.send` físico atraviesa (a) candado + permiso en el consumidor/ejecutor sellado y (b) reclamo + validación + registro de un solo uso en el receptor, en el último punto.

### Documentación corregida y alineada

- `src/transports/amani-device.js`: eliminada la contradicción señalada — ya no afirma que «un puente vivo NO se entrega» mientras los entrypoints lo utilizan, ni que el consumidor de test es la única pieza. El encabezado describe el cableado vigente: test = consumidor sellado + puente bloqueante; live = ejecutor real (ronda 5) → encuentro firmado → receptor (ronda 6), tras `--live` + `WATCHER_LIVE_ENABLED`.
- `README.md` y `STATUS.md`: sección de la ronda 6. Manual de la app (How It Works §31): párrafo de la ronda 6 en el mismo despliegue.

## Pruebas del receptor (transporte final sustituido — CERO disparos)

Archivo `tests/bridge-receiver.test.js` (10) + 1 nueva en `tests/live-executor.test.js`:

| Caso | Resultado |
|---|---|
| Extremo a extremo: ejecutor real (ronda 5) emite → receptor dispara (transporte sustituido) | 1 disparo, resultado ecoa el id, `phone_accepted` aguas arriba |
| Dos receptores concurrentes, misma petición | exactamente 1 disparo; el perdedor no dispara (motivo según entrelazado: reclamo/vanished/no_requests) |
| Replay de la misma petición tras el disparo | rechazado `request_already_claimed`, sin disparo |
| COPIA byte a byte tras el disparo | rechazada `request_already_claimed`; y con `claimed/` borrado a mano, la frena `result_already_written` — sin disparo en ambos |
| Petición forjada (firma falsa) | rechazada `request_signature_invalid`, 0 disparos, constancia escrita |
| Petición expirada con firma genuina | rechazada `request_expired`, 0 disparos |
| Autorización ausente (permiso nunca consumido) | rechazada `authorization_not_consumed`, 0 disparos |
| Cuerpo alterado tras la firma | detectado `request_body_mismatch`, 0 disparos |
| Resultado escrito una sola vez | segundo `complete` → `result_already_written` |
| Encuentro sin nonce (emisor) | la petición no nace (`rendezvous_request_unsigned`) |
| Cableado de `tools/bridge-receiver.js` | claim/resolve sobre el componente, guarda QA presente |

**Suite total: 97/97** (86 previas + 11 nuevas). La suite del receptor corrió 5 veces seguidas en verificación: 10/10 en las cinco (la carrera es estable). Log: `logs/receptor-ronda6-2026-12-02.log`.

## Declaración explícita de disparos

**CERO disparos reales en la ronda 6** — ningún SMS salió, ni al número de prueba ni a ningún otro. Ningún cliente fue contactado; Mr. Shah jamás. Hook `gateway-inbox-watch` NO reactivado. Sin merge, sin producción, sin migraciones. Registros …d01/…d02 intactos. PR #105 sigue OPEN / Draft.

— **Bruno**, dueño del vigilante · 2026-12-02
