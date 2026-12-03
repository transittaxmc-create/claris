# Vigilante de despacho SMS del CRM — Copiloto V7

El vigilante consume la cola de salida **aprobada** del CRM y despacha los SMS
desde el teléfono de Miguel (Samsung S26 Ultra) **con Amani en el lazo**.
Aprobar un mensaje en el CRM lo pone en la cola (`send_state='queued'`) y esa
aprobación ES la autorización de envío de Miguel: nada sale sin ella.

Construido contra el contrato canónico del PR #103 **con la corrección
vinculante de Miguel (2026-12-02)**: el claim es **outbound-only** — ningún
mensaje entrante se reclama para despacho, ni con consentimiento, allowlist y
HMAC válidos. (El SHA ccbb36a3 del PR, que admitía `direction in
('inbound','outbound')`, quedó invalidado para firma; cuando exista el SHA
nuevo, este vigilante ya cumple el predicado corregido.)

## Cómo corre el lazo

```
CRM (Supabase)                Vigilante (este repo)              Amani + S26 Ultra
──────────────                ─────────────────────              ─────────────────
crm_messages          claim   src/watcher.js                     lee outbox/*.json
status='approved'  ─────────► crm_claim_outbox_messages          envía el SMS desde
send_state='queued'           (RPC, service_role)                el teléfono
                                   │ escribe send job
                                   ▼
                              outbox/<id>.json ────────────────► (envío manual
                                   ▲                              asistido)
                                   │ deja resultado
                              inbox/<id>.result.json ◄────────────
                                   │ registra desenlace
crm_messages          result       ▼
send_state='sent'   ◄───────── crm_record_outbox_dispatch_result
o 'failed'                     trabajo → outbox/done/
```

1. **Claim** — `crm_claim_outbox_messages` (service_role, vía PostgREST
   `/rest/v1/rpc/...`). Cada ciclo genera un `request_id` UUID y un
   `request_hash` (sha256 del JSON canónico de los parámetros del claim:
   dueño, dispositivo, modo, allowlist normalizada, límite). La intención del
   claim se persiste en `logs/watcher-state.json` **antes** de llamar: si el
   proceso muere entre la respuesta del RPC y la escritura de los trabajos,
   al reiniciar se repite el mismo `request_id` y el servidor hace *replay*
   de la reclamación original — nunca se reclama dos veces.
2. **Guardas locales** (defensa en profundidad sobre las del servidor): la
   fila debe venir `send_state='sending'` con token UUID; si expone
   `direction` debe ser `'outbound'`; destino y texto no vacíos; en modo test
   el destino normalizado debe estar en la allowlist; el destino **nunca**
   puede estar en la lista de protegidos del entorno (Mr. Shah jamás recibe
   mensajes, aunque el claim lo devolviera). Una fila bloqueada no se envía:
   se registra `'failed'` con el motivo `watcher_guard:...` y queda
   constancia en `outbox/review/`.
3. **Send job** — `outbox/<message_id>.json` con destino, texto aprobado,
   token de claim y estado. Escritura atómica (tmp + rename): un corte a
   mitad nunca deja un archivo a medias.
4. **Envío** — lo hace Amani desde el S26 Ultra pareado. El vigilante no puede
   (ni debe) mandar el SMS solo.
5. **Resultado** — Amani deja `inbox/<message_id>.result.json`:
   ```json
   { "message_id": "…", "claim_token": "…",
     "outcome": "phone_accepted" | "phone_failed",
     "error": "…", "provider_message_id": null,
     "reported_at": "2026-12-02T…" }
   ```
   El vigilante valida que el token coincida con el del trabajo y registra
   con `crm_record_outbox_dispatch_result`: `phone_accepted → 'sent'`,
   `phone_failed → 'failed'` + error. **Para SMS jamás se afirma entrega de
   carrier**: el RPC de recibos (`crm_record_phone_delivery_receipt`) no se
   llama nunca desde aquí — un envío local del teléfono no prueba que el
   carrier haya entregado.
6. **Reintentos sin reenvío** — si el registro del resultado falla, el trabajo
   queda `record_failed` y el siguiente ciclo reintenta **solo el registro**;
   el SMS no se vuelve a mandar.

Estados de un trabajo: `awaiting_phone_send → send_reported →
result_recorded` (→ `outbox/done/`), con desvíos a `record_failed`,
`blocked_by_guard` y constancia en `outbox/review/`. Resultados sin trabajo
válido van a `inbox/rejected/`; los registrados, a `inbox/processed/`.

## Contrato que implementa

