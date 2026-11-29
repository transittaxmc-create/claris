-- CRM — marcador de tarifa preferencial TODO INCLUIDO en reservas
-- (Punto 26 del inventario de toda la app, decisión de Miguel en
-- llamada, 2026-11-28): cuando una reserva usa la tarifa preferencial
-- del cliente (caso Mr. Shah: $55 JFK / $90 Manhattan), el precio es
-- CERRADO — el total a cobrar es la tarifa plana y los peajes NO se
-- suman encima (su detalle queda en las notas de la reserva, para
-- Miguel). fare_all_in = true marca ese camino; sin el marcador, el
-- total sigue siendo fare + tolls + espera.
--
-- SOLO proyecto Supabase exclusivo del CRM (mimgwleghecseoymgdug).
-- NO tocar el Supabase financiero.
--
-- Aplicación: pegar en el SQL Editor del proyecto del CRM y ejecutar.
-- El código degrada sin romper si esta migración aún no se aplicó: la
-- ruta /api/crm/state reintenta las reservas sin la columna nueva y el
-- marcador queda solo en el dispositivo; la tarifa y todo lo demás
-- viajan igual que siempre. En cuanto la columna exista, el marcador
-- viaja a la nube como cualquier otro campo de la reserva.
-- La tabla crm_reservations ya tiene RLS por dueño; una columna nueva
-- no necesita políticas nuevas.

alter table public.crm_reservations
  add column if not exists fare_all_in boolean not null default false;
