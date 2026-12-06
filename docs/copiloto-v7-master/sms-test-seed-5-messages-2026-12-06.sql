-- SMS de prueba: 5 mensajes inbound simulados (cliente 934-200-8109 → Copilot 934-208-1400)
-- Fecha: 2026-12-06
-- Uso: pegar en el SQL Editor de Supabase. is_test = true para borrarlos después.
-- Limpieza: la primera línea borra cualquier corrida anterior de pruebas.

-- 1. Limpiar pruebas anteriores
delete from public.crm_messages where is_test = true;

-- 2. Insertar los 5 mensajes de prueba
insert into public.crm_messages (channel, from_phone, from_name, body, status, needs_follow_up, is_test, direction, lane) values
('sms', '19342008109', 'Cliente Prueba', 'Recogeme en 21st Street Astoria a las 8am, voy al JFK terminal 4', 'pending', true, true, 'inbound', 'sms'),
('sms', '19342008109', 'Cliente Prueba', 'Necesito recoger en Forest Hills mañana y dejar en Rockefeller Plaza', 'pending', true, true, 'inbound', 'sms'),
('sms', '19342008109', 'Cliente Prueba', 'Consulta: tengo disponibilidad el sábado de Long Beach a LaGuardia?', 'pending', true, true, 'inbound', 'sms'),
('sms', '19342008109', 'Cliente Prueba', 'Recogeme en Jamaica y llévame al Newark, vuelo a las 3pm', 'pending', true, true, 'inbound', 'sms'),
('sms', '19342008109', 'Cliente Prueba', 'Agenda para el viernes: Shore Boulevard Astoria a Grand Central', 'pending', true, true, 'inbound', 'sms');