# Copiloto V7 — Trip Detail
## Especificación consolidada y plan técnico
**Fecha:** 2026-11-30  
**Estado al 2026-11-30:** migración CRM aplicada y verificada; mapeo y escritura estricta implementados; 7 pruebas sintéticas y typecheck acotado aprobados; build aprobado. Round-trip real en Supabase aislado y E2E siguen pendientes.

> **Fuente de autoridad:** `Copiloto V7 - Trip Detail - Instrucciones para el constructor` (PDF original de 3 páginas). Esta especificación conserva sus requisitos. Las recomendaciones técnicas son complementarias y no cambian el diseño solicitado.

## 1. Regla visual no negociable
Mantener exactamente el diseño original de Trip Detail: mismos colores, tipografía y estructura. No rediseñar. Aplicar únicamente los cambios enumerados en el handout. La maqueta conceptual generada en ChatGPT es una referencia funcional, no reemplaza las capturas anotadas ni constituye aprobación de un rediseño.

## 2. Requisitos originales del handout

### 2.1 Elementos señalados en la Foto 1
1. **Chequeo de vuelo:** arriba, antes de recoger, botón grande. Verde = Aterrizó; amarillo = Retrasado; rojo = Cancelado — No vayas. Después de completado, ocultar el botón y mostrar solo el texto del evento, por ejemplo “Aterrizó 9:34 PM”.
2. **Navegación GPS:** dos botones listos: Navegar a Recogida y Navegar a Destino, con logos originales de Waze y Google Maps. Al tocar, abrir el navegador elegido con destino precargado; no escribir direcciones manualmente.
3. **Tiempo para llegar:** mostrar una estimación legible, por ejemplo “Sales en 30 min, llegas en 40 min con tráfico”.
4. **Propina:** campo separado de Fare.
5. **Maletas:** mostrar cantidad de pasajeros y maletas, por ejemplo “1 pasajero, 2 maletas”.
6. **Tiempo de espera:** reloj desde el aterrizaje, por ejemplo “Aterrizó hace 20 min, esperando 20 min”.
7. **Placa y vehículo:** dato de identificación del conductor/vehículo para que el pasajero pueda encontrarlo; no es un dato GPS. Ejemplo ABC-1234, Toyota Camry.
8. **Mensaje rápido:** botón de un toque con texto contextual, por ejemplo “Ya llegué, estoy en Terminal 8”.
9. **Recibo siempre visible:** si no existe, mostrar “Crear recibo”; si existe, permitir Imprimir y Reenviar por WhatsApp, SMS y Email. El recibo contiene Nombre, Fecha, De, A, Total, Cash, Tolls y Propina.
10. **Fare / Total / Cash:** evitar duplicados. Mostrar un solo Total y un solo Cash. Ocultar Tolls $0.00 y Change $0.00; mostrarlos solo si son mayores que cero.

### 2.2 Resultado visual y otros arreglos
- La misma pantalla con los arreglos aplicados, manteniendo colores y letras originales.
- Nombre grande y claro; origen y destino claros.
- Estructura Fare comprensible; indicador verde PAID Cash.
- Estado Completed abajo para cambiar el estado.
- Dirección completa, en hasta dos líneas, grande, negra y sin truncar.
- Una sola representación de hora (ej. 9:34 PM) y fecha (ej. Nov 30).
- Volver mediante flecha “Trips”.
- Fondo más oscuro al abrir el detalle.
- Un solo icono por dirección: pin.
- FULL ROUTE como botón grande, no como enlace pequeño.
- Botón Llamar junto al nombre.
- Botones Agregar foto y Agregar nota cuando estén vacíos.
- Editar y Eliminar al final, separados; Eliminar requiere confirmación “¿Seguro?”.
- “Preferential Rate” se etiqueta “Precio especial” o se elimina si no cambia el precio.

## 3. Reglas GPS obligatorias
### Modo 1 — Navegar a Recogida
- Activo cuando el viaje está Próximo / En camino a recoger.
- Botón Navegar a Recogida.
- Mostrar en el mapa: ubicación del conductor, Recogida y Entrega.
- Al estar a menos de 100 m de recogida, ofrecer “Llegué, Iniciar viaje”.

### Modo 2 — Navegar a Destino
- Se activa después de tocar “Llegué / Iniciar viaje”.
- Botón Navegar a Destino.
- Cambiar automáticamente el destino de navegación al drop-off.
- Mostrar la ruta completa al destino.

### Después de Completado
- Ambos botones se convierten en FULL ROUTE, solo visualización, sin iniciar navegación activa.

### Precarga
- Las direcciones de recogida y destino deben estar cargadas al crear la reserva.
- Un toque deja la navegación lista; el usuario elige Waze o Google Maps.

## 4. Inventario técnico observado (auditoría de código)
Inspección inicial de la rama `feat/copiloto-v7-trip-detail-handout`:
- `components/copiloto/crm/reservas.tsx`: pantalla ReservationDetail existente; vuelo, etapas, direcciones con NavLogos, FULL ROUTE, Fare/Payment, fotos, Edit/Delete y selector de estado.
- `components/copiloto/crm/hoy.tsx`: flujo de etapas compartido y acciones del viaje actual.
- `components/copiloto/crm/helpers.ts` y `logos.tsx`: formatos, enlaces Google Maps/Waze y logos.
- `components/copiloto/crm/types.ts`: tipo y valores iniciales de CRMReservation.
- `components/copiloto/crm/ctx.ts`: contrato de actualización de reservas.
- `components/copiloto/crm/photos-block.tsx`: adjuntos de fotos.
- `lib/crm/crm-cloud.ts`: mapeo de campos entre objetos CRM y filas Supabase.
- `app/api/crm/state/route.ts` y `crm-screen.tsx`: persistencia/estado central, pendientes de inspección específica para cada campo nuevo.

### Brechas identificadas en el código visible
- Hay navegación Google Maps/Waze por dirección y FULL ROUTE; la pantalla todavía no implementa los dos modos GPS completos del handout ni el disparador verificable de proximidad a 100 m.
- Hay seguimiento de vuelo manual/consultable; el estado de vuelo no se presenta aún como el control superior de tres colores solicitado ni persiste necesariamente el evento “Aterrizó a las …”.
- Existe `waitMinutes` como dato editable, pero no se ha demostrado un timer persistente basado en el aterrizaje.
- No se identificaron campos de reserva persistentes para propina, cantidad de maletas, coordenadas exactas de pickup/drop-off ni timestamp de llegada.
- El vehículo existe en el contexto general del CRM, pero se debe verificar su vínculo con la reserva y los datos de placa/modelo que se deben mostrar.
- El recibo/reenviar/imprimir debe auditarse contra el flujo real de recibos y permisos; no asumir que el botón equivale a envío funcional.
- Las fotos ya tienen un componente de almacenamiento local + bucket privado, sujeto a verificación de persistencia y permisos.

## 5. Recomendaciones técnicas complementarias
Estas recomendaciones fortalecen el cumplimiento de los requisitos; no autorizan ampliar el alcance funcional:
1. **GPS confiable:** usar coordenadas de origen/destino guardadas y validar permiso, precisión, antigüedad de posición y distancia geodésica. La transición a “Llegué” requiere lectura válida a menos de 100 m; mostrar estado “GPS impreciso/no disponible” en vez de activar falsamente.
2. **Etapas idempotentes:** registrar transiciones de etapa con timestamp y evitar dobles toques/actualizaciones concurrentes. Validar transiciones en servidor, no solo en la interfaz.
3. **Timer durable:** guardar `flightLandedAt` y `arrivedAt` como timestamps; calcular minutos transcurridos desde el servidor/tiempo absoluto, no incrementar un contador local que se pierde al recargar.
4. **Modelo de datos explícito:** proponer campos tip, luggageCount, pickup/dropoff lat/lng, flight status/event timestamps, arrivedAt, y datos de vehículo necesarios. Confirmar esquema, constraints, RLS y mapeos antes de crear migración.
5. **Privacidad de ubicación:** solicitar permiso solo cuando sea necesario; no compartir ubicación fuera de la sesión/propósito autorizado; detener captura al completar/cancelar.
6. **Recibos y mensajes:** generar recibos desde los datos persistidos; distinguir “preparar” de “enviar”; cualquier comunicación externa conserva la aprobación humana obligatoria. No probar envíos reales durante desarrollo.
7. **Datos faltantes:** no inventar ETA, equipaje, propina, placa, estado de vuelo ni tiempos. Mostrar “No disponible” o esconder el campo cuando corresponda.
8. **Tolerancia a fallos:** tratar GPS, proveedor de vuelo y apps externas como dependencias que pueden fallar; no bloquear la edición del viaje.
9. **Auditoría:** guardar quién/cómo/cuándo cambió estado, llegada, propina o pago; evitar duplicados.
10. **Accesibilidad y móvil:** botones táctiles amplios, etiquetas accesibles, contraste y prueba en viewport móvil de 390×844, manteniendo el estilo original.

## 6. Matriz de aceptación
- [ ] No hay rediseño; comparación visual contra el handout confirma colores, tipografía y estructura originales.
- [ ] Chequeo de vuelo muestra los tres estados y luego conserva texto/hora del aterrizaje.
- [ ] Modo GPS 1 abre Pickup; proximidad válida <100 m ofrece Llegué/Iniciar.
- [ ] Al iniciar, cambia a modo GPS 2 y navega al destino.
- [ ] Completado desactiva navegación y deja FULL ROUTE de solo lectura.
- [ ] Direcciones completas y destinos precargados; Waze y Google Maps reciben el destino correcto.
- [ ] ETA se etiqueta como estimación y nunca se inventa cuando no hay ruta/datos.
- [ ] Propina y equipaje se guardan y recuperan después de recargar y en otra sesión autorizada.
- [ ] Timer de espera se recupera correctamente después de recargar.
- [ ] Placa/modelo del vehículo se muestran como identificación, no como coordenadas.
- [ ] Mensaje rápido se prepara con contexto correcto y exige aprobación antes de enviar.
- [ ] Recibo siempre tiene una acción visible; creación, impresión y canales de reenvío se verifican por separado.
- [ ] Total/Cash no aparecen duplicados; Tolls y Change en cero se ocultan.
- [ ] Llamar, fotos, notas, Edit y Delete funcionan; Delete pide confirmación.
- [ ] Pruebas con datos sintéticos cubren estados, errores GPS, proximidad, timer, persistencia, recibos y cálculos.

