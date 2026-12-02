# Reporte firmado — Bruno, dueño del vigilante (PR #105)

**Ronda 2 de la re-auditoría de ChatGPT sobre el head `976c208`.** ChatGPT
confirmó el CI verde en el head exacto y los dos arreglos principales de la
ronda 1, pero NO dio signoff: dejó 7 puntos. Esta entrega los corrige los 7
en código, pruebas y documentación. El SHA nuevo de esta entrega y los IDs
reales de sus runs de CI se verifican en GitHub tras el push y se citan en
el reporte de entrega (el workflow de la rama corre automáticamente en
cada push; no se espera a nadie).

## Punto por punto

**1. `executor_id` obligatorio — CORREGIDO (`src/watcher.js`).**
La validación de resultados rechazaba un `executor_id` DISTINTO solo cuando
el campo venía informado; omitirlo pasaba. Ahora la validación es de falla
cerrada y simétrica con `attempt_id`: sin `executor_id`, o vacío, o distinto
del ejecutor propietario del candado → RECHAZADO (archivo a
`inbox/rejected/`, el RPC no registra nada, el candado NO se cierra).
Pruebas nuevas en `tests/dispatch-gate-mandatory.test.js`: «RESULTADO SIN
executor_id» (con el intento correcto: rechazado; y el resultado completo
posterior sí se acepta y cierra) y «RESULTADO CON executor_id VACÍO».

**2. Puerta en el sender real — CORREGIDO (`src/sender.js` nuevo +
`tools/phone-sender.js` nuevo).**
Nuevo componente sender: es el ÚNICO autorizado a invocar el transporte
(`message.send`) y comprueba el MISMO candado inmediatamente antes de
disparar, en falla cerrada: el trabajo existe y está
`awaiting_phone_send`; trae su vínculo de despacho
(`dispatch_attempt_id` + `dispatch_executor_id`); el sender actúa como el
ejecutor designado (otro ejecutor no dispara el trabajo ajeno); y el
candado existe, sigue `acquired` y coincide exactamente en intento y
ejecutor. Además reclama el disparo en exclusiva
(`outbox/<id>.sendclaim`, `O_EXCL`): dos senders en carrera sobre el mismo
trabajo producen exactamente UN envío. El resultado que escribe declara
SIEMPRE `attempt_id` + `executor_id`. El camino real del teléfono (Amani,
S26) usa la misma puerta en dos fases con `tools/phone-sender.js`:
`authorize` (exit 0 = candado verificado, se envía desde el teléfono;
exit 3 = negado, no se envía) y `report` (escribe el desenlace).
Evidencia reproducible: `tests/dispatch-adversarial.test.js` (sender real
completo, CLI real por subproceso) y la demo en seco, que ahora envía por
el sender real.

**3. Bypass REAL — CORREGIDO (pruebas adversariales nuevas).**
La prueba de bypass de la ronda 1 usaba un ejecutor modelo que adquiría
voluntariamente. Las nuevas pruebas usan un adversario que NUNCA adquiere:
(a) intenta disparar el trabajo ajeno por el camino real del sender →
negado (`sender_not_designated_executor`), cero envíos, y tampoco puede
reportar el resultado; (b) trabajo escrito a mano en `outbox/` sin pasar
por la puerta → negado (sin vínculo; y con vínculo FORJADO → `lock_missing`),
cero envíos; (c) sender tras el cierre del candado → negado
(`lock_not_acquired`), cero envíos.

**4. Exclusión entre hosts — alcance demostrado y documentado.**
Todas las rutas reales comparten UN punto de exclusión: la raíz de la cola
(el candado al crear el trabajo + la sendclaim al disparar + la validación
al registrar), con atomicidad `O_EXCL` para todo proceso que comparta ese
filesystem — probado con la carrera de 8 ejecutores (ronda 1) y con la
carrera de senders independientes sobre la misma raíz (ronda 2: objetos y
candados distintos, exactamente un envío). Un sender sobre OTRA raíz, con
una copia del trabajo pero sin su candado, FALLA CERRADO (`lock_missing`,
cero envíos) — probado. Lo que NO se afirma: exclusión entre dispositivos
que no compartan el almacén por medio de un archivo; por eso el teléfono
nunca origina un despacho por su cuenta y su resultado solo se registra si
declara ejecutor + intento del candado. La exclusión centralizada atómica
entre hosts independientes sería del lado servidor (el claim/result del
CRM ya es atómico por fila); este PR no cambia ese contrato. Documentado
así en README.md, STATUS.md y en el propio `src/sender.js`.

