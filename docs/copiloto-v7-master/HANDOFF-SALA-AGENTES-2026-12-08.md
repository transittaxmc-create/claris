# HANDOFF — Sala de Agentes: hilo persistente (2026-12-08)

Para quien continúe este trabajo (otro agente o Claude al volver). Rama: `sala-hilo-persistente`. Producción NO tocada; nada desplegado.

## Pedido de Miguel
En la Sala de Agentes (`components/copiloto/agent-workspace.tsx`) poder hablar con varios agentes o con uno para investigar, darles permiso (GitHub, Supabase, otros) durante un proyecto, ver todas las conversaciones sin que lo que dice uno borre lo del otro, y no perder el hilo.
Orden acordado con Miguel: (1) hilo que no se borra + filtro por agente, (2) permiso por proyecto con vencimiento, (3) modo "Investigar" uno a uno.

## Causa raíz hallada (paso 1)
El hilo se recortaba a los últimos 80 mensajes en tres lugares del cliente (`readLocal`, `saveLocal`, `saveCloud`) y en el servidor (`MAX_MESSAGES = 80`, `MAX_CHARS = 120000` en `app/api/agent-threads/route.ts`). Los mensajes más viejos se perdían en silencio.

## Hecho en este paso
- Tope subido a 600 mensajes (`LOCAL_MESSAGE_CAP`) y 400000 caracteres en el servidor. Los dos números de mensajes deben seguir iguales.
- Filtro por agente sobre el hilo único: botones "All" y uno por agente con su conteo. Un agente muestra los mensajes de Miguel más los de ese agente; no se borra nada del registro, solo se oculta.
- Solo aparece con 2 o más agentes que hayan hablado.

## No verificado
- No hay `node_modules` ni red de paquetes en este entorno: no corrió `next build` ni pruebas. Un chequeo de tipos aislado no mostró errores nuevos de sintaxis (solo ruido por dependencias faltantes). Hay que correr build y probar en el teléfono antes de unir a main.
- El GET de `/api/agent-threads` devuelve hasta 30 temas con todos sus mensajes; con hilos largos puede pesar. Si se nota lenta la carga, devolver solo el tema activo completo y los demás sin mensajes.

## Hecho (paso 2, mismo día)
Acceso de proyecto: el interruptor de lectura (GitHub, Vercel, Supabase) ya no se apaga tras cada envío; dura 2 horas y se apaga solo, o al cambiar de tema. Cada encendido y apagado queda como evento en el hilo. Sigue exigiendo el interruptor del servidor y el permiso por agente.
Paso 3 ("Investigar" uno a uno): ya se logra encendiendo el interruptor de un solo agente; no se agregó modo aparte.

## Siguiente (antes era paso 2, ya hecho; queda como referencia)
Permiso por proyecto: hoy `serviceAccess` (`lib/crm/service-keys.ts`) es un solo interruptor global sin vencimiento. Propuesta: interruptor por servicio (GitHub, Supabase, Vercel), solo lectura, con vencimiento (apagado al cerrar el proyecto o tras unas horas), y un mensaje de evento en el hilo cada vez que un agente consulta algo. Después, paso 3: modo "Investigar" uno a uno.

## Pendientes ajenos a este trabajo
Claude aparece "Needs key" en la sala: falta pegar su llave en Settings → AGENTS — API KEYS.

## Despliegue (2026-12-08)
PR #164 unido a main (commit b32cc4f). Vercel: preview y producción en estado success; "Next.js source build" pasó. El chequeo "Synthetic push endpoint tests" falla igual en main antes de este cambio (no es de este trabajo). Falta que Miguel pruebe en su teléfono: abrir la Sala, comprobar que el hilo conserva más de 80 mensajes, usar el filtro por agente y encender/apagar el acceso de proyecto (debe aparecer un evento en el hilo).

## Más espacio para los mensajes en el teléfono (2026-12-08, tarde)
Solo clases en `agent-workspace.tsx`, sin cambiar lógica: tarjetas de agentes más compactas (88 px, avatar 36), encabezado del tema más bajo (sin la línea de estado), textos de ayuda del cierre y del micrófono ocultos en teléfono (el error de voz sí se ve), y el hilo reserva al menos 58 % del alto de la pantalla. Escritorio sin cambios. Falta que Miguel lo vea en su teléfono; si aún falta espacio, siguiente candidato: colapsar la franja de agentes con un botón.

## Mensajes primero en el teléfono (2026-12-08, 17:45)
Miguel mandó captura: el brief fijo, el progreso del proyecto y el aviso amarillo seguían empujando el hilo fuera de la pantalla. Cambio (solo teléfono, clases y un estado `panelsOpen`): una barra "Brief y progreso del proyecto · Ver/Ocultar" con ambos bloques plegados por defecto, y el aviso amarillo limitado a 2 líneas. Escritorio sin cambios.
Hallazgo aparte: la sala muestra "LOCAL-ONLY TEST MODE: cloud topic storage is unavailable" y "Local-only / archive pending": el guardado en la nube de los temas (`/api/agent-threads`, tabla `agent_threads`) no está funcionando en producción; el hilo vive solo en el teléfono. Pendiente investigar (¿migración `20261204200000_agent_threads.sql` sin aplicar en el Supabase de producción? ¿sesión CRM sin iniciar?). No se tocó.

## Seguimiento claro del chat (2026-12-08, 17:50)
Pedido de Miguel: poder seguir mejor la conversación. Hecho (solo `agent-workspace.tsx`):
1. Barra fija arriba del hilo: "X y Y están respondiendo…" mientras corre la ronda; al terminar, "Última respuesta: agente · hora".
2. Botón "↓ Último · N nuevos" cuando Miguel subió a releer; la vista ya no lo baja a la fuerza con cada mensaje nuevo (solo sigue si está al final o acaba de enviar).
Pendiente si Miguel lo quiere: agrupar respuestas bajo su pregunta y recortar respuestas largas con "Ver más".
Pendiente aparte: el guardado en la nube de los temas no funciona en producción ("Local-only / archive pending"); investigar.

## Causa del "Local-only / archive pending" (2026-12-08, 18:00)
Registros de producción: `POST /api/agent-threads` → `save failed: 23514` (check_violation) en cada guardado. La tabla existe y la sesión funciona; lo que falla es la restricción `agent_threads_participants_allowed`, que solo admite deepseek/openai/anthropic/gemini/xai, mientras la app ya usa también muse, openrouter, zai, groq, etc. (en la captura de Miguel había OpenRouter en la sala). Lo mismo aplica a `agent_tool_permissions.agent_id`.
Arreglo propuesto, NO aplicado: `supabase/proposals/20261208_agent_threads_allow_all_agents.sql` (aditivo, en una transacción). Necesita OK de Miguel y respaldo; el conector de Supabase de esta sesión solo ve 4 proyectos pausados y ninguno es claramente el de producción del CRM, así que Miguel debe correrlo en el SQL Editor de su proyecto CRM.
Mientras tanto, la sala guarda en la nube solo si todos sus agentes son de los 5 originales.