## 7. Plan de ejecución seguro
**Etapa A — completar auditoría:** confirmar el detalle de la persistencia, el esquema real de Supabase, los mapeos, recibos, datos del vehículo, y el diseño CSS actual. Sin operaciones de escritura en la base.

**Etapa B — cambios de interfaz sin DDL:** corregir únicamente la presentación/acciones que puedan implementarse con campos ya existentes, manteniendo el diseño original.

**Etapa C — propuesta de esquema:** entregar lista exacta de campos/migración/RLS y pruebas antes de ejecutar SQL. Requiere aprobación específica de Miguel.

**Etapa D — implementación de GPS/timer y recibos:** solo tras confirmar contratos y persistencia. No activar comunicación real.

**Etapa E — pruebas y evidencia:** typecheck/lint/pruebas unitarias e integración/E2E con datos sintéticos; registrar resultados y límites no probados.

## 8. Límites de autorización
- Rama aislada: `feat/copiloto-v7-trip-detail-handout`.
- No modificar PR #90 ni su rama `audit/copiloto-v7-incoming-webhook-security`.
- No usar datos reales de clientes, no enviar mensajes reales, no procesar pagos reales.
- No modificar secretos, no desplegar a producción y no hacer merge.
- No ejecutar migraciones, grants o cambios RLS sin presentar primero el plan y obtener aprobación específica.
- Actualizar Issue #87 y el registro de continuidad al completar cada hito.


## Auditoría de solo lectura previa a la migración — 2026-11-30 (registro histórico; ver sección 9)

Target CRM Supabase project: `mimgwleghecseoymgdug`. No rows were read or modified.

- `public.crm_reservations` has RLS enabled and the live schema includes the base reservation columns, `photos`, and `stop_address`.
- The live table does **not** include the following columns already expected by the application mapper: `fare`, `fare_all_in`, `tolls`, `toll_hits`, `paid`, `paid_at`, `payment_method`, `pay_ref`, `pay_via`, `receipt_choice`, `cash_tendered`, `cash_change`, `stage`, and `wait_minutes`.
- `app/api/crm/state/route.ts` retries upserts by stripping unsupported fields. This means these values are not reliably persisted to CRM cloud in the current schema; local/device state may be the only copy. Do not assume that a UI value survives sign-in on another device.
- RLS is enabled on `crm_reservations`, `crm_clients`, and `crm_messages`; authenticated policies scope records to `auth.uid() = user_id`. Reservation insert/update also checks client ownership.
- The `crm-client-photos` bucket exists and is private, with owner-folder Storage policies for select/insert/update/delete. Photo upload can still fail and leave the item local-only; verify upload success and cross-device retrieval.

## Proposed migration scope — not applied at draft time (registro histórico; superado por sección 9)

Before implementing durable Trip Detail fields, prepare and review one additive migration that restores the missing reservation columns already expected by the mapper, then adds:

- `tip_amount numeric`
- `luggage_count integer`
- `pickup_latitude numeric`, `pickup_longitude numeric`
- `dropoff_latitude numeric`, `dropoff_longitude numeric`
- `flight_landed_at timestamptz`
- `arrived_at timestamptz`

Keep new values nullable or safely defaulted so existing rows are not fabricated. Add coordinate range constraints, review timestamp semantics/time zones, check RLS and API mapping, and include rollback/verification steps. The existing app mapping and route fallback behavior must be corrected so that a failed write cannot silently report cloud persistence while dropping important fields.

**Approval gate:** this is a proposal only. No DDL, migration, policy change, grant, production deployment, or real-customer test has been performed. Obtain explicit owner approval of the exact SQL and implementation plan before applying it.


## Exact SQL proposal prepared — 2026-11-30 (aplicación real registrada en sección 9)

A code-aligned additive SQL proposal is now stored at `docs/copiloto-v7-master/TRIP-DETAIL-MIGRATION-PROPOSAL-2026-11-30.sql` on the isolated Trip Detail branch.

- Existing mapper contract checked in `lib/crm/crm-cloud.ts`: `fare`, `fare_all_in`, `tolls`, `toll_hits text[]`, `paid`, `paid_at timestamptz`, `payment_method`, `pay_ref`, `pay_via`, `receipt_choice`, `cash_tendered`, `cash_change`, `stage`, and `wait_minutes text`.
- Additional nullable columns proposed: `tip_amount numeric`, `luggage_count integer`, pickup/drop-off latitude and longitude, `flight_status text`, `flight_landed_at timestamptz`, and `arrived_at timestamptz`.
- Coordinate range and nonnegative tip/luggage constraints are added as `NOT VALID` so they do not force a scan/validation of legacy records during the initial additive step. A separately reviewed validation step is required.
- The script uses `ADD COLUMN IF NOT EXISTS`, adds constraints idempotently, and does not change RLS, policies, grants, existing values, or table ownership.
- Rollback SQL is commented out and explicitly warns that dropping columns destroys any new data. It must not be run without a fresh backup and separate approval.
- Verification queries inspect metadata/policies and counts only; no customer row contents are requested.