**5. Manual How It Works — ACTUALIZADO en el mismo commit.**
`components/copiloto/how-it-works-screen.tsx`, sección existente
«31. SMS PHONE DISPATCH» (sin sección nueva; el índice único no cambia):
dos párrafos nuevos que documentan el candado de despacho (una
autorización = un ejecutor = un intento), la puerta en el sender con su
reclamación exclusiva del disparo, la exigencia de `attempt_id` +
`executor_id` en todo resultado, el alcance honesto de la exclusión y el
conteo de pruebas con CI verde. La ruta de despacho sigue NO activada.

**6. STATUS.md — frase contradictoria CORREGIDA.**
La sección de la ronda 1 decía que el CI verde se correría «cuando Miguel
habilite el permiso workflows… no forma parte de esta entrega»: quedó
marcada como corregida/obsoleta en el propio texto (el workflow entró con
el commit de dueño `976c208`, el CI corrió SUCCESS sobre ese head y desde
entonces corre automáticamente en cada push). STATUS.md abre además con
la sección de esta ronda 2.

**7. Entrega — suite completa y push en serie.**
- Suite: **61/61 verdes** (`npm test`): las 52 previas (con los fixtures
  de resultados alineados al contrato endurecido: ahora declaran también
  `executor_id`) + 2 nuevas de `executor_id` obligatorio + 7 adversariales
  nuevas. Corrida también desde el layout del repo y la demo en seco
  (`npm run demo`) cierra el ciclo completo por el sender real.
- Push EN SERIE sobre el head reconfirmado `976c208f` (PR leído antes;
  `watcher.js` remoto diff contra local: solo los cambios de esta ronda),
  un solo pusher, un commit.

## Archivos de esta entrega
- `copiloto-watcher/src/watcher.js` — `executor_id` obligatorio en la
  validación de resultados.
- `copiloto-watcher/src/sender.js` — NUEVO: sender con puerta de candado
  y reclamación exclusiva del disparo.
- `copiloto-watcher/tools/phone-sender.js` — NUEVO: camino real del
  teléfono en dos fases (`authorize`/`report`).
- `copiloto-watcher/tools/demo-dry-run.js` — la demo envía por el sender
  real.
- `copiloto-watcher/tests/dispatch-adversarial.test.js` — NUEVO: 7
  pruebas adversariales (sender real, bypass real ×2, carrera de
  senders, sender tras el cierre, otra raíz falla cerrado, CLI real).
- `copiloto-watcher/tests/dispatch-gate-mandatory.test.js` — +2 pruebas
  (`executor_id` ausente y vacío) y fixtures alineados.
- `copiloto-watcher/tests/cycle.test.js`, `tests/outcomes.test.js`,
  `tests/dispatch-lock.test.js` — fixtures de resultados alineados
  (declaran `executor_id`).
- `copiloto-watcher/README.md` — validación endurecida, sección del
  sender y alcance honesto de la exclusión.
- `copiloto-watcher/STATUS.md` — sección de la ronda 2 + corrección de
  la frase del CI.
- `copiloto-watcher/logs/REPORTE-reauditoria-ronda2-2026-12-02.md` —
  este reporte.
- `components/copiloto/how-it-works-screen.tsx` — §31 documenta la
  corrección en el mismo commit.

## Evidencia de CERO envíos
Toda la entrega es código y pruebas con mock RPC y transportes contadores
en directorios temporales: **ningún SMS real ni QA**, ninguna llamada a la
base viva ni al teléfono, hook `gateway-inbox-watch` **no reactivado**,
registros **…d01 y …d02 intactos**, sin merge, sin producción, sin
migraciones, modo test siempre.

— **Bruno**, dueño del vigilante · 2026-12-02
