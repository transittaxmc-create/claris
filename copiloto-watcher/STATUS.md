# STATUS — Vigilante de despacho SMS del CRM (Copiloto V7)

**Ronda 4 de la re-auditoría de ChatGPT (2026-12-02, sobre el head `1ac23369` — puntos 1, 5, 6 y 7 cerrados por él; el punto 2 quedó abierto por su último tramo y el 4 parcial como documentación honesta; signoff aún no):**
- **76/76 pruebas verdes** (`npm test`): las 70 previas conservadas en
  sustancia (las del puente de operador se retiran CON el mecanismo
  eliminado y se sustituyen por las del consumidor) + las nuevas del
  consumidor real en `tests/device-consumer.test.js` y del almacén
  firmado en `tests/dispatch-physical-gate.test.js`.
- **Punto 2 (último tramo) — CORREGIDO EN EL PUNTO FÍSICO:** la
  validación y el consumo del permiso ocurren ahora EN EL CONSUMIDOR
  REAL DEL S26 (`src/device-consumer.js`), la única pieza que invoca
  `message.send`: en el mismo acto y proceso del disparo,
  (1) re-verifica el candado (sigue `acquired`, attempt/executor
  exactos), (2) consume el permiso del **almacén firmado**
  (`permits/`: registro HMAC; consumo por rename atómico — un solo
  ganador; firma, atadura y **TTL comprobados sobre el registro
  genuino en ese instante**) y (3) solo entonces invoca el puente.
  El sender ya no consume nada: acuña en el almacén y entrega el
  sobre sellado; el adaptador ya no consume nada: delega en el
  consumidor. **`createOperatorBridge` fue ELIMINADO**: no existen
  `.instruction.json` ni `.outcome.json` como mecanismo de
  autorización; ningún actor queda en posesión de una autorización
  consumida ni de una instrucción «lista para enviar».
- **Punto 3 — EVIDENCIA EN EL PUNTO REAL:** las pruebas corren sobre
  el consumidor real ejecutándose — en proceso y **como proceso
  separado** (`tools/device-consumer.js`, la herramienta de la mano
  física): bypass sin permiso o con nonce inventado (la invocación
  jamás ocurre), firma forjada o secreto distinto, **TTL vencido
  comprobado en el consumidor** (nace válido y vence antes del
  disparo), replay entre procesos, candado cerrado o cambiado entre
  acuñar y disparar, y el camino feliz hasta el punto de invocación
  con el disparo bloqueado en el último tramo por el puente de test.
  Cero SMS reales; del dispositivo solo se leyó su superficie.
- **Punto 4 — SIN CAMBIOS (no reabierto):** se mantiene la
  delimitación aceptada por ChatGPT como documentación honesta, no
  como demostración: autorización = claim atómico del servidor;
  disparo = único punto (el consumidor) en esta cola compartida; no
  se afirma exclusión entre hosts con raíces separadas.
- **Punto 5 (manual) + menor:** §31 describe exactamente lo
  implementado en esta ronda y la **fecha del índice del manual
  quedó alineada** en este checkpoint (la entrada §31 SMS del índice
  pasa a 2026-12-02, como su última actualización).
- **Cero envíos en esta entrega:** `message.send` jamás fue invocado
  contra el dispositivo (solo el puente de test, que bloquea); sin
  puente vivo cableado (`live_bridge_not_wired`); …d01 y …d02
  intactos; sin merge, sin migraciones, sin producción; hook
  `gateway-inbox-watch` NO reactivado.
- Reporte firmado: `logs/REPORTE-reauditoria-ronda4-2026-12-02.md`.

**Ronda 3 de la re-auditoría de ChatGPT (2026-12-02, sobre el head `549491ec` — puntos 1, 6 y 7 cerrados por él; signoff aún no):**
- **70/70 pruebas verdes** (`npm test`): las 61 previas + 9 nuevas de la
  puerta física en `tests/dispatch-physical-gate.test.js`.
- **Punto 2 (sender físico) — CORREGIDO EN LA RAÍZ:** el envío físico es
  ahora UN SOLO ACTO dentro de la sección protegida
  (`sender.sendJob`): autorizar → reclamar el disparo (`sendclaim`
  `O_EXCL`) → verificar el MISMO candado → acuñar un **permiso de un
  solo uso** (`src/dispatch-permit.js`: atado a message/attempt/
  executor, TTL 120 s, solo en memoria, jamás escrito a disco) → el
  transporte consume y valida el permiso **inmediatamente antes del
  disparo**. El flujo de dos fases `authorize`/`report` de
  `tools/phone-sender.js` **fue eliminado**: ya no existe ninguna
  ventana entre la autorización y el disparo ni ninguna autorización
  «lista para enviar» en manos de otro actor (esos comandos devuelven
  exit 2; el CLI expone un único acto `send`).
