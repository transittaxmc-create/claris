# STATUS — Vigilante de despacho SMS del CRM (Copiloto V7)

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
