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