- **Punto 3 (adaptador real) — EVIDENCIA APORTADA:** nuevo
  `src/transports/amani-device.js`, construido sobre la superficie real
  del S26 Ultra leída el 2026-12-02 (puente `655869647b8175b9`, comando
  `message.send`, permisos `sms`/`sms_send` concedidos — lectura de
  metadatos, sin invocar ningún comando). Dos puentes: el de **modo
  test** ejerce el camino real hasta la puerta y **bloquea el disparo**
  sin tocar el dispositivo; el de **operador** deja la instrucción
  sellada con el nonce del permiso y exige el **eco del nonce** en el
  desenlace de Amani (sin eco o con timeout: `phone_unconfirmed`). El
  puente de operador se ejercitó solo con respondedor falso; contra el
  dispositivo real NO se ejecutó y el modo live sigue bloqueado por
  bandera.
- **Punto 4 (exclusión entre hosts) — ALCANCE EXACTO DECLARADO:** la
  autorización tiene exclusión atómica entre hosts del lado servidor
  (el claim de PostgreSQL entrega el token a un solo reclamante; el RPC
  de resultado solo acepta al poseedor del token). El disparo tiene un
  único punto en esta arquitectura: esta cola compartida (candado +
  sendclaim `O_EXCL`). **NO se afirma** exclusión entre dos hosts de
  despacho independientes con raíces de cola separadas: esa
  configuración no es la desplegada ni está soportada.
- **Punto 5 (manual):** §31 de How It Works describe exactamente lo
  implementado en esta ronda, en el mismo commit y en su sección
  existente.
- **Cero envíos en esta entrega:** `message.send` jamás fue invocado
  (sin puente real, sin QA, sin producción); …d01 y …d02 intactos; sin
  merge, sin migraciones; hook `gateway-inbox-watch` NO reactivado.
- Reporte firmado: `logs/REPORTE-reauditoria-ronda3-2026-12-02.md`.
  *(Nota 2026-12-02, ronda 4: dos piezas de este bloque quedaron
  OBSOLETAS — el permiso «solo en memoria» consumido por el
  transporte y el «puente de operador» con eco de nonce. La
  re-auditoría de ChatGPT sobre el head de esta ronda las rechazó:
  el consumo se movió al consumidor real con almacén firmado y el
  puente de operador fue eliminado. Ver el bloque de la ronda 4,
  arriba.)*

**Ronda 2 de la re-auditoría de ChatGPT (2026-12-02, sobre el head `976c208` — CI verde confirmado por él, signoff aún no):**
- **61/61 pruebas verdes** (`npm test`): las 52 previas + 2 nuevas de
  `executor_id` obligatorio + 7 adversariales nuevas en
  `tests/dispatch-adversarial.test.js`.
- **`executor_id` obligatorio (punto 1) — CORREGIDO:** la validación de
  resultados del vigilante ahora rechaza también el resultado SIN
  `executor_id` o con el campo vacío (antes solo rechazaba el ejecutor
  DISTINTO declarado; omitirlo pasaba). Coincidencia exacta exigida:
  autorización + ejecutor propietario + intento, sin excepciones.
- **Puerta en el sender real (puntos 2 y 3) — CORREGIDO:** nuevo
  `src/sender.js`, el único componente que invoca el transporte
  (`message.send`): comprueba el MISMO candado inmediatamente antes de
  disparar y reclama el disparo en exclusiva (`outbox/<id>.sendclaim`,
  `O_EXCL`) — dos senders en carrera = un envío. El camino del teléfono
  usa la misma puerta en dos fases (`tools/phone-sender.js`:
  `authorize`/`report`). Bypass REAL probado: un ejecutor que NUNCA
  adquiere intenta disparar por el camino real (trabajo ajeno, trabajo
  escrito a mano sin candado, vínculo forjado) → bloqueado, cero
  envíos. La demo en seco ahora envía por el sender real.
  *(Nota 2026-12-02, ronda 3: la descripción «dos fases
  authorize/report» de este bloque quedó OBSOLETA — ese flujo fue
  eliminado y sustituido por el acto único con permiso de un solo
  uso descrito en el bloque de la ronda 3, arriba.)*