- **Claim**: `crm_claim_outbox_messages(p_user_id, p_device_id, p_limit,
  p_request_id, p_request_hash, p_test_mode, p_allowed_phones)` — solo
  service_role; el servidor impone dueño, `status='approved'`,
  `send_state='queued'`, canal SMS, lane `sms_transport`, dirección
  **outbound** con consentimiento (opt-in sin opt-out), bloqueo de contactos
  protegidos en el claim, separación `is_test` y allowlist obligatoria en
  modo test (falla cerrado: `dispatch_test_allowlist_required`).
  *Nota:* el RPC no devuelve `direction/status/lane/is_test` en su resultado;
  el servidor los impone y el vigilante verifica todo lo observable.
- **Result**: `crm_record_outbox_dispatch_result(p_user_id, p_message_id,
  p_dispatch_claim_token, p_device_id, p_outcome, p_provider_message_id,
  p_error)` — el RPC **ya existe** en la cadena (migración
  `20261201171000_crm_message_phone_dispatch_claims.sql`); NO se crea ni se
  duplica aquí. **Confirmado en vivo por Vera** (reporte
  `~/workspace/restore-test-crm/REPORTE.md`, §4): outcomes
  `{'sent','failed','indeterminate'}`; `'sent'` exige `provider_message_id`
  (`dispatch_provider_message_id_missing`); `'failed'`/`'indeterminate'`
  exigen error (`dispatch_failure_reason_missing`); otro valor →
  `dispatch_outcome_invalid`; replay idéntico → `alreadyProcessed`; desde
  `'indeterminate'` se puede resolver después a `'sent'`/`'failed'`.
- **Mapeo de outcomes** (`src/outcomes.js`): el teléfono reporta
  `phone_accepted` / `phone_failed` / `phone_unconfirmed`. Aceptado **con**
  identificador de proveedor → `'sent'` con ese id. Aceptado **sin**
  identificador → `'indeterminate'` con la explicación (jamás se inventa un
  id ni se afirma `'sent'` sin él). No confirmado → `'indeterminate'`.
  Fallo → `'failed'` con el error. La validación de estas reglas es local
  y previa a la llamada, con los mismos mensajes de error del servidor.
- **Verificación posterior al claim**: la respuesta del claim no expone
  `direction/status/lane/is_test`. Antes de crear un send job, el vigilante
  lee la fila reclamada (`verifyClaimedRow`: lectura PostgREST con
  service_role en producción; lectura SQL en la demostración) y funde esos
  campos en las guardas. Si la fila no es `outbound` verificada — o la
  verificación no es posible — **no se crea send job** y el bloqueo se
  registra como `'failed'` con motivo `watcher_guard:...` (la constancia
  queda en `outbox/review/`). Así, ni un servidor con el defecto de
  `ccbb36a3` (claim que admitía inbound) puede hacer que un entrante se
  despache por este vigilante.
- **HMAC** (`src/hmac.js`): espejo de `lib/crm/phone-dispatch-security.ts` —
  `HMAC-SHA256(secret, timestamp + "." + requestId + "." + cuerpo)`, ventana
  ±300 s, requestId UUID, secreto ≥ 32, comparación en tiempo constante. Es el
  contrato de la ruta HTTP de despacho de main; el firmante está probado
  contra un vector calculado independientemente (Python) y contra un puerto
  fiel del verificador TS. El camino canónico del vigilante es RPC directo
  con service_role; el firmante queda listo para cuando el lazo pase por la
  ruta HTTP.
- **Normalización de teléfono** (`src/phones.js`): espejo de
  `crm_normalize_phone_for_dispatch` — solo dígitos, 10 dígitos → prefijo
  `1`, válido 8–15.

## Variables de entorno (ver `.env.example`)

Obligatorias: `SUPABASE_CRM_URL`, `SUPABASE_CRM_SERVICE_KEY`,
`CRM_PHONE_DISPATCH_OWNER_ID` (UUID), `WATCHER_DEVICE_ID`.
Modo test (defecto): `WATCHER_TEST_MODE=true` + `WATCHER_ALLOWLIST` con
dígitos separados por coma. El modo live está **bloqueado por defecto**:
exige `WATCHER_TEST_MODE=false` **y** `WATCHER_LIVE_ENABLED=true`.
`WATCHER_PROTECTED_PHONES` añade la lista local de protegidos.
`QA_TEST_PHONE` es solo de la demostración aislada y de la sonda del
negativo a nivel servidor: el destino QA del entorno desechable, jamás
escrito en archivos del repo; sin ella, ambas herramientas fallan
cerrado (exit 2).
Sin variables el arranque **falla cerrado** con el motivo. Ningún secreto se
escribe en código ni en logs (los logs enmascaran el teléfono: `***2222`).

## Uso

```bash
npm test            # 52 pruebas: HMAC, hash, teléfonos, config, guardas, outcomes, ciclo con mock, candado de despacho, puerta obligatoria
npm run demo        # ciclo completo en seco contra el mock, en directorios temporales
QA_TEST_PHONE=<dígitos> npm run demo:live
                    # demostración aislada contra el entorno desechable de Vera
                    # (SQL directo); sin QA_TEST_PHONE falla cerrado (exit 2)
QA_TEST_PHONE=<dígitos> /home/hatch/workspace/tools/venv/bin/python tools/server-negative-rerun.py
                    # sonda del negativo A NIVEL SERVIDOR (ver tools/server-negative-rerun.md)
node src/watcher.js --once    # un ciclo (requiere env; modo supabase por defecto)
node src/watcher.js           # lazo continuo con WATCHER_POLL_MS
WATCHER_RPC_MODE=mock node src/watcher.js --once   # ciclo contra el mock (sin red)
```

El destino de la demostración y de la sonda sale del entorno
(`QA_TEST_PHONE`): ningún archivo versionado contiene el número real de
prueba, y sin la variable ambas herramientas fallan cerrado antes de
tocar la base.

## Candado de despacho — una autorización = un ejecutor = un intento

El claim del servidor protege la fila; el **candado** (`src/dispatch-lock.js`)
protege el disparo. Lección del incidente 2026-12-02: el registro QA ya
estaba reclamado una vez, pero dos ejecutores ejecutaron el paso de envío
y el teléfono despachó el mismo texto dos veces (16:37:39 y 16:38:02 EST).

**La puerta es obligatoria dentro del propio vigilante** (corrección de
los bloqueantes de la auditoría de ChatGPT sobre `fb81d470`): el send job
no existe hasta que el candado está adquirido. En `processClaims`, el
último punto antes de crear el trabajo, el vigilante adquiere la
autorización como ejecutor `watcher:<deviceId>` y el trabajo nace con su
`dispatch_attempt_id`; si el candado lo posee otro (o ya cerró), NO se
crea el trabajo y la abstención queda escrita. `createWatcher` crea el
candado sobre la raíz de la cola cuando no se le aporta uno: no existe
configuración del vigilante que despache sin puerta. Único matiz: si el
candado abierto es del propio vigilante y aún no existe trabajo, es la
ventana de caída entre adquirir y escribir — el vigilante adopta SU
intento (ningún envío pudo ocurrir sin trabajo); jamás adopta el de otro.

Regla sin excepciones para ejecutores externos: **ningún ejecutor llama
a `message.send` para un trabajo de despacho del CRM sin que exista el
candado de esa autorización** por la puerta única
(`tools/dispatch-gate.js`):

```bash
node tools/dispatch-gate.js acquire --authorization <message_id> --executor <id>
#   exit 0 → eres EL dueño; envía UNA vez y cierra con complete.
#   exit 3 → ABSTENCIÓN registrada: otro ejecutor es el dueño (o la
#            autorización ya cerró). NO envíes.
node tools/dispatch-gate.js complete --authorization <id> --attempt <attempt_id> --outcome <phone_accepted|phone_failed|phone_unconfirmed>
node tools/dispatch-gate.js status --authorization <id>   # candado + ledger
```

- La adquisición es una creación atómica `O_EXCL` de
  `locks/<message_id>.json`: en una carrera simultánea gana exactamente
  uno; los demás se abstienen y su abstención queda escrita en
  `locks/abstentions/` y en el ledger append-only `locks/ledger.jsonl`
  (autorización, ejecutor, intento y resultado por evento).
- Un candado **cerrado** es permanente: ningún reintento vuelve a enviar
  esa autorización. Un candado **abierto sin cerrar** (dueño caído a mitad)
  es ambiguo — nadie toma el relevo automáticamente; queda para revisión
  humana. Registrar el resultado sí es reintentable e idempotente; enviar,
  jamás.
- El vigilante participa con falla cerrada: **todo resultado debe traer
  el `attempt_id` Y el `executor_id` dueños del candado** — sin
  `attempt_id` se rechaza, sin `executor_id` (o vacío) se rechaza
  (ronda 2 de la auditoría, 2026-12-02: la identidad del ejecutor debe
  demostrarse siempre; omitir el campo no equivale a coincidir), sin
  candado (la puerta fue saltada) se rechaza, y un intento o un
  ejecutor que no coincidan exactamente con el candado se rechazan (el
  archivo va a `inbox/rejected/` y el RPC no registra nada).
  Al registrar el desenlace, el vigilante cierra el candado SOLO con el
  `attempt_id` validado del trabajo — jamás con uno leído del propio
  candado; si el trabajo no trae intento validado, el candado queda
  abierto (sigue bloqueando) y el hecho se anota.
