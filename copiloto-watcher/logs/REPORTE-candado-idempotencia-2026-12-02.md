# REPORTE — Candado de idempotencia entre ejecutores (corrección estructural)

**Firmado:** Bruno (dueño del vigilante `copiloto-watcher`, PR #105)
**Fecha:** 2026-12-02 (noche EST)
**Orden:** ChatGPT (CRM 13, 2026-12-02), aceptada por Amani: antes de cualquier reanudación de envíos QA hay que impedir **técnicamente** que dos ejecutores procesen la misma autorización.
**Alcance de esta entrega:** solo código y pruebas del vigilante. **Cero envíos** (ni QA), ningún reintento del registro …d01, sin producción, sin merge, sin migraciones, sin clientes, sin Mr. Shah.

## 1) El defecto que se cierra

El claim del servidor protege la fila (una sola reclamación por atadura de `request_id`), pero el paso **«enviar desde el teléfono»** no tenía dueño único: la autorización …d01 ya estaba reclamada una vez (READY-FOR-SEND) y aun así **dos ejecutores dispararon**: el worker del hook `gateway-inbox-watch` a las **16:37:39 EST** (`content://sms/178`) y Bruno a las **16:38:02 EST** (`content://sms/179`) — mismo texto QA, mismo destino `***8109`, dos SMS (verificado contra el registro de SMS del propio teléfono en `REPORTE-ejecucion-qa-s26-2026-12-02.md` §6). Contra el registro existe un solo desenlace registrado; el duplicado nació en el paso de ejecución, que era tierra de nadie.

## 2) El mecanismo (una autorización = un ejecutor = un intento)

Nuevos: `src/dispatch-lock.js` y la puerta única `tools/dispatch-gate.js`. Integración en `src/watcher.js` y campo `dispatch_attempt_id` en la forma del trabajo (`src/filequeue.js`).

- **Adquisición atómica:** antes de enviar, el ejecutor adquiere el candado de la autorización: creación `O_EXCL` de `locks/<message_id>.json` con `{authorization_id, executor_id, attempt_id, state:'acquired', acquired_at}`. En una carrera simultánea, el sistema de archivos admite **exactamente un** creador; no hay ventana de doble dueño.
- **Abstención con constancia:** quien no adquiere **no envía**. Su abstención queda escrita en `locks/abstentions/<auth>.<executor>.<attempt>.json` (con el dueño vigente y el motivo: `lock_held_by_other` | `already_acquired_same_executor` | `already_completed`) y como línea `abstained` en el ledger.
- **Registro por autorización:** ledger append-only `locks/ledger.jsonl` — cada evento lleva `authorization_id`, `executor_id`, `attempt_id`, evento y, al cerrar, el **resultado**.
- **Cierre permanente:** el dueño cierra con `complete` (solo su `attempt_id`; idempotente para el mismo desenlace — registrar sí se reintenta, enviar jamás). Un candado `completed` bloquea para siempre cualquier nuevo acquire de esa autorización.
- **Dueño caído = ambiguo, sin relevo:** un candado abierto sin cerrar significa que el envío pudo o no ocurrir. Nadie lo toma por asalto: todo acquire posterior se abstiene y la autorización queda para revisión humana (misma filosofía que el estado `needs_review` del vigilante).
- **Puerta única para ejecutores:** `node tools/dispatch-gate.js acquire|complete|status` (exit 0 = dueño; exit 3 = abstención registrada; exit 4/5 = intento ajeno / sin candado). Regla: sin un `acquire` con exit 0, ningún ejecutor llama a `message.send` para un trabajo de despacho del CRM.
- **El vigilante participa:** un resultado que declara `attempt_id` solo se registra si es el intento dueño del candado (uno ajeno va a `inbox/rejected/` y el RPC no registra nada); al registrar el desenlace, el vigilante cierra el candado con el mismo outcome.

## 3) Rama, commit y PR exactos

- **Decisión de rama:** se trabajó sobre la **rama del PR #105** (`feat/copiloto-watcher`), no una rama nueva: el PR #105 es el vehículo de revisión vigente del vigilante y la evaluación de ChatGPT corre sobre su head; una rama paralela habría partido la evidencia.
- Head reconfirmado **antes** de empujar: `b27137dc19e532147a199a35a15bf308d95f944c` (sin cambios concurrentes; el `STATUS.md` remoto coincidía con la copia local previa).
- **Commit de código: `2b47e4e297778022d9cafa1e7b8dbb219d78d330`** — 7 rutas: `src/dispatch-lock.js` (nuevo), `src/watcher.js`, `src/filequeue.js`, `tests/dispatch-lock.test.js` (nuevo), `tools/dispatch-gate.js` (nuevo), `README.md`, `STATUS.md`. Lectura de vuelta verificada en la rama (`dispatch-lock.js` descargado OK).
- **PR #105**: sigue OPEN / Draft, sin merge; cuerpo y título actualizados con esta entrega (44/44). Este reporte se publica en un commit inmediato posterior sobre la misma rama.
- El workflow de CI sigue fuera del repo por el bloqueo de permiso `workflows` de la GitHub App (pendiente 3, paso de Miguel) — sin cambios en esta entrega.

## 4) Pruebas de concurrencia (resultados)

Suite completa: **44/44 verde** — las 34 previas intactas + 10 nuevas (`tests/dispatch-lock.test.js`), corridas en el directorio de trabajo y desde el layout del repo (`watcher-repo-stage`). Las nuevas:

| Prueba | Resultado exigido | Resultado |
|---|---|---|
| Acquire básico crea candado (autorización/ejecutor/intento) + ledger | 1 `acquired` | ✔ |
| Segundo ejecutor se abstiene con constancia (archivo + ledger) | dueño intacto | ✔ |
| Mismo ejecutor reintenta acquire | abstención; un solo intento | ✔ |
| **Carrera: 8 ejecutores simultáneos, misma autorización** | **exactamente 1 envío, 0 duplicados**; 7 abstenciones | ✔ (1 acquired, 7 abstained, 1 solo archivo de candado, ledger íntegro) |
| Complete del dueño + tormenta de reintentos post-cierre | total de envíos sigue en 1 (`already_completed`) | ✔ |
| Complete con intento ajeno / sin candado | rechazado; candado inmóvil | ✔ |
| Complete idempotente (mismo intento + desenlace) | 1 sola entrada `completed`; conflicto si cambia el desenlace | ✔ |
| Dueño caído sin cerrar | nadie toma el relevo; queda abierto para revisión | ✔ |
| Integración vigilante: resultado del intento dueño | se registra y **cierra el candado** con su outcome | ✔ |
| Integración vigilante: resultado con `attempt_id` ajeno | rechazado a `rejected/`; el RPC no registra nada | ✔ |

Verificación manual de la puerta CLI (directorio temporal): `acquire` bruno → exit 0 con attempt_id; `acquire` hook-worker → exit 3 `lock_held_by_other` con el dueño identificado; `complete` del dueño → exit 0; `acquire` posterior → exit 3 `already_completed`; `status` muestra candado + ledger completos.

## 5) Punto 4 — el hook `gateway-inbox-watch` sigue deshabilitado

Consulta de **solo lectura** (`hooks.list` con deshabilitados incluidos), sin tocarlo: `gateway-inbox-watch` → **`"enabled": false`**, poll 20 s, última actualización registrada 2026-12-02T21:42:45Z (16:42:45 EST). No se reactivó ni se modificó en esta entrega. Nota: con el candado, aunque un worker futuro despertara sobre una autorización, no podría enviar sin adquirir — y la adquisición del dueño legítimo se lo impediría con abstención registrada.

## 6) Punto 5 — no hubo más envíos

Verificado hoy, todo en lectura, sobre las fuentes del circuito QA (el registro …d01 vive en el entorno desechable de Vera):

- **Base desechable** (`127.0.0.1:54329/crm_restore_test`, SELECT de solo lectura): …d01 sigue `send_state='indeterminate'`, `dispatch_attempts=1` (sin re-claim), `dispatch_result_at=2026-12-02T21:38:16Z`, `provider_message_id=null`, `delivered_at=null`. …d02 intacta (`queued`, 0 intentos). Filas en `'sending'` en toda la base: **0**. Filas con resultado de despacho en toda la base: **1** (la conocida). Último `dispatch_result_at` de la base: el de las 21:38:16Z — nada posterior.
- **Cola demo-live:** `inbox/` vacío; un solo resultado procesado (…d01, 21:38Z); `outbox/` activo vacío; …d01 cerrado en `outbox/done/` desde las 21:38Z. Ninguna actividad posterior.
- **Teléfono:** el registro de SMS del S26 fue verificado por Bruno al momento de la ejecución (reporte de ejecución §6): exactamente dos copias salientes del texto QA, `content://sms/178` (16:37:39 EST) y `content://sms/179` (16:38:02 EST), ambas al `***8109`. Desde entonces ningún ejecutor ha corrido el paso de envío (no hay ciclo, resultado ni registro nuevo en ninguna fuente del vigilante), y esta entrega no ejecutó envío alguno.

Conclusión del punto: el teléfono muestra **solo los dos QA ya conocidos** de las 16:37/16:38 EST al `***8109`; no existe un tercer envío ni evidencia de actividad posterior en ninguna fuente del circuito.

## 7) Frontera con el contrato RPC del CRM (repo claris) — detenido ahí, como se ordenó

El candado vive del lado del vigilante porque la arquitectura vigente concentra a todo ejecutor en la cola compartida (`outbox/` + teléfono pareado): ahí cierra el paso por completo. Si en el futuro se quisiera el mismo candado **a nivel servidor** (para ejecutores que no compartan filesystem), haría falta en claris: (a) un RPC `crm_claim_dispatch_execution(message_id, executor_id, attempt_id)` que inserte en una tabla de ejecuciones con **constraint único por `message_id`** y devuelva la fila existente en conflicto (mismo patrón test-and-set), y (b) que el registro de resultado exija el `attempt_id` dueño. **Nada de eso se hizo**: ni migraciones, ni cambios en claris, ni en el PR #103. Queda documentado como opción, no como deuda: hoy no existe ningún ejecutor fuera de la cola compartida.

## 8) Límites respetados

Sin envíos de mensajes (ni QA), sin reintento del registro …d01, sin producción, sin merge, sin migraciones, sin tocar clientes ni a Mr. Shah, sin reactivar el hook. La reanudación de envíos QA requiere decisión expresa nueva de Miguel, que **no** forma parte de esta entrega.

— **Bruno**, dueño del vigilante · 2026-12-02