- **Exclusión entre hosts (punto 4) — alcance documentado con
  honestidad:** todas las rutas reales comparten un único punto de
  exclusión (la raíz de la cola: candado + sendclaim, atómicos
  `O_EXCL` para todo proceso que comparta el filesystem — probado con
  carreras de ejecutores y de senders). Un sender sobre otra raíz sin
  el candado del trabajo FALLA CERRADO (probado). No se afirma
  exclusión entre dispositivos que no compartan el almacén: el
  teléfono nunca origina despachos y su resultado solo se registra si
  declara ejecutor + intento del candado; la exclusión centralizada
  entre hosts sería del lado servidor (claim/result del CRM), fuera
  del alcance de este PR.
- **Manual How It Works (punto 5):** la pantalla del manual
  (`components/copiloto/how-it-works-screen.tsx`) documenta esta
  corrección en el mismo commit, en su sección existente del vigilante.
- **CI:** el workflow ya vive en la rama (commit de dueño `976c208`);
  el push de esta ronda dispara Actions y el run del head nuevo se cita
  en el reporte firmado de la ronda.
- **Sin envíos en esta entrega** (ni QA): …d01 y …d02 intactos; sin
  merge, sin producción, sin migraciones; hook `gateway-inbox-watch`
  NO reactivado.
- Reporte firmado: `logs/REPORTE-reauditoria-ronda2-2026-12-02.md`.