- La cola de la demostración usa su propia raíz: `--base demo-live`.

### El sender — la puerta en el paso físico de envío

El candado al crear el trabajo no basta: el disparo ocurre después y
en otro paso. **`src/sender.js` es el único componente autorizado a
invocar el transporte**, y el **consumidor real**
(`src/device-consumer.js`) es la única pieza que invoca el puente del
dispositivo (`message.send`): el sender comprueba el MISMO candado
inmediatamente antes del disparo, con falla cerrada:

1. el trabajo existe, está en `awaiting_phone_send` y trae su vínculo
   de despacho (`dispatch_attempt_id` + `dispatch_executor_id`);
2. el sender actúa como el ejecutor designado del trabajo — otro
   ejecutor no puede disparar el trabajo ajeno;
3. **reclamación exclusiva del disparo**: crea `outbox/<id>.sendclaim`
   con `O_EXCL`; si ya existe, otro sender ya disparó (o está
   disparando) y este se abstiene — dos senders en carrera sobre el
   mismo trabajo producen exactamente UN envío;
4. el candado existe, sigue `acquired` y su attempt/executor coinciden
   exactamente con los del trabajo.

Solo tras verificar el candado, el sender acuña un **permiso de un
solo uso** (`src/dispatch-permit.js`) en el **almacén firmado** de la
cola (`permits/`): registro con firma HMAC-SHA256 sobre su contenido,
atado a (`message_id`, `attempt_id`, `executor_id`), con caducidad
corta (120 s). El sender NO lo consume: lo consume el **consumidor
real** (`src/device-consumer.js`) — la única pieza que invoca
`message.send` — que en el mismo acto y proceso del disparo
re-verifica el candado (sigue `acquired`, attempt/executor exactos) y
consume el permiso reclamándolo por rename atómico y validando
firma, atadura y TTL sobre el registro genuino, en ese instante. Sin
permiso genuino, vigente y sin usar, el consumidor se niega y el
puente físico jamás se toca (falla cerrada por construcción). Un
permiso forjado, reusado, caducado o de otra autorización se rechaza
siempre — y toda presentación consume el registro, acierte o falle.

El camino real del teléfono (Amani, S26 Ultra) corre como **UN SOLO
ACTO** con `tools/phone-sender.js send`: autorizar → reclamar el
disparo → verificar el candado → acuñar el permiso en el almacén
firmado → el **consumidor real** re-verifica el candado, consume el
permiso y dispara → el resultado se escribe en `inbox/` declarando
siempre `attempt_id` + `executor_id`. El flujo de dos fases
(`authorize`/`report`) de la ronda 2 **ya no existe**, y el traspaso
por archivos (instrucción/desenlace con eco de nonce) de la ronda 3
**fue eliminado**: ningún comando deja una autorización «lista para
enviar» en manos de otro actor, y ningún actor queda en posesión de
una autorización ya consumida. La mano física dispone además de
`tools/device-consumer.js fire --envelope <sobre.json>`: la
herramienta del consumidor, única vía de disparo entre procesos —
recibe solo el sobre (con el nonce) y ejecuta en su propio proceso la
misma re-verificación + consumo + invocación, con el secreto
compartido `WATCHER_PERMIT_SECRET`. El adaptador
`src/transports/amani-device.js` modela la superficie real del
dispositivo (evidencia leída el 2026-12-02 del puente
`655869647b8175b9`: comando `message.send`, permisos `sms` y
`sms_send` concedidos) y delega el disparo en el consumidor a través
de un puente inyectado en la costura final de invocación:

- **Puente de modo test** (`createBlockingTestBridge`, el de por
  defecto): valida la invocación contra la superficie real, la
  registra como evidencia y devuelve `blocked_test_mode` **sin tocar
  el dispositivo** — el camino real se ejerce hasta el punto de
  invocación y el disparo queda bloqueado en el último tramo.
- **Puente vivo: NO se entrega en esta corrección.** El modo live de
  las herramientas sigue bloqueado por bandera
  (`WATCHER_LIVE_ENABLED`) y, además, sin puente vivo cableado
  (`live_bridge_not_wired`): ningún disparo real puede salir de
  estas herramientas.