**Important implementation gap remains:** `app/api/crm/state/route.ts` currently marks reservation IDs as written after a fallback upsert that can omit critical fields. After the schema is approved and applied, the API must be changed so a failed full-field write is surfaced as an error and is never counted as a successful cloud sync. Add synthetic round-trip tests before calling the persistence work complete.

**En el momento de redactar esta propuesta aún no se había ejecutado la migración.** La ejecución posterior y su verificación están registradas en la sección 9. No hubo cambios de políticas, grants, despliegue Production, merge ni pruebas con clientes reales.


## 9. Migración CRM aplicada — 2026-11-30

La migración `copiloto_v7_trip_detail_fields_20261130` fue aplicada al proyecto CRM `mimgwleghecseoymgdug` después de la autorización expresa del propietario y su confirmación de respaldo/restauración.

**Verificación posterior (solo metadatos y conteo):**
- `public.crm_reservations` conserva 2 registros (conteo previo y posterior: 2).
- Las 23 columnas declaradas en el SQL de migración existen con los tipos esperados y permiten NULL para no inventar datos históricos.
- RLS continúa habilitado.
- Las cuatro políticas `crm_reservations_{select,insert,update,delete}_own` mantienen sus expresiones/roles anteriores.
- No se modificaron grants, roles, ownership ni políticas.
- Las seis restricciones nuevas están presentes como `NOT VALID`; no se ha ejecutado validación completa de filas históricas.

**Corrección de persistencia en la rama:**
- `app/api/crm/state/route.ts`: el upsert de reservas ya no reintenta eliminando columnas. Si falla el upsert completo, no agrega IDs a `written.reservations` y responde con error de escritura.
- `lib/crm/crm-cloud.ts`: añadidos mapeos de ida y vuelta para propina, maletas, coordenadas, estado de vuelo, aterrizaje y llegada.
- `components/copiloto/crm/types.ts`: añadidos esos campos opcionales a `CRMReservation` y a la lista de extras preservados durante merge.

**Límites todavía abiertos:**
- No se ha ejecutado POST/GET round-trip con usuario sintético; no se ha escrito ni leído ninguna reserva de prueba en el proyecto CRM activo.
- No se ha demostrado aislamiento entre dos propietarios ni recuperación entre sesiones/dispositivos.
- No se ha ejecutado typecheck, suite de tests o E2E en este hito.
- Los campos recién añadidos al modelo y mapeo ya pueden transportarse, pero aún falta verificar sus controles de UI y la semántica funcional de GPS/flight/timer.
- Las restricciones siguen `NOT VALID`; validar históricamente será un paso separado tras revisar datos existentes sin exponer sus contenidos.

**Seguridad y autorización:** no se usaron datos reales de clientes, no se enviaron mensajes, no se procesaron pagos, no se modificó RLS/grants, no se hizo merge ni despliegue Production.


## 10. Verificación automatizada y estado actual — 2026-11-30

