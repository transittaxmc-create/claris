# REPORTE — Cierre de los dos bloqueantes de la auditoría de ChatGPT (PR #105)

**Firmado:** Bruno (dueño único del vigilante `copiloto-watcher`, PR #105)
**Fecha:** 2026-12-02 (EST)
**Orden:** Miguel — cerrar los dos bloqueantes EN CÓDIGO, no con más pruebas del candado aislado. Refuerzo expreso de Miguel: NO esperar por el permiso `workflows`; el CI verde sobre el head nuevo se corre y se verifica DESPUÉS, cuando él lo habilite — no forma parte de esta entrega ni la bloquea.
**Auditoría que se responde:** ChatGPT sobre el head `fb81d470e5b93883c773d13f268149b3e165047a` — comentario en PR #105 `7359902912` y continuidad en Issue #87 `7359903647`.

## 1) Bloqueante 1 — la puerta no era obligatoria → CORREGIDO

**Era:** `src/watcher.js` creaba el send job en `processClaims()` con `queue.writeJob(job)` sin invocar `dispatchLock.acquire()` ni la puerta; el gate CLI dependía de que cada ejecutor lo invocara voluntariamente.

**Ahora (código, camino real):**
- En `processClaims()`, el **último punto antes de crear el send job** adquiere el candado de la autorización con `dispatchLock.acquire({ authorizationId, executorId: "watcher:<deviceId>" })`. El trabajo nace con `dispatch_attempt_id` y `dispatch_executor_id` tomados de esa adquisición.
- Si la adquisición falla, **NO se crea el send job**: la abstención queda escrita por el propio módulo del candado (archivo en `locks/abstentions/` + línea `abstained` en el ledger con el dueño vigente y el motivo), el vigilante lo anota en el log y el ciclo devuelve el conteo `abstained`. La fila queda reclamada en el servidor pero sin trabajo en la cola nadie puede enviarla por esta vía, y **no se registra ningún resultado** por ella.
- La puerta deja de ser opcional por construcción: `createWatcher` crea el candado sobre la raíz de la cola (el directorio compartido de `outbox/` y `locks/`) cuando el llamador no aporta uno. El lazo principal (`main()`), las demos y las pruebas pasan todos por el mismo camino. La única otra escritura de trabajos en el código es la de las guardas (`blocked_by_guard`), que **nunca despacha**: registra `failed` y va a `review/`.
- **Único matiz, documentado:** si el candado abierto pertenece al PROPIO vigilante (mismo `executor_id`) y todavía no existe trabajo, es la ventana de caída entre adquirir y escribir el trabajo. Ningún envío pudo ocurrir (sin trabajo no hay resultado registrable), así que el vigilante adopta SU propio intento en vez de crear otro; el hecho queda estampado en el historial del trabajo (`dispatch_lock_adopted`). Jamás se adopta el intento de otro ejecutor: dueño ajeno o candado cerrado = abstención total.
- La puerta CLI (`tools/dispatch-gate.js`) no cambia: sigue siendo el instrumento de los ejecutores externos para constatar dueño/intento y cerrar; lo que cambió es que el despacho del vigilante ya no depende de que nadie la invoque por fuera.

## 2) Bloqueante 2 — resultado sin attempt_id aceptado → CORREGIDO

**Era:** `processResults()` validaba la propiedad solo `if (dispatchLock && result.attempt_id)` — un resultado sin el campo se registraba sin validar. Y `recordResultForJob()` cerraba el candado con `attemptId: lock.attempt_id`, leído del propio candado.

**Ahora (código, falla cerrada):**
- La validación en `processResults()` es **obligatoria e incondicional** (ya no depende de que el resultado declare el campo):
  - resultado **sin `attempt_id`** → rechazado a `inbox/rejected/`, el RPC no registra nada;
  - resultado **sin candado** para la autorización (el despacho nunca pasó por la puerta) → rechazado;
  - `attempt_id` **distinto** del intento dueño → rechazado;
  - `executor_id` **declarado y distinto** del ejecutor propietario del candado → rechazado.
  - Solo con coincidencia exacta (autorización = trabajo activo + token, ejecutor propietario, intento) el resultado se funde en el trabajo (`job.dispatch_attempt_id`, `job.dispatch_executor_id`) y se registra.
- `recordResultForJob()` cierra el candado **solo con el `attempt_id` validado del trabajo**. El código que completaba con el intento leído del candado fue eliminado. Si el trabajo no trae intento validado, el candado **NO se cierra**: queda abierto (sigue bloqueando cualquier envío) y el hecho se anota en el log. El cierre sigue siendo idempotente para el mismo intento + desenlace (registrar sí se reintenta; enviar, jamás).

## 3) Archivos cambiados

| Archivo | Cambio |
|---|---|
| `src/watcher.js` | Puerta obligatoria en `processClaims` (adquisición antes de `writeJob`, conteo `abstained`, adopción del intento propio tras caída); validación de resultados obligatoria y de falla cerrada; cierre del candado solo con el intento validado del trabajo; `createWatcher` crea el candado de la cola por defecto; identidad del ejecutor dueño `watcher:<deviceId>`. |
| `src/filequeue.js` | `newJobFromClaim` suma el campo `dispatch_executor_id` a la forma del trabajo. |
| `tests/dispatch-gate-mandatory.test.js` | **Nuevo** — 8 pruebas de los dos bloqueantes sobre el camino real (ver §4). |
| `tests/cycle.test.js` | Fixtures alineados al contrato endurecido (los resultados declaran el `attempt_id` del trabajo) + aserciones de puerta en el ciclo completo (trabajo nace con intento; candado adquirido → completado). |
| `tests/outcomes.test.js` | `dropResult` declara por defecto el `attempt_id` del trabajo (sobreescribible por el test). |
| `tests/dispatch-lock.test.js` | La integración se adapta al flujo real: el intento lo adquiere el vigilante al despachar; el resultado del dueño cierra el candado; el ajeno se rechaza. Las 8 pruebas del candado aislado (incluida la carrera) no cambian. |
| `tools/demo-dry-run.js` | El resultado simulado declara el `attempt_id` del trabajo. |
| `README.md` / `STATUS.md` | Mecanismo actualizado: puerta obligatoria en el vigilante, validación de falla cerrada, conteo 52. |

Sin cambios en `src/dispatch-lock.js` ni en `tools/dispatch-gate.js`: la primitiva (O_EXCL, abstención con constancia, ledger, cierre por intento dueño) ya era correcta; lo que faltaba era su **integración obligatoria** en el camino real y la **validación sin excepciones**, y eso es lo que se corrigió.

## 4) Pruebas — 52/52 verdes (local y desde el layout del repo)

Suite completa `npm test` (node --test, cero dependencias): **52/52**, corridas en el directorio de trabajo y desde el layout del repo (`watcher-repo-stage/copiloto-watcher`). Las 44 previas quedan verdes con sus fixtures alineados al nuevo contrato, incluida la **carrera de concurrencia de 8 ejecutores** (exactamente 1 envío, 0 duplicados). Las 8 nuevas (`tests/dispatch-gate-mandatory.test.js`):

| Prueba nueva | Exige | Resultado |
|---|---|---|
| Sender real: el camino real de `watcher.js` adquiere antes de despachar | candado `acquired` del ejecutor `watcher:<deviceId>`; `job.dispatch_attempt_id` = intento del candado; ledger con el evento | ✔ |
| Bypass: ejecutor por fuera de la puerta intenta enviar la autorización despachada | abstención `lock_held_by_other`, **0 envíos**; tras el cierre legítimo, `already_completed`, **0 envíos** | ✔ |
| Puerta ocupada por otro despachador | `created=0`, `abstained=1`, sin send job, sin resultado registrado, abstención del vigilante en el ledger, dueño intacto | ✔ |
| Autorización ya completada | jamás se re-despacha: `created=0`, `abstained=1`, sin send job | ✔ |
| Resultado **sin `attempt_id`** | rechazado a `rejected/`; RPC intacto (`sending`, sin `dispatch_result_at`); **el candado NO se cierra**; el trabajo sigue activo | ✔ |
| Intento correcto con `executor_id` ajeno declarado | rechazado; RPC intacto; candado abierto | ✔ |
| Resultado sin candado (trabajo creado por fuera de la puerta) | rechazado; el RPC jamás es llamado | ✔ |
| Recuperación ante caída entre adquirir y escribir | adopción del intento propio; un solo archivo de candado; el flujo cierra normal | ✔ |

La demostración en seco (`npm run demo`) también cierra el ciclo completo con la puerta activa.

## 5) Evidencia de que NO se ejecutó ningún envío

- Esta entrega es solo código y pruebas con **mock RPC** en directorios temporales: ninguna prueba, demo ni script de esta entrega llama a la base viva ni al teléfono; el modo test es el de siempre y no se tocó ninguna configuración.
- **Ningún SMS real ni QA** fue enviado en esta tarea. No se reactivó el hook `gateway-inbox-watch`. No se tocaron los registros **…d01** ni **…d02** (ni la cola `demo-live/`, ni la base desechable). Sin merge, sin producción, sin migraciones.

## 6) Rama, commits y head

- Rama: `feat/copiloto-watcher` (PR #105, OPEN/Draft) — head remoto reconfirmado por lectura ANTES de empujar (ver el reporte de entrega de Amani para el head previo exacto y el nuevo).
- El CI de GitHub sobre el head nuevo queda pendiente del permiso `workflows` de la GitHub App (paso de Miguel); por su refuerzo expreso, **no** es parte de esta entrega: la evidencia de hoy es la suite local 52/52 corrida en dos layouts.

— **Bruno**, dueño del vigilante · 2026-12-02