El resultado del dispositivo se traduce sin inventar evidencia:
`sent` → `phone_accepted` (Android aceptó; **jamás** entrega de
carrier), `sms_send_unconfirmed`/timeout → `phone_unconfirmed` (pudo
salir; no se reintenta), fallo/rechazo → `phone_failed`. Un ejecutor
que nunca adquiere — el bypass físico del incidente — queda
bloqueado en este camino con cero envíos (pruebas adversariales en
`tests/dispatch-adversarial.test.js`, de la puerta física en
`tests/dispatch-physical-gate.test.js` y del consumidor real — en
proceso y como proceso separado — en
`tests/device-consumer.test.js`).

**Alcance exacto de la exclusión (punto 4).** La **autorización**
(la fila del CRM) tiene exclusión atómica entre hosts del lado
servidor: el claim canónico de PostgreSQL entrega el token de la
fila a UN solo reclamante y el RPC de resultado solo acepta el
desenlace del poseedor del token — ese es el mecanismo atómico
compartido entre hosts, para la autorización. El **disparo** tiene
un único punto en esta arquitectura: esta cola compartida, donde el
vigilante adquiere al crear, el sender verifica y reclama el disparo
al enviar (`O_EXCL`, probado con carreras de ejecutores y de
senders) y el vigilante valida al registrar; y el permiso firmado
hace que ni un proceso con acceso al consumidor pueda disparar sin
que el consumidor mismo re-verifique el candado y consuma un permiso
genuino, vigente y sin usar en el acto del disparo. Lo que **NO** se afirma: dos
hosts de despacho independientes, cada uno con su PROPIA raíz de
cola, no quedan excluidos entre sí por archivos locales — esa
configuración no es la desplegada ni está soportada. El teléfono
nunca origina un despacho por su cuenta: todo envío nace como
trabajo en LA cola compartida, y un sender sobre otra raíz sin el
candado del trabajo **falla cerrado** en vez de enviar.

## Demostración aislada en el entorno desechable (ejecutada 2026-12-02)

Entorno de Vera: PostgreSQL local `127.0.0.1:54329`, base
`crm_restore_test`, cadena completa de migraciones aplicada y la
exportación verificada restaurada (12 tablas, 161/161 filas). El vigilante
corrió contra ese entorno llamando las funciones canónicas directamente
por SQL (`src/sql-rpc.js` + `tools/pg_rpc.py`): ese es el nivel RPC; el
transporte REST ya está probado con mocks y contra stub de red.

Resultado (log sanitizado completo en `logs/demo-live-2026-12-02.log`):
- Fila QA outbound `[QA-TEST]` (aprobada, opt-in, allowlist = número de
  prueba de Miguel): **reclamada** (`send_state='sending'`, token presente)
  y send job creado → **READY-FOR-SEND**.
- Fila QA inbound `[QA-TEST]` sembrada a propósito: el build del servidor
  aplicado en este entorno (`ccbb36a3`, invalidado para firma) la devolvió
  en el claim; la **verificación posterior al claim del vigilante la
  bloqueó** (`direction_not_outbound:inbound`): sin send job, sin envío, y
  el bloqueo registrado. La fila se devolvió después a su estado sembrado
  (`queued`) en la base desechable, con el antes/después en el log.
- **Pendiente (paso de Amani):** el envío físico desde el S26 Ultra al
  número de prueba y el registro del desenlace con el outcome que
  corresponda. Hasta que eso ocurra, la demostración está en
  READY-FOR-SEND: nadie afirma que el Samsung despachó todavía.
- **Pendiente (servidor):** el head corregido de ChatGPT con el predicado
  outbound-only en el claim; este entorno aún corre el build `ccbb36a3`.
  Con precisión expresa: **esta demostración vale como prueba de la
  guarda del vigilante, NO como prueba del predicado outbound-only del
  servidor** — fue la guarda local la que bloqueó la inbound que el
  servidor devolvió. El negativo a nivel servidor queda **agendado**: la
  re-corrida está preparada en `tools/server-negative-rerun.py`
  (documentada en `tools/server-negative-rerun.md`) y se ejecutó el
  2026-12-02 contra el entorno actual con el veredicto esperado
  **FAIL** (el claim del servidor devolvió las filas inbound; log en
  `logs/server-negative-rerun-2026-12-02.log`). Se cierra re-corriendo la
  sonda cuando el head corregido aterrice en este entorno.

Nada de esto toca la base viva ni envía mensajes reales a clientes: el
único destino de la demostración es el número de prueba de Miguel.