Rama: `feat/copiloto-v7-trip-detail-handout`  
PR: [#91 (Draft)](https://github.com/transittaxmc-create/claris/pull/91)  
Último commit verificado para esta tanda de CI: `af57786c69d384b21e4cdb9cd960b4d73bb30994`.

**GitHub Actions run #499:** [ver ejecución](https://github.com/transittaxmc-create/claris/actions/runs/46372538072). Ambos jobs terminaron correctamente:
- Pruebas sintéticas existentes: 4/4.
- Pruebas nuevas Trip Detail: 3/3 (mapeo a columnas, ida/vuelta fila-modelo, y ausencia de valores inventados en reservas antiguas).
- TypeScript acotado: PASS para `lib/crm/crm-cloud.ts`, `components/copiloto/crm/types.ts`, `components/copiloto/crm/reservas.tsx` y `tests/crm-trip-detail-mapping.test.ts`.
- Build Next.js sin credenciales Production: PASS.

**TypeScript global del repositorio:** la auditoría completa encuentra 64 errores en módulos ajenos a este alcance. Ninguno está en los cuatro archivos cubiertos por el typecheck acotado. El workflow conserva esta auditoría como no bloqueante y hace obligatorio el typecheck acotado. Esto no significa que el repositorio completo esté libre de errores de tipos.

**Archivos de verificación añadidos/actualizados:**
- `tests/crm-trip-detail-mapping.test.ts`
- `tsconfig.trip-detail.json`
- `package.json` (`test:crm-trip-detail`)
- `.github/workflows/crm-push-tests.yml` (ejecuta ambas suites, typecheck acotado, auditoría global y build)
- `tsconfig.json` (`allowImportingTsExtensions: true` para el modo `noEmit`)

**Persistencia que sí está comprobada:** las funciones puras de mapeo serializan y reconstruyen los campos Trip Detail correctamente en fixtures sintéticos. El API ya no elimina columnas silenciosamente: falla si el upsert completo no funciona.

**Persistencia que aún NO está comprobada:** no se ha realizado POST/GET real de `/api/crm/state`, ni creación de usuario/reserva sintéticos, ni reapertura desde otra sesión/dispositivo. No se escribió ninguna reserva de prueba en el CRM activo. Se intentó crear una rama de desarrollo de Supabase para estas pruebas; el proveedor exigió un ID de confirmación de costo. Para cotizarla hace falta el ID de organización Supabase y aprobación del costo antes de crear la rama. No se hizo ninguna escritura de prueba en Production.

**Alcance funcional pendiente:** el typecheck y build no significan que el handout esté completo. Siguen pendientes GPS server-side a menos de 100 m, persistencia/idempotencia de etapas, timer durable, confirmación confiable del estado del vuelo, ETA real, propina/maletas en UI, panel de recibo persistente y reenvíos, Add Photo/Add Note según diseño, prueba visual en iPhone y E2E. No inventar estados ni datos.

**Seguridad:** no se usaron datos reales, no se enviaron mensajes, no se procesaron pagos, no se modificaron RLS/grants/policies, no se hizo merge ni despliegue Production. PR #91 continúa Draft; PR #90 permanece intacto.


## 11. Alternativa gratuita de integración PostgreSQL — 2026-11-30

La creación de una rama Supabase no es posible en el plan actual: Supabase respondió que Branching requiere Pro o superior. Se cotizó un proyecto independiente a $0.00/mes, pero la creación fue rechazada porque el usuario llegó al límite de dos proyectos Free activos. No se cambió el plan, no se pausó/eliminó ningún proyecto y no se creó otra base Supabase.

Para avanzar sin costo de Supabase, se añadió un servicio PostgreSQL 17 efímero a GitHub Actions, conectado únicamente al job de CI:
- Workflow actualizado: `.github/workflows/crm-push-tests.yml`.
- Prueba SQL sintética: `tests/crm-trip-detail-postgres.integration.sql`.
- El job crea una tabla legacy mínima sintética, aplica el SQL aditivo dos veces, y destruye el contenedor al terminar.
- Verifica presencia de las 23 columnas nuevas, compatibilidad de reservas legacy con campos nuevos NULL, escritura/lectura de un registro sintético con los campos Trip Detail y rechazo de latitud fuera de rango, propina negativa y cantidad de maletas negativa.

**GitHub Actions run #504:** https://github.com/transittaxmc-create/claris/actions/runs/46374723523 — todos los jobs terminaron en PASS: pruebas push y mapping, PostgreSQL integration, typecheck acotado y build Next.js. La auditoría TypeScript global continúa siendo no bloqueante por los errores preexistentes fuera del alcance.

**Qué queda demostrado:** el DDL funciona en PostgreSQL 17, es idempotente y los nuevos campos/constraints se comportan correctamente en una base desechable con datos sintéticos.

**Qué NO queda demostrado:** no se ejecutó Supabase Auth, RLS con dos propietarios, Storage, API real `/api/crm/state`, POST/GET contra Supabase, recuperación entre sesiones/dispositivos ni E2E de navegador/iPhone. El test efímero no tiene credenciales ni conexión al proyecto CRM activo y no debe describirse como un round-trip de Supabase.

**Próximo paso:** continuar completando los elementos de UI/flujo del handout y preparar un procedimiento de verificación autenticada y aislada para Supabase. No escribir reservas de prueba en el CRM activo, no cambiar plan, no pausar proyectos, no hacer merge ni Production deploy sin autorización.


## 12. Trip Detail UI pass — 2026-11-30

Commit: `224b90eab71eb28454198d6cb31d9f884edfc1d7` (`components/copiloto/crm/reservas.tsx`).

Implemented on the Draft PR branch:
- Pickup, stop and drop-off address blocks now use larger, high-contrast text, natural multi-line wrapping and keep the corresponding navigation controls.
- Airport Trip Detail now exposes explicit manual flight-state actions: **Landed** (green), **Delayed** (amber), and **Cancelled — Do not go** (red). The cancelled flight state does not itself cancel the reservation. Marking Landed stores `flightStatus="landed"` plus an absolute ISO timestamp in `flightLandedAt`; the action controls are replaced by a landed confirmation and the recorded time.
- Reservation edit sheet now includes a nonnegative monetary **Tip** field and nonnegative integer **Luggage count** field.
- Detail view shows a positive saved tip and shows luggage count when the field is known (including zero); legacy undefined values are not fabricated.

**CI evidence:** GitHub Actions run #507, https://github.com/transittaxmc-create/claris/actions/runs/46375227472 — synthetic push tests PASS; disposable PostgreSQL migration integration PASS; scoped Trip Detail TypeScript PASS; Next.js build PASS. The full-repository TypeScript audit is still non-blocking due to the previously documented unrelated baseline errors.

**Important limits:** these are code/UI changes and CI validation only. No authenticated Supabase API POST/GET, RLS multi-owner test, browser/iPhone visual test, or cross-session/device recovery was performed. The manual flight-state controls record the operator's selection; they do not independently verify the flight with the provider. The durable wait timer, server-validated GPS proximity and arrival workflow, ETA, always-visible receipt panel/actions, explicit Add Photo/Add Note empty states and full handout visual comparison remain open. No real messages/payments, no live CRM test rows, no merge and no Production deployment.


## 13. Durable trip stages and wait timer — 2026-11-30

**Implementation on `feat/copiloto-v7-trip-detail-handout`:**
- Added `lib/crm/trip-timing.ts` with pure timestamp-derived waiting calculations and a shared monotonic stage-transition patch builder.
- Airport waiting begins from the persisted `flightLandedAt` timestamp after the operator marks the flight Landed. Standard-trip waiting begins from persisted `arrivedAt` when the driver advances to Arrived.
- The Trip Detail view refreshes the displayed elapsed minutes every 30 seconds. The timer itself is not stored as a local counter; a reload recomputes elapsed time from the absolute timestamp.
- Existing waiting grace periods remain unchanged: 30 minutes for airport pickups, 15 minutes for standard pickups. The waiting fee uses timestamp-derived elapsed minutes; legacy records without an anchor continue to use their existing `waitMinutes` fallback.
- Both Today and Trip Detail now use the shared stage-transition helper. It clears toll hits on the transition to `enroute`, records `arrivedAt` on the transition to `arrived`, and rejects unknown/terminal transitions without writing a patch.
- Existing reservation mapping already persists `stage`, `flight_landed_at`, `arrived_at`, and `wait_minutes`; no new schema or live Supabase write was required for this code pass.

**Tests and CI:** `tests/crm-trip-detail-mapping.test.ts` now also tests timer reconstruction from an airport landing timestamp, standard-trip arrival timing, stage progression, arrival timestamping, and rejection of invalid/terminal transitions. `tsconfig.trip-detail.json` includes the new timing helper. GitHub Actions run [#510](https://github.com/transittaxmc-create/claris/actions/runs/46375838046) passed:
- Synthetic push/mapping tests.
- Disposable PostgreSQL migration integration.
- Scoped Trip Detail TypeScript validation.
- Next.js source build without Production credentials.

**Not yet proven:** authenticated Supabase POST/GET, RLS owner isolation, cross-session/device restoration, provider-confirmed flight state, server-side GPS proximity, and browser/iPhone visual behavior. The timestamps are currently recorded by operator actions, not verified flight-provider events or server GPS. No live CRM test rows, real messages/payments, RLS/grant changes, merge, or Production deployment occurred. PR #91 remains Draft; PR #90 remains untouched.


## 14. Server-validated arrival GPS gate — 2026-11-30

**Implementation on `feat/copiloto-v7-trip-detail-handout`:**
- Reservation GPS capture now persists the pickup coordinate pair on the reservation (and drop-off coordinates for route use). Editing the corresponding address manually clears that coordinate pair so a stale GPS pin cannot remain attached to a changed address.
- Added authenticated endpoint `POST /api/crm/trips/[id]/arrive`. It obtains the user from verified Supabase claims and reads/updates the reservation scoped by both reservation ID and authenticated `user_id`.
- Arrival can be committed only when the stored stage is `enroute`, a pickup pin exists, and the submitted GPS fix passes server-side checks: valid latitude/longitude ranges; accuracy ≤ 50 m; fix age ≤ 60 seconds (allowing up to 5 seconds of future clock skew); and Haversine distance ≤ 100 m from the stored pickup point.
- Both Today and Trip Detail call this endpoint before locally advancing to Arrived. The database update is conditional on `stage='enroute'` and `arrived_at IS NULL`. Retries after success return the original arrival timestamp; concurrent stage changes do not overwrite the terminal transition.
- Fail-closed behavior: no pickup pin, invalid stage, missing/unavailable GPS, low accuracy, stale/future fix, or distance over 100 m prevents the client from marking Arrived.
- No schema migration was required: pickup coordinates and arrival fields were added in the previously applied Trip Detail migration.

**Synthetic test coverage:** valid nearby fix; invalid coordinates; accuracy over 50 m; stale and future capture times; and distance over 100 m. GitHub Actions run [#523](https://github.com/transittaxmc-create/claris/actions/runs/46376994511) passed synthetic tests, disposable PostgreSQL migration integration, scoped Trip Detail TypeScript validation, and Next.js build. The endpoint also rejects non-numeric coordinate/accuracy fields instead of coercing them.

**Security boundary / not yet proven:** GPS coordinates and capture metadata originate from the browser and can be spoofed by a modified client. The endpoint enforces authorization, server-side distance/accuracy/freshness checks and conditional writes, but does not provide hardware-backed device attestation or defeat a malicious client. Existing trips with no stored pickup GPS pin must be edited and captured with GPS before the gate can accept arrival. No authenticated live Supabase endpoint test, cross-device/browser test, RLS multi-user adversarial test or real-trip test was performed. No live CRM test rows, RLS/grant changes, secrets, real messages/payments, merge or Production deployment occurred. PR #91 remains Draft; PR #90 remains untouched.


## 15. Permanent Trip Detail receipt panel — implementation pass (2026-11-30)

- Added a persistent receipt panel to Trip Detail. When no receipt exists it shows **Create receipt**; creating it stores the durable `receiptChoice="created"` marker on the reservation using the existing persisted column, without adding a migration.
- The receipt preview contains Name, Date, From, To, one Total, Cash (only when an actual cash amount was recorded), Tolls only when greater than zero, and Tip only when greater than zero. It does not invent a cash amount or mark an unpaid reservation as paid.
- Once created, the panel exposes Print, WhatsApp, SMS and Email. WhatsApp/SMS/Email open prefilled compose drafts; the user must explicitly press Send in the external app. No message is queued or dispatched by these actions. Email and SMS require the corresponding client contact detail.
- Print uses a print-only view of the receipt panel. Existing payment total calculation remains `chargeTotal`; the receipt panel does not initiate or alter a charge.
- PaySheet treats the `created` marker as a receipt that exists but does not consume the later post-payment receipt-channel choice. Its SMS receipt option now opens a prefilled SMS draft instead of adding an outbound message to the CRM queue.
- Synthetic test added for the durable receipt marker semantics. GitHub Actions run [#536](https://github.com/transittaxmc-create/claris/actions/runs/46378555496) passed all three jobs: synthetic push/mapping tests, disposable PostgreSQL integration, and scoped Trip Detail TypeScript plus Next.js build. CI path filters include the changed CRM helpers/sheets.
- Still requires browser/iPhone visual testing, checking external compose behavior on actual devices, and authenticated CRM persistence verification. No real communications/payments, live CRM test rows, RLS/grant changes, merge or Production deployment.


## 16. Add Note empty state and post-fix CI — 2026-11-30

- Re-audited the current Trip Detail implementation in `components/copiloto/crm/reservas.tsx`: when `r.notes` is empty, the detail view presents a visible **Add Note** action; tapping opens a notes textarea with Cancel and SAVE NOTE actions. SAVE NOTE persists via `ctx.updateReservation` with an `updatedAt` timestamp and gives a saved confirmation. Existing notes continue to display directly.
- This closes the previously recorded visible empty-state gap for Add Note at code-inspection level. No dedicated automated UI test or iPhone/browser interaction test has yet exercised this action.
- Commit `b98388c9a352006aae3a8af7470baea30bf0a41b`: receipt message newline encoding and WhatsApp/SMS phone normalization corrections were included in the inspected branch.
- GitHub Actions run #539 (run ID 46425803046) passed all three jobs: synthetic push/mapping tests, disposable PostgreSQL integration including migration idempotence and synthetic persistence/constraints, and scoped Trip Detail TypeScript validation plus Next.js build without production credentials.
- Still not verified: authenticated live Supabase POST/GET round-trip, RLS owner isolation, cross-session/device restoration, visual browser/iPhone comparison, or end-to-end Add Note interaction. No live messages/payments, merge or Production deployment.


## 17. Final source audit against original handout + next-chat handoff — 2026-11-30

### Re-verified implemented requirements
- Trip Detail pickup/stop/drop-off address display, navigation links and prominent FULL ROUTE.
- Passenger call control, reservation status and bottom Edit/Delete with confirmation.
- Flight status operator controls (landed/delayed/cancelled), durable landed timestamp, tip/luggage, durable wait-time reconstruction and server-validated arrival proximity gate.
- Persistent receipt panel with print and external compose-draft sharing, not auto-send.
- Empty Notes CTA and existing note display.
- Photos block supports multi-file image selection, local-first saving, cloud upload when authenticated and removal; the section is currently collapsible, and its empty add control is a generic plus rather than a text-labelled Add Photo CTA.

### Remaining gaps or verification gates from the source comparison
- Navigation requirements in the original handout specify separate operational modes: Navigate to Pickup before arrival, then Navigate to Destination after Arrived/Start Trip, and a read-only FULL ROUTE after completion. Current Trip Detail exposes per-address navigation plus FULL ROUTE, while the Today/Car Mode path must be inspected/verified against those mode-specific transitions and user-selected Waze/Google behavior. Do not claim exact compliance yet.
- Original handout's traffic ETA statement (travel time/traffic) was not confirmed in the inspected Trip Detail code. No real-time traffic ETA evidence is recorded.
- The one-touch quick passenger message (example: “Ya llegué, estoy en Terminal 8.”) was not found in Trip Detail source. External sending remains approval-gated; a safe compose/approval workflow is needed rather than sending automatically.
- Empty photo state is functional but lacks a visible text-labelled “Add Photo” CTA; Photos are inside a collapsible section and can be added via the plus/file-picker control.
- Original handout visual parity: darker detail background, consistent date/time formatting and phone visual/layout behavior have not been rendered or independently verified on iPhone. No screenshots/device evidence.
- Add Note, photo interaction, receipt print, navigation launch, flight tracking provider and persistence remain untested in browser/device end-to-end.

### Evidence refresh
- Documentation commits 267d3249f3a0af83ef7d9cd670ab2f276d1ec1fe and 3fdfb3882e10f3914e648f2dc4acb56322d2f26c have GitHub Actions runs #541 and #542 respectively, both completed SUCCESS.
- PR #91 remains Draft/unmerged. PR #90 is untouched. No live customer data, real outbound communication/payment, Production deployment or additional schema/RLS/grant change occurred.

### Handoff for next chat (continue, do not restart)
1. Start from repo transittaxmc-create/claris, branch feat/copiloto-v7-trip-detail-handout, PR #91 and Issue #87. Read this document and How This Works §34 handoff.
2. Complete the remaining original handout gaps in order: mode-specific GPS/navigation (Pickup → Arrived/Start → Destination → Completed/read-only Full Route), traffic ETA source/behavior, safe quick-message approval flow, and visible Add Photo empty-state CTA; preserve current code behavior and scope.
3. Add tests for deterministic transitions and messaging preparation; run scoped tests, PostgreSQL synthetic CI and Next build. Provide code evidence; browser/iPhone QA requires an available preview/device and is not to be falsely claimed.
4. Plan isolated authenticated Supabase API/RLS and cross-session tests. Do not write synthetic test rows into the active customer CRM without an approved isolated procedure; Free-plan branch/project limitation remains.
5. Update docs and PR/Issue handoff at each milestone. Keep PR #91 Draft; never merge/deploy or send real communications/payments without explicit authorization.


## 35. TRIP DETAIL — VISIBLE PHOTO CTA / CAR MODE ARRIVAL SAFETY / PREVIEW GATE (2026-11-30)

- The Trip Detail photo block now opens expanded by default so the empty state is immediately discoverable. Its picker action is text-labelled **Add Photo** rather than a generic plus, retains multi-file selection, and continues to use the existing local-first/private-cloud upload path.
- Car Mode now uses the shared monotonic `nextTripStagePatch` helper. The Arrived transition calls the same authenticated server GPS arrival gate as Today and Trip Detail; it no longer advances locally without server validation. Errors are surfaced and leave the stage unchanged.
- Car Mode navigation now labels the active leg explicitly as **Navigate to Pickup** or **Navigate to Destination** and continues to expose the existing Google Maps/Waze links for that address. The full post-completion read-only route and traffic-aware ETA still need end-to-end verification/implementation; no traffic estimate is fabricated.
- Code commits for this pass: `36639f6003205a77890e8b44ce91d388cd00705c` (visible photo CTA), `83b9fd58fafeba63c78e6507980640ebdec49b69` (picker label), `111b5aec7fba7025cba4776438c38f4554efd86a` (expand photo empty state), `ba6eb4901f7b90702505d78bb352fc5bb8a6bb7b` (server-validated Car Mode arrival), `5df5efe11624b54e7a4fb9ebe2316dd81f99298e` (stage-specific navigation label).
- **Preview blocker:** Vercel preview deployment creation was attempted for the existing `copiloto-v7-review` project, explicitly targeting the Trip Detail feature branch and latest code commit. Vercel rejected the deployment with HTTP 402 because the free daily API deployment quota (>100 deployments) is exhausted; retry-after is 86,400 seconds. No plan/billing setting was changed. An earlier READY preview exists but points to older commit `5be02dc8717d9b2b35d789048757f97fa8c8901e`, so it does not contain these latest changes and must not be presented as current.
- Automated CI for the five new commits is not yet confirmed. Browser/iPhone visual and print QA remain pending until a current preview can be built. No Production deployment, merge, live messages/payments, CRM live test rows, or RLS/grant changes were made.

## 8. Synthetic Preview demo — 2026-11-30

A phone-friendly, disposable sample reservation is available only when the Preview URL is opened with `?demo=trip-detail`. On an empty local-only CRM build, it seeds:

- Passenger: `TEST PASSENGER — DEMO ONLY` (no phone number)
- Service: December 1, 2026 at 11:30 AM; one passenger
- Pickup: JFK Airport, Terminal 4, Queens, NY
- Drop-off: Grand Central Terminal, 89 E 42nd St, New York, NY
- Fare: $65.00; status: Confirmed

**Hard safety conditions:** seed only when CRM cloud is not configured, no authenticated owner session exists, and the local reservation list is empty. No API calls or Supabase writes are made. Existing local reservations are never overwritten. This sample is local to the Preview browser/device and may be deleted after visual inspection. It is not a real booking and is not evidence of cloud persistence.

**Branch:** `feat/copiloto-v7-trip-detail-preview-demo` (created from Trip Detail handout commit `f3b87d386df1c3abfed62af2a4dce41e3b9e7b74`).
**Implementation commit:** `2209cb18944cdda68f88d3ed3b9bb8c74bea9167`.
**Validation/deployment:** pending CI and a fresh Preview deployment. Do not tell the user the reservation is available until the exact deployment is READY and the sample is confirmed in the browser. Production remains untouched.