**Cierre de los dos bloqueantes de la auditoría de ChatGPT (2026-12-02, sobre la auditoría del head `fb81d470`, comentarios PR #105 `7359902912` e Issue #87 `7359903647`):**
- **52/52 pruebas verdes** (`npm test`): las 44 previas (con sus fixtures
  alineados al contrato endurecido) + 8 nuevas en
  `tests/dispatch-gate-mandatory.test.js`.
- **Bloqueante 1 (puerta no obligatoria) — CORREGIDO EN CÓDIGO:** la
  adquisición del candado vive ahora en el camino real de despacho de
  `src/watcher.js`: en `processClaims`, el último punto antes de crear el
  send job, el vigilante adquiere la autorización como ejecutor
  `watcher:<deviceId>` y el trabajo nace con su `dispatch_attempt_id`. Si
  el candado lo posee otro (o ya cerró), NO se crea el trabajo y la
  abstención queda escrita (archivo + ledger + log). `createWatcher`
  crea el candado sobre la raíz de la cola si no se le aporta uno: no
  existe configuración del vigilante que despache sin puerta, y la única
  otra ruta que escribe trabajos (la de guardas, `blocked_by_guard`)
  nunca despacha. Único matiz: candado abierto del PROPIO vigilante sin
  trabajo existente = ventana de caída entre adquirir y escribir; se
  adopta SU intento (ningún envío pudo ocurrir sin trabajo).
- **Bloqueante 2 (resultado sin attempt_id aceptado) — CORREGIDO EN
  CÓDIGO:** la validación de resultados es obligatoria y de falla
  cerrada — sin `attempt_id` se rechaza; sin candado (puerta saltada) se
  rechaza; intento o `executor_id` declarado que no coincidan
  exactamente con el candado (autorización, ejecutor propietario,
  intento) se rechazan. Y `recordResultForJob` cierra el candado SOLO
  con el `attempt_id` validado del trabajo: quedó eliminado el cierre
  con el intento leído del propio candado; sin intento validado el
  candado queda abierto (sigue bloqueando) y el hecho se anota.
- Pruebas nuevas: sender real (el camino de `watcher.js` adquiere antes
  de despachar), bypass de un ejecutor por fuera de la puerta (cero
  envíos, antes y después del cierre), puerta ocupada por otro
  despachador (sin send job, con abstención escrita), autorización ya
  completada (jamás se re-despacha), resultado sin `attempt_id`
  (rechazado; candado NO se cierra), intento correcto con ejecutor ajeno
  declarado (rechazado), resultado sin candado (rechazado) y adopción
  del intento propio tras caída. La carrera de concurrencia de 8
  ejecutores sigue verde.
- **Sin envíos en esta entrega** (ni QA): ningún reintento de …d01 ni de
  …d02; sin merge, sin producción, sin migraciones; hook
  `gateway-inbox-watch` NO reactivado. El CI verde sobre el head nuevo
  se corre cuando Miguel habilite el permiso `workflows` de la GitHub
  App (pendiente 3) — no forma parte de esta entrega. **[Corregido en
  la ronda 2, 2026-12-02: el workflow entró a la rama con el commit de
  dueño `976c208` y el CI corrió SUCCESS sobre ese head; desde entonces
  Actions corre automáticamente en cada push a la rama — la frase
  anterior quedó obsoleta.]**
- Reporte firmado: `logs/REPORTE-bloqueantes-auditoria-2026-12-02.md`.

**Corrección estructural — candado de idempotencia entre ejecutores (2026-12-02, orden de ChatGPT en CRM 13):**
- **44/44 pruebas verdes** (`npm test`): las 34 previas + 10 nuevas del candado.
- Nuevo `src/dispatch-lock.js` + puerta única `tools/dispatch-gate.js`: una
  autorización = un ejecutor propietario = un único intento de envío.
  Adquisición atómica `O_EXCL` (`locks/<message_id>.json`); quien no
  adquiere se abstiene y su abstención queda escrita
  (`locks/abstentions/` + ledger append-only `locks/ledger.jsonl` con
  autorización, ejecutor, intento y resultado). Candado cerrado =
  permanente; candado abierto sin cerrar (dueño caído) = ambiguo, sin
  relevo automático: revisión humana.
- Motivación: incidente 2026-12-02 — el worker del hook
  `gateway-inbox-watch` y Bruno dispararon la misma autorización QA
  (16:37:39 y 16:38:02 EST; dos SMS al número de prueba). El hook quedó
  DESHABILITADO (verificado: `enabled=false`) y NO se reactiva.
- Integración: el vigilante solo registra resultados cuyo `attempt_id`
  sea el intento dueño del candado, y cierra el candado al registrar.
- Prueba de concurrencia exigida: carrera de 8 ejecutores sobre la misma
  autorización → exactamente 1 envío, 0 duplicados; tormenta de
  reintentos tras el cierre → el total sigue en 1.
- Frontera respetada: sin cambios al contrato RPC del CRM (repo claris);
  lo que haría falta del lado servidor queda documentado en el reporte
  `logs/REPORTE-candado-idempotencia-2026-12-02.md`.
- **Sin envíos en esta entrega**: ningún QA nuevo, ningún reintento del
  registro …d01. La reanudación de envíos requiere decisión expresa
  nueva de Miguel.

**Estado (2026-12-02, fase tres outcomes + demostración aislada):**
- **34/34 pruebas verdes** (`npm test`, node --test, cero dependencias),
  corridas desde este layout del repo.
- **Demostración aislada EJECUTADA** contra el entorno desechable de Vera
  hasta **READY-FOR-SEND** (log sanitizado en
  `logs/demo-live-2026-12-02.log`): claim outbound QA confirmado, send job
  creado, negativo inbound bloqueado por la verificación posterior al
  claim. El envío físico desde el S26 lo ejecuta Amani a continuación; su
  desenlace se registrará con el outcome que corresponda. Nadie afirma
  todavía que el Samsung despachó.
- Primera publicación de este código: commit `00602718` (21 pruebas).
  Ese SHA es ANTERIOR a esta fase y no la evidencia.

**Pendientes de la revisión de ChatGPT (2026-12-02) — estado tras esta entrega:**
1. **Negativo a nivel SERVIDOR: agendado, NO cerrado.** Con precisión
   expresa: la demostración aislada vale como prueba de la **guarda del
   vigilante**, **NO** como prueba del predicado outbound-only **del
   servidor** — el entorno desechable sigue corriendo el build `ccbb36a3`,
   cuyo claim devuelve filas inbound (verificado de nuevo en esta
   entrega sobre la definición viva de la función). La re-corrida a nivel
   servidor quedó preparada y documentada:
   `tools/server-negative-rerun.py` + `tools/server-negative-rerun.md`.
   Ejecutada el 2026-12-02 contra el entorno actual para validar el
   instrumento: veredicto **FAIL esperado** (exit 3; el claim devolvió la
   inbound de la sonda y la de la demostración; estado restaurado y la
   fila READY-FOR-SEND intacta — log en
   `logs/server-negative-rerun-2026-12-02.log`). Este pendiente se cierra
   re-corriendo la sonda cuando el head corregido de ChatGPT aterrice en
   el entorno desechable, y registrando aquí su veredicto.
2. **Número de prueba fuera de los archivos:** el destino de la
   demostración y de la sonda sale del entorno (`QA_TEST_PHONE`, ver
   `.env.example` sin valor). Ningún archivo versionado contiene el
   número: grep del número completo y de sus formas parciales = **0
   coincidencias** en `copiloto-watcher/`; solo queda su forma
   enmascarada (`***8109`) en el log sanitizado de la demostración.
   Sin la variable o con formato inválido, ambas herramientas **fallan
   cerrado (exit 2) antes de tocar la base** — verificado en esta
   entrega.
3. **CI de GitHub: BLOQUEO DE PERMISO de la GitHub App (documentado, no
   evadido).** El workflow `.github/workflows/copiloto-watcher.yml` está
   escrito y listo (corre `npm test` dentro de `copiloto-watcher/` en
   push a la rama y en el PR), pero la GitHub App de Muse **rechazó
   subirlo** en esta entrega: el push que lo incluía falló con
   `failed to create tree: POST https://api.github.com/repos/transittaxmc-create/claris/git/trees: 403 Resource not accessible by integration`
   y no escribió nada (head verificado intacto tras el intento). Sin el
   archivo de workflow, el resto del lote entró en un solo commit. El
   workflow queda en el staging local
   (`~/workspace/watcher-repo-stage/.github/workflows/copiloto-watcher.yml`),
   fuera del repo, hasta que Miguel amplíe el permiso `workflows` de la
   GitHub App; entonces entra tal cual y el head tendrá su check de CI
   además del estado de Vercel. Mientras tanto, la evidencia de pruebas
   sigue siendo la salida local de `npm test` pegada en el PR.

**Contrato que implementa:**
- Claim canónico `crm_claim_outbox_messages` (claim-token), service_role,
  idempotencia atada a request_id + request_hash + device + test_mode +
  allowlist normalizada.
- **Corrección outbound-only aplicada (Miguel, 2026-12-02):** solo mensajes
  SALIENTES aprobados son reclamables. Ningún mensaje entrante puede
  despacharse jamás. La respuesta del claim no expone `direction`, así que
  el vigilante **verifica cada fila reclamada con una lectura posterior**
  (`verifyClaimedRow`) antes de crear el send job: si no es outbound
  verificada — o la verificación no es posible — no hay send job y el
  bloqueo se registra (`watcher_guard:...`, constancia en `outbox/review/`).
  Probado en vivo contra el build `ccbb36a3` del servidor, que SÍ devuelve
  una inbound en el claim: el vigilante la bloqueó sin enviar nada.
- HMAC según `lib/crm/phone-dispatch-security.ts` (SHA256 sobre
  `timestamp + "." + requestId + "." + raw`, ventana ±300 s, comparación en
  tiempo constante).
- **Resultado vía `crm_record_outbox_dispatch_result` — el RPC YA EXISTE**
  en la cadena (migración `20261201171000`); no se crea ni se duplica.
  Confirmación de Vera (`~/workspace/restore-test-crm/REPORTE.md`, §4,
  probado en vivo contra la base restaurada): outcomes
  `{'sent','failed','indeterminate'}`; `'sent'` exige
  `provider_message_id`; `'failed'`/`'indeterminate'` exigen error; replay
  idéntico → `alreadyProcessed`; `'indeterminate'` se puede resolver
  después a `'sent'`/`'failed'`.
- **Mapeo honesto teléfono → outcome** (`src/outcomes.js`): aceptado con
  identificador de proveedor → `'sent'`; aceptado SIN identificador →
  `'indeterminate'` (no se inventa un id); no confirmado →
  `'indeterminate'`; fallo → `'failed'`. Ningún outcome marca
  `delivered_at`: la aceptación del teléfono nunca se confunde con la
  entrega del carrier (`crm_record_phone_delivery_receipt` es otro RPC,
  que este vigilante no llama para SMS del teléfono).
- Modo test por defecto; modo live bloqueado por bandera; lista de
  protegidos que nunca recibe envíos (Mr. Shah jamás recibe mensajes).

**Lo que este código NO prueba todavía:**
- El paso físico del S26 (envío real al número de prueba de Miguel) y el
  registro de su desenlace: es el paso inmediato siguiente, a cargo de
  Amani, sobre el send job que la demostración dejó en READY-FOR-SEND.
- El predicado outbound-only DEL SERVIDOR: el head corregido de ChatGPT
  sigue pendiente; el entorno desechable aún corre el build `ccbb36a3`
  (invalidado para firma). La guarda del vigilante cubre el despacho
  mientras tanto, pero el set canónico debe corregirse en el servidor.
  La re-corrida que lo cerrará está preparada:
  `tools/server-negative-rerun.py` (ver el pendiente 1 de la revisión,
  arriba).


---

## CRM 11 — actualización del servidor y sonda segura (2026-12-02)

- **Corrección del servidor publicada:** PR #103, branch `fix/2026-12-02-sms-rpc-canonical-main-3435`, head `2842524a1c992caec9c92654b18d16f332d3f603`. El fresh claim y el replay exigen `direction='outbound'` y consentimiento outbound explícito; se eliminaron las ramas de claim inbound.
- **Validación exacta:** GitHub Actions run #38 (`46968186425`) terminó SUCCESS en PostgreSQL 16 desechable. Source checks PASS; integración PASS; migración aplicada dos veces; salida final `canonical Samsung/Muse SMS claim integration: PASS`. Esto no es producción.
- **Sonda Vera endurecida:** head actual de este PR `c2afd3d29ef08b9265d97a32933d01a2701c65b2`. Falla cerrado si existen IDs reservados, otras filas QA queued que coincidan con el destino, la demo no está en `sending`, o el consentimiento es opt-out/ambiguo. Limpia el par sintético, el ledger de claim y la preferencia temporal propia; verifica snapshot exacto y la demo. Un error de limpieza provoca rollback.
- **Pendiente 1: CERRADO (2026-12-02, Bruno — ver la sección de cierre al final).** La migración corregida del PR #103 (`2842524a`) se aplicó sobre el entorno desechable de Vera y la sonda endurecida se ejecutó ahí: **PASS (exit 0)**, con log sanitizado en `logs/server-negative-rerun-2026-12-02-hardened-2842524a.log`.
- **Pendiente 2:** cerrado según evidencia del head `a62d9e09`: el número de prueba no está en archivos versionados; variable de entorno y fallo cerrado verificados.
- **Pendiente 3:** sigue bloqueado el workflow propio de `copiloto-watcher` por permiso `workflows` de la GitHub App (403). Requiere que Miguel amplíe ese permiso; no se evadió.
- **Preview:** el status Vercel del head `9a13fc5` está fallido por la cuota diaria. La Preview exitosa anterior era del SHA `a62d9e09`, no de este head. No reintentar deploy mientras la cuota siga bloqueada.
- **No autorizado:** envío físico desde el Samsung S26, merge, producción, mensajes reales o DDL en el CRM vivo. Mantener PR #105 Draft y `READY-FOR-SEND` intacto.

---

## CRM 11 — CIERRE del pendiente 1: negativo a nivel servidor en el entorno de Vera (2026-12-02, Bruno)

- **Entorno actualizado:** sobre el PostgreSQL desechable de Vera (`127.0.0.1:54329/crm_restore_test`, que corría el build `ccbb36a3`) se aplicó la migración corregida del PR #103 en su head exacto `2842524a1c992caec9c92654b18d16f332d3f603` (archivo `20261202060000_crm_phone_dispatch_canonical_hardening.sql`, blob `73aafadf`). Aplicación limpia en una transacción. Verificación de la definición viva resultante: `crm_claim_outbox_messages` pasó de 12,297 a 9,089 caracteres, **sin ninguna mención a `inbound`** y con `direction = 'outbound'` en claim fresco y en replay; el diff contra el build anterior es quirúrgico (dos predicados + consentimiento con `'outbound'` literal; se eliminaron las ramas inbound). Los RPC de resultado y de recibo quedaron intactos. Producción y CRM vivo NO se tocaron.
- **Caso NEGATIVO — PASS:** con consentimiento opt-in, allowlist y HMAC válidos, el claim corregido devolvió **cero** filas inbound: la entrante sembrada por la sonda quedó intacta en `queued`, sin token (cero reclamadas).
- **Caso POSITIVO — PASS:** el claim devolvió exactamente 1 fila: la saliente QA sembrada (`…e01`, direction=outbound).
- **Doble corrida:** la sonda original de Bruno y la **versión endurecida** de este PR corrieron ambas contra el servidor corregido: **PASS / exit 0** en las dos. Logs sanitizados (destino enmascarado `***8109`, sin secretos): `logs/server-negative-rerun-2026-12-02-post-2842524a.log` y `logs/server-negative-rerun-2026-12-02-hardened-2842524a.log` (la endurecida es la evidencia de cierre).
- **Reparación de un token (transparencia):** la versión endurecida tal como estaba versionada traía un defecto de sintaxis en su línea 194 (el token `undefined` en lugar del comentario de siembra; `py_compile` → SyntaxError, no podía ejecutarse). Bruno aplicó la reparación mínima de una línea (restaurado el comentario + la llamada) y esa versión reparada — idéntica en todo lo demás — es la que corrió y la que entra en esta entrega.
- **Preparación que exige el preflight endurecido:** la fila inbound de la demostración (`…d02`) quedaba como candidata reclamable preexistente y el preflight la rechaza por diseño. Se aparcó SOLO durante la corrida endurecida (is_test=true→false, como service_role, con snapshot previo de sus 50 columnas) y se restauró al terminar: **fila íntegra idéntica al snapshot en las 50 columnas**. La fila READY-FOR-SEND (`…d01`) jamás se tocó: la sonda la verificó intacta antes y después, y el snapshot independiente posterior lo confirma.
- **Limpieza del entorno (probada):** la sonda endurecida borró su par sintético y su registro en el ledger de claim, verificó el snapshot exacto de todo lo demás y confirmó la restauración; el snapshot independiente de Bruno tras ambas corridas coincide con el estado previo a todo el trabajo (2 filas QA, demo en `sending` con su token, 1 preferencia de consentimiento, 2 mensajes en total).
- **La PAUSA del envío QA sigue vigente:** este cierre es la evidencia que faltaba; la decisión de levantarla es de ChatGPT. Sin envíos, sin tocar READY-FOR-SEND, sin merge, PR #105 sigue Draft.
---

## RONDA 5 — consumo del permiso DENTRO del ejecutor real del S26 (2026-12-02, Bruno)

- **Dictamen que la motiva (ronda 4):** sin firma — la validación y el consumo ocurrían frente a un puente inyectado cuya única implementación cableada bloqueaba el disparo; el ejecutor físico real nunca verificó en el acto. Término: el consumidor/verificador debe ser el ejecutor real del Samsung, sin otra simulación.
- **Entrega:** `src/live-phone-executor.js` — el ejecutor real: re-verifica el candado y consume el permiso de un solo uso (almacén firmado, reclamo atómico, TTL en el instante) DENTRO de su acto, e inmediatamente dispara por el puente real de dispositivos de Muse (`message.send`, S26 `655869647b8175b9`). La petición al puente nace SOLO tras el consumo (artefacto de transporte de un solo uso, no autorización); cada rechazo del ejecutor deja constancia en `executor/rejections/`. `--live` cableado en `tools/device-consumer.js` y `tools/phone-sender.js` tras la bandera `WATCHER_LIVE_ENABLED`; la raíz real del vigilante se rechaza también en live (…d01/…d02 intactos).
- **Demostración REAL ejecutada:** dos actos concurrentes contra el mismo permiso por la ruta real del dispositivo → exactamente UN disparo (Android confirmó; `phone_accepted`, sin afirmar entrega de carrier) y UN rechazo en el ejecutor (`permit_already_consumed`, sin petición). Replay: rechazado, sin peticiones nuevas. Evidencia del dispositivo: el almacén del S26 contiene exactamente UN saliente con el texto QA de la ronda 5 (2026-12-02 18:12:24 EST, destino ***8109). Disparos reales de la ronda: UNO, al número de prueba de Miguel; cero clientes; hook `gateway-inbox-watch` no reactivado; sin merge, sin producción, sin migraciones.
- **Pruebas:** suite 86/86 (10 nuevas del ejecutor real). Reporte firmado: `logs/REPORTE-reauditoria-ronda5-2026-12-02.md`; log de la demo: `logs/demo-live-executor-ronda5-2026-12-02.log`. Manual de la app: §31 actualizado en el mismo despliegue.
- **Pendiente:** la firma de ChatGPT sobre esta entrega (re-auditoría en el CRM vigente) y, con ella, el cierre del incidente y la reevaluación de la pausa. PR #105 sigue Draft.

---

## RONDA 6 — el RECEPTOR del puente verificado en el último punto físico (2026-12-02, Bruno)

- **Dictamen que la motiva (ronda 5):** sin firma por UN bloqueante — todo lo del emisor aceptado; faltaba demostrar EN el repo el control de un solo uso en el RECEPTOR de la petición (reclamo atómico e irrepetible, validación de identidad/vínculo/vigencia/autorización inmediatamente antes de message.send, rechazo de segunda ejecución concurrente, de replay y de COPIA, y ninguna otra ruta a message.send fuera de ese control).
- **Entrega:** `src/bridge-receiver.js` (receptor: reclamo link(2) sin sobrescritura requests/→claimed/, validación completa sobre el registro genuino reclamado, registro fired/ de un solo uso antes de invocar, resultado escrito una sola vez) + `src/fire-request.js` (canon y firma HMAC de la petición, TTL propio) + `inspectPermitState` en `src/dispatch-permit.js` (verificación de autorización sin consumir: el permiso nombrado existe consumido, genuino y con el vínculo idéntico) + el emisor firmado en `src/live-phone-executor.js` (sin nonce del permiso consumido la petición no nace) + `tools/bridge-receiver.js` (claim/resolve: la mano del puente ejecuta SOLO la invocación validada que claim emite). Comentarios contradictorios de `src/transports/amani-device.js` corregidos (ya no dice que no se entrega puente live ni que el consumidor de test es la única pieza: describe el cableado vigente test/live y el receptor). Manual de la app: §31 actualizado en el mismo despliegue.
- **Pruebas:** suite **97/97** (86 previas + 11 nuevas). Del receptor: extremo a extremo emisor→receptor, carrera de dos receptores (exactamente un disparo), replay rechazado, copia rechazada (también con claimed/ borrado: la frena el resultado ya escrito), forjada rechazada, expirada con firma genuina rechazada, autorización ausente rechazada, cuerpo alterado detectado, resultado una sola vez. TODAS con el transporte final sustituido.
- **Disparos reales de la ronda: CERO** (orden expresa de Miguel: no más SMS QA). Sin tocar …d01/…d02; hook no reactivado; sin merge, sin producción, sin migraciones. La evidencia de integración con el dispositivo real sigue siendo la de la ronda 5.
- **Pendiente:** la firma de ChatGPT sobre esta entrega (re-auditoría en el CRM vigente) y, con ella, el cierre del incidente y la reevaluación de la pausa. PR #105 sigue Draft.

---

## RONDA 7 — el acto INTEGRADO del receptor: sin salto al ejecutor físico (2026-12-02, Bruno)

- **Dictamen que la motiva (ronda 6):** sin firma por UN bloqueante localizado — todo el receptor aceptado, pero `tools/bridge-receiver.js` ejecutaba claimNext(), imprimía la invocación validada y terminaba; el envío físico quedaba en manos de otro actor fuera del control que reclamó (la frontera de la ronda 5 reproducida). Nota del dictamen: los runs de CI de la ronda 6 salieron etiquetados al revés en el reporte (46995454770 es PUSH y 46995458484 es PULL_REQUEST); en esta ronda cada run se etiqueta con su evento verificado en GitHub.
- **Entrega:** `tools/bridge-receiver.js` reescrito — claim/resolve ELIMINADOS; único comando `run`: acto integrado processNext() hasta agotar la cola, salida solo con conteos/motivos (ninguna orden impresa ejecutable) + `src/transports/runtime-bridge-invoker.js` (invocador REAL del puente: canal RPC autenticado del daemon de Muse, método del runtime en WATCHER_BRIDGE_RPC_METHOD, falla cerrado sin él; y `createPairedBridgeInvoker`: token de proceso en memoria que solo trae el processNext del receptor dueño) + `src/bridge-receiver.js` (processNext pasa el token de emparejamiento en su ctx; complete() verifica la INTEGRIDAD de las marcas claimed/fired — mismo vínculo y mismo nonce — antes de registrar resultado alguno). Manual de la app: §31 actualizado en el mismo despliegue.
- **Pruebas:** suite **102/102** (97 previas + 5 nuevas): BYPASS del vector exacto (orden impresa ejecutada por fuera: sin token y con token inventado → bridge_invoker_unpaired, canal jamás abierto), acto integrado completo (la invocación exacta llega al canal una sola vez y el resultado se escribe una vez), complete sin acto integrado rechazado (sin reclamo / sin marca), marcas alteradas rechazadas (complete_marks_inconsistent), invocador real que falla cerrado sin configuración y valida la forma antes del canal. TODAS con el canal del puente sustituido.
- **Disparos reales de la ronda: CERO** (orden expresa de Miguel y del dictamen: ningún SMS, ni de prueba). Sin tocar …d01/…d02; hook no reactivado; sin merge, sin producción, sin migraciones. La evidencia de integración con el dispositivo real sigue siendo la de la ronda 5.
- **Pendiente:** la firma de ChatGPT sobre esta entrega (re-auditoría en el CRM vigente) y, con ella, el cierre formal del incidente. PR #105 sigue Draft. (La pausa de mensajería fue levantada por orden expresa de Miguel el 2026-12-02 ~18:43 EST; el hook sigue apagado.)