---

## Ronda 5 — la puerta DENTRO del ejecutor real del S26 (2026-12-02)

Dictamen de la ronda 4: la validación y el consumo del permiso ya
vivían en el consumidor, pero frente a un puente inyectado cuya única
implementación cableada era la de test (bloquea el disparo). El
ejecutor físico real — la ruta real de envío del S26 por el puente de
dispositivos de Muse, `message.send` sobre `655869647b8175b9` — nunca
verificó ni consumió en el acto. Sin firma.

**El ejecutor real (`src/live-phone-executor.js`):** un solo acto, un
solo proceso, una sola función. (1) Re-verifica el candado en el
instante del acto (adquirido, intento y ejecutor exactos). (2) CONSUME
el permiso de un solo uso en el almacén firmado — reclamo atómico por
rename, firma/atadura/TTL validados sobre el registro genuino en ese
instante; si no valida (ausente, forjado, vencido, de otro vínculo o
ya consumido) NO hay disparo y el rechazo queda escrito como
constancia en `executor/rejections/`. (3) Solo tras el consumo crea la
petición de disparo al puente real (`executor/requests/`, id de un
solo uso que el resultado debe ecoar) y espera el resultado crudo: la
petición es un artefacto de transporte posterior al consumo, NO una
autorización — sin consumo genuino no existe, y ningún actor puede
reutilizarla. Dos actos concurrentes contra el mismo permiso:
exactamente uno pasa del paso 2; el otro jamás crea una petición.

**Cableado:** `tools/device-consumer.js fire --live` y
`tools/phone-sender.js send --live` (ambos exigen
`WATCHER_LIVE_ENABLED=true`) usan el ejecutor real; el modo test sigue
con el puente bloqueante y el consumidor de la ronda 4. Ni en live se
opera sobre la raíz real del vigilante: los registros QA …d01/…d02 no
se tocan en ningún modo.

**Demostración con el ejecutor REAL** (`tools/demo-live-executor-race.js`,
cola desechable, destino = número de prueba de Miguel, ***8109): dos
procesos reales de la herramienta del consumidor, a la vez, contra el
MISMO sobre sellado → acto A: disparó (Android confirmó el envío;
aceptación del teléfono, jamás entrega de carrier) — acto B: rechazado
EN el ejecutor (`permit_already_consumed`), sin petición de disparo.
Peticiones creadas: exactamente 1. Replay posterior con el mismo
sobre: rechazado igual, sin peticiones nuevas. Evidencia del lado del
dispositivo: el almacén de mensajes del S26 muestra EXACTAMENTE UN
saliente con el texto de la ronda 5 (2026-12-02 18:12:24 EST).
Disparos reales de la ronda: **UNO**, al número de prueba de Miguel;
cero a clientes. Log sanitizado:
`logs/demo-live-executor-ronda5-2026-12-02.log`; reporte firmado:
`logs/REPORTE-reauditoria-ronda5-2026-12-02.md`. Suite: **86/86**
(76 previas + 10 del ejecutor real: carrera, replay, forjado, atadura,
TTL en el ejecutor, candado cerrado antes del acto, puente de
encuentro real, cableado live de las herramientas).

---

## Ronda 6 — el RECEPTOR del puente, verificado en el último punto físico (2026-12-02)

Dictamen de la ronda 5: todo lo del emisor quedó aceptado (head, CI,
86/86, candado, permiso HMAC consumido dentro del ejecutor real,
evidencia del único SMS QA), pero NO hubo firma por UN bloqueante:
en el repo no estaba demostrado que el RECEPTOR de la petición — el
componente que físicamente ejecuta `message.send` — reclamara y
consumiera la petición de forma atómica e irrepetible, validara
identidad, vínculo, vigencia y autorización inmediatamente antes
del disparo, rechazara una segunda ejecución concurrente, rechazara
replay o COPIA tras el primer disparo, y no tuviera otra ruta a
`message.send` fuera de ese control.

