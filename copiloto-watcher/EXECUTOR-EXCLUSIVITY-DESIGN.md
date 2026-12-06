# Exclusividad de ejecutor SMS — diseño y criterios de aceptación

**Fecha:** 2026-12-02  
**Incidente relacionado:** doble envío QA al mismo destino y con la misma autorización  
**Base revisada:** PR #105, head `b27137dc19e532147a199a35a15bf308d95f944c`  
**Estado:** diseño preventivo; NO implementado en producción, NO DDL, NO envío.

## 1. Hecho causal

El informe firmado `REPORTE-rastreo-sms178-2026-12-02.md`, comunicado por Amani, atribuye el primer SMS (16:37:39 EST) a un worker despertado por `gateway-inbox-watch`; el segundo (16:38:02 EST) lo produjo el vigilante de Bruno. Ambos procesaron la misma autorización. El hook fue deshabilitado, según la verificación reportada por Amani.

La causa no es un segundo claim del vigilante: fue la existencia de dos rutas con capacidad de ordenar el envío físico.

## 2. Límite de seguridad fundamental

Un lock en el filesystem del vigilante NO protege contra un worker externo que envía por su propia ruta. Tampoco basta con que el watcher tenga un RPC idempotente si otro ejecutor puede llamar directamente al teléfono sin pasar por ese RPC.

**La exclusividad debe imponerse en el último punto común anterior al envío físico y todos los ejecutores deben estar obligados a usarlo.** Si existe una ruta que puede enviar sin consumir esa autorización común, el sistema no puede demostrar prevención de duplicados.

Por eso, `gateway-inbox-watch` debe ser solo un despertador/notificador, sin permisos ni código capaz de enviar SMS. El único emisor permitido debe ser el despachador nombrado que consume una autorización de un solo uso.

## 3. Diseño propuesto — pendiente de aprobación antes de DDL

### 3.1 Autorización canónica
Cada aprobación de envío debe tener un identificador inmutable `authorization_id`, ligado a:
- `message_id` y propietario;
- hash del texto aprobado y del destino normalizado;
- canal y dispositivo emisor;
- modo test/live y allowlist aplicable;
- instante de aprobación y actor que aprobó.

No reutilizar una autorización para otro mensaje, texto, destino, canal o dispositivo. Un cambio material requiere una autorización nueva.

### 3.2 Claim atómico compartido
Proponer un RPC de servidor transaccional con unicidad por `authorization_id` (y vínculo único al `message_id`/intento) que:
- acepte solo al ejecutor nombrado para esa autorización;
- cambie atómicamente `authorized → claimed` y devuelva un token de un solo uso;
- rechace cualquier segundo claim, incluso si llega simultáneamente desde otro worker;
- compruebe hash, destinatario, consentimiento, dirección outbound, canal, dispositivo, test-mode y exclusiones;
- registre actor, ejecutor, hora del servidor y resultado de la decisión en auditoría;
- no permita que un replay cree un segundo permiso de envío.

El token debe estar ligado al mensaje, autorización, ejecutor, destino, hash del contenido y dispositivo. Un token de claim previo del watcher no se debe interpretar como permiso para un segundo worker independiente.

### 3.3 Consumo irreversible antes del efecto externo
Antes de invocar el API de SMS del teléfono, el emisor debe consumir el token mediante una operación atómica `claimed → consumed`. Solo el primer consumo puede continuar. Si el proceso cae después de consumir y antes de conocer el resultado físico, el estado queda `indeterminate/review`: **no se vuelve a enviar automáticamente**. La recuperación requiere investigación y nueva autorización humana.

No usar una lease que expire y habilite un segundo envío automático: el primer emisor podría haber enviado justo antes de caer. En una operación SMS no existe una transacción distribuida que haga atómico el commit de base de datos y el efecto de la red celular.

### 3.4 Un solo dueño del último kilómetro
- El hook de Gateway puede emitir únicamente un evento de wake sin contenido ejecutable ni permiso de envío.
- El hook no puede invocar la API SMS, crear send jobs ni acceder a una función de envío.
- El watcher/bridge nombrado es el único componente autorizado para crear y ejecutar un send job, después del claim y consumo atómico.
- No debe existir un segundo agente que interprete el mismo mensaje del Gateway como orden de envío.
- La ruta de envío debe rechazar llamadas sin token consumido y registrar el identificador de autorización.

## 4. Pruebas obligatorias antes de reactivar cualquier emisor

1. **Carrera real de dos workers:** dos procesos distintos intentan consumir la misma autorización al mismo tiempo; exactamente uno obtiene permiso.
2. **Repetición/replay:** mismo evento repetido, misma autorización y mismo payload; el segundo intento no genera un send job ni invoca el teléfono.
3. **Conflicto de atadura:** mismo authorization_id con texto, destino, canal, device o hash diferente; rechazo y alerta.
4. **Caída antes del consumo:** se puede reanudar solo si el token nunca fue consumido.
5. **Caída después del consumo:** queda en revisión/indeterminate; no hay reenvío automático.
6. **Bypass:** invocación directa del bridge/hook sin token consumido; rechazo.
7. **Hook notifier-only:** prueba de que solo despierta al broker y no tiene capacidad de envío ni credenciales/permiso para la ruta SMS.
8. **Aislamiento:** pruebas sintéticas; ninguna llamada a números de clientes ni a Mr. Shah.
9. **Auditoría:** logs correlacionan authorization_id, message_id, executor_id, device_id, intento y resultado sin secretos ni texto/destinos completos.

## 5. Secuencia segura

1. Mantener `gateway-inbox-watch` deshabilitado. No reactivarlo durante el diseño o las pruebas.
2. Mantener pausados todos los nuevos envíos QA y live hasta nueva autorización expresa de Miguel.
3. Inspeccionar el código/configuración del hook real y el punto de envío del Samsung. El código del hook no está incluido en el diff accesible de PR #105; su comportamiento se conoce por el reporte de Amani. No afirmar que el hook fue inspeccionado en código.
4. Presentar a Miguel el modelo de datos/RPC consolidado y los permisos mínimos antes de escribir migraciones.
5. Tras aprobación específica del diseño, implementar en rama no productiva y probar con dos workers sintéticos contra PostgreSQL desechable.
6. Obtener auditoría independiente del SHA exacto y CI verde.
7. Solicitar una nueva autorización humana antes de cualquier envío QA físico. No merge, migración CRM viva ni producción sin aprobaciones separadas.

## 6. Estado y límites

- PR #105 sigue OPEN / DRAFT / UNMERGED; no se modifica aquí.
- Este documento es un diseño propuesto, no una corrección implementada.
- No se aplicó DDL, no se modificó Supabase, no se tocó configuración externa y no se ejecutó ningún envío.
- El registro `…d01` conserva `send_state='indeterminate'`; no convertirlo a `sent` sin identificador y evidencia del proveedor.
- El hook se considera deshabilitado únicamente según el reporte de Amani; esta sesión no tiene acceso al entorno Gateway para verificarlo directamente.
- El permiso `workflows` de la GitHub App y el CI de PR #105 siguen siendo tareas independientes.

## 7. Decisión requerida de Miguel

Aprobar o modificar el diseño de autorización canónica + claim/consumo atómico + hook notifier-only antes de solicitar cualquier migración o cambio de configuración externa.