**El receptor (`src/bridge-receiver.js`):** un acto por petición.
(1) RECLAMO atómico con `link(2)`: `executor/requests/{id}.json` →
`executor/claimed/{id}.json`; si el destino ya existe, el reclamo
falla con EEXIST (nunca sobrescribe) — dos receptores concurrentes:
exactamente uno reclama. Una COPIA re-creada en `requests/` muere en
el mismo EEXIST, porque `claimed/` es permanente. (2) VALIDACIÓN
sobre el registro genuino reclamado, inmediatamente antes del
disparo: identidad (kind y request_id = nombre del archivo), firma
HMAC de la petición (canon de `src/fire-request.js`: petición, nonce
del permiso ya consumido, vínculo, dispositivo, destinatario y
SHA-256 del cuerpo), invocación exacta contra la superficie real,
hash del cuerpo recomputado, vigencia firmada de la petición (TTL
propio) y AUTORIZACIÓN: el permiso nombrado debe existir CONSUMIDO
en el almacén firmado, con su firma genuina y el vínculo idéntico
(`inspectPermitState` en `src/dispatch-permit.js`). Todo rechazo
deja constancia en `executor/receiver-rejections/` y la petición
queda muerta en `claimed/`. (3) REGISTRO DE DISPARO de un solo uso
antes de invocar: `executor/fired/{id}.json` con flag `wx` — si ya
existe, no hay disparo; y si el resultado ya existe, tampoco
(`result_already_written`: es lo que frena una copia aunque alguien
borre el reclamo). (4) El transporte final se invoca UNA vez y el
resultado se escribe UNA sola vez (`executor/results/{id}.json`,
`wx`, ecoando el id). La petición del emisor ahora nace FIRMADA:
`createBridgeRendezvousFire` exige el secreto compartido y el nonce
del permiso consumido — sin nonce, la petición no nace.

**La mano del puente** opera solo por `tools/bridge-receiver.js`:
`claim` corre reclamo+validación y emite la invocación validada (y
solo esa); la mano la ejecuta por el puente de dispositivos y
devuelve el crudo con `resolve`, que lo escribe una sola vez. Sin
validación no hay invocación que ejecutar.

**Sin otra ruta a message.send (inventario del repo):** el
consumidor sellado de test (`src/device-consumer.js`) solo está
cableado al puente bloqueante, que estructuralmente no envía; el
ejecutor real (`src/live-phone-executor.js`) no puede invocar el
dispositivo: su único paso de disparo escribe la petición firmada y
espera el resultado; el sender llega al transporte solo a través de
esos consumidores; y el receptor es la única pieza que toma una
petición y la lleva al transporte final. Toda ruta física termina en
el reclamo+validación del receptor.

**Pruebas (SIN ningún disparo real — orden expresa de Miguel):**
suite **97/97** (86 previas + 1 del encuentro sin firma + 10 del
receptor: extremo a extremo emisor→receptor con transporte
sustituido, carrera de dos receptores, replay, copia — también con
`claimed/` borrado —, forjada, expirada con firma genuina,
autorización ausente, cuerpo alterado, resultado una sola vez,
cableado de la herramienta). Log:
`logs/receptor-ronda6-2026-12-02.log`; reporte firmado:
`logs/REPORTE-reauditoria-ronda6-2026-12-02.md`. Disparos reales de
la ronda: **CERO**. La evidencia de integración con el dispositivo
real sigue siendo la de la ronda 5 (un SMS QA al número de prueba).

---

## Ronda 7 — el acto INTEGRADO: la invocación física detrás del receptor, sin salto (2026-12-02)

Dictamen de la ronda 6: el receptor y todo su control quedaron
aceptados (reclamo atómico, validación HMAC, autorización, TTL,
marca fired/, rechazo de replay/copia/concurrencia en el harness,
97/97, CI verde), pero NO hubo firma por UN bloqueante localizado:
`tools/bridge-receiver.js` ejecutaba `claimNext()`, IMPRIMÍA la
invocación validada en JSON y TERMINABA — no ejecutaba
`processNext()` ni proporcionaba `invokeDevice()`. El envío físico
quedaba en manos de OTRO actor, separado del control que reclamó la
petición (claim imprime una orden → otro actor la ejecuta en Muse →
resolve registra el resultado): la frontera de la ronda 5,
reproducida un nivel más abajo.

**El cierre del salto (solo esto cambia):**

1. **La herramienta ejecuta SOLO el acto integrado.** Los comandos
   `claim`/`resolve` ya no existen. El único comando es `run`:
   construye el receptor con el invocador REAL del puente y ejecuta
   `processNext()` hasta agotar la cola — reclamo atómico →
   validación completa → marca `fired/` → invocación física →
   resultado escrito una sola vez, TODO en el mismo proceso y el
   mismo acto por petición. Su salida pública son solo conteos y
   motivos por request_id: **jamás imprime una invocación, un
   destinatario ni un cuerpo**. No existe ninguna orden impresa
   ejecutable por otro actor.
2. **El invocador real del puente** (`src/transports/
   runtime-bridge-invoker.js`): la invocación validada se entrega al
   puente de dispositivos de Muse por su canal real — el RPC
   autenticado del daemon (`hatch-ws-client ws rpc`; el cliente
   exige la credencial del runtime, JARVIS_JWT_TOKEN, que solo posee
   el runtime que opera el puente) — con el método que el runtime
   nombra en `WATCHER_BRIDGE_RPC_METHOD`. Sin método, la herramienta
   falla cerrado al arrancar: no reclama nada y no improvisa ningún
   canal alternativo. El invocador re-valida la forma de la
   invocación antes de abrir el canal.
3. **Emparejamiento en proceso:** el receptor crea por proceso un
   token aleatorio que vive solo en su memoria (nunca se imprime,
   nunca se escribe a disco) y el invocador emparejado
   (`createPairedBridgeInvoker`) solo ejecuta si la llamada trae ese
   token exacto — la única llamada que lo trae es el `processNext()`
   del receptor dueño del token. Una orden impresa por fuera (el
   vector exacto del dictamen) no trae token ni instancia
   emparejada: el invocador se niega (`bridge_invoker_unpaired`) y
   el canal jamás se abre.
4. **`resolve` ya no existe como vía separada, y `complete()` quedó
   endurecido:** además de exigir reclamo y marca, verifica la
   INTEGRIDAD de ambas marcas — el registro `fired/` debe ser
   coherente con el registro reclamado (mismo vínculo
   message/attempt/executor y mismo nonce del permiso); marcas
   fabricadas o alteradas por fuera del acto integrado no registran
   ningún resultado (`complete_marks_inconsistent`).

**Inventario auditado de llamadas físicas a `message.send` en el
repo (ronda 7):**

| Pieza | Qué hace con message.send | Clasificación |
|---|---|---|
| `src/bridge-receiver.js` (`processNext`) | Invoca el transporte final tras reclamo+validación+marca | **PASA por el receptor integrado** — la única vía física viva |
| `src/transports/runtime-bridge-invoker.js` | Entrega la invocación validada al canal RPC del puente; emparejado por token al receptor | **PASA por el receptor integrado** — solo lo alcanza su processNext |
| `tools/bridge-receiver.js` (`run`) | Construye receptor+invocador emparejado y ejecuta processNext | **PASA por el receptor integrado** — ningún otro comando existe |
| `src/device-consumer.js` (`executeSealedSend`) | Invoca su `invokeDevice` tras candado+consumo | Estructuralmente no envía en el cableado despachado: su única implementación cableada en las herramientas es el puente bloqueante de test |
| `src/transports/amani-device.js` | Construye la invocación exacta y mapea resultados; su puente de test BLOQUEA el disparo | Estructuralmente no envía |
| `src/live-phone-executor.js` | Su único paso de disparo es el encuentro firmado: escribe la petición y espera el resultado | Estructuralmente no envía — sin receptor no hay disparo |
| `src/sender.js` / `src/watcher.js` | El sender delega en el adaptador→consumidor sellado; el watcher crea send jobs tras el candado | Estructuralmente no envían — ningún puente se invoca ahí |
| `tools/device-consumer.js` / `tools/phone-sender.js` | Cablean el consumidor de test (bloqueante) o el ejecutor real (encuentro) | Estructuralmente no envían por sí mismos |
| `tools/demo-*.js` | Demos con transporte sustituido o por la vía del ejecutor/encuentro | Sin ruta física propia |

Conclusión: toda llamada física a `message.send` atraviesa el
receptor integrado, y el ejecutor físico no tiene ruta alternativa:
el único invocador capaz de abrir el canal del puente está
emparejado en memoria al proceso del receptor que reclamó y validó.

**Pruebas (transporte sustituido — CERO disparos):** suite
**102/102** (97 previas + 5 nuevas en `tests/bridge-integrated.test.js`:
BYPASS de la orden impresa sin token y con token inventado — canal
jamás abierto —, acto integrado completo con la invocación exacta
al canal, complete sin acto integrado — sin reclamo y con reclamo
sin marca —, marcas alteradas rechazadas por integridad, e
invocador real que falla cerrado sin configuración y valida la
forma antes del canal; la prueba de cableado de la herramienta se
actualizó al diseño integrado). Log:
`logs/integrado-ronda7-2026-12-02.log`; reporte firmado:
`logs/REPORTE-reauditoria-ronda7-2026-12-02.md`. Disparos reales de
la ronda: **CERO** (orden expresa de Miguel y del dictamen: ningún
SMS, ni de prueba). La evidencia de integración con el dispositivo
real sigue siendo la de la ronda 5 (un SMS QA al número de prueba).
