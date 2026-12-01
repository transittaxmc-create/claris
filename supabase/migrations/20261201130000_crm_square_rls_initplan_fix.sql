-- Avoid per-row auth.jwt() evaluation in Square AAL2 policies.
-- Also cover the composite owner foreign key used by receipt actions.
drop policy if exists crm_square_connections_insert_own on public.crm_square_connections;
create policy crm_square_connections_insert_own on public.crm_square_connections for insert to authenticated
  with check((select auth.uid())=user_id and ((select auth.jwt())->>'aal')='aal2');

drop policy if exists crm_square_connections_update_own on public.crm_square_connections;
create policy crm_square_connections_update_own on public.crm_square_connections for update to authenticated
  using((select auth.uid())=user_id and ((select auth.jwt())->>'aal')='aal2')
  with check((select auth.uid())=user_id and ((select auth.jwt())->>'aal')='aal2');

drop policy if exists crm_square_connections_delete_own on public.crm_square_connections;
create policy crm_square_connections_delete_own on public.crm_square_connections for delete to authenticated
  using((select auth.uid())=user_id and ((select auth.jwt())->>'aal')='aal2');

drop policy if exists crm_square_checkouts_insert_own on public.crm_square_checkouts;
create policy crm_square_checkouts_insert_own on public.crm_square_checkouts for insert to authenticated
  with check((select auth.uid())=user_id and ((select auth.jwt())->>'aal')='aal2');

drop policy if exists crm_square_checkouts_update_own on public.crm_square_checkouts;
create policy crm_square_checkouts_update_own on public.crm_square_checkouts for update to authenticated
  using((select auth.uid())=user_id and ((select auth.jwt())->>'aal')='aal2')
  with check((select auth.uid())=user_id and ((select auth.jwt())->>'aal')='aal2');

drop policy if exists crm_square_receipt_actions_insert_own on public.crm_square_receipt_actions;
create policy crm_square_receipt_actions_insert_own on public.crm_square_receipt_actions for insert to authenticated
  with check((select auth.uid())=user_id and ((select auth.jwt())->>'aal')='aal2');

drop policy if exists crm_square_receipt_actions_update_own on public.crm_square_receipt_actions;
create policy crm_square_receipt_actions_update_own on public.crm_square_receipt_actions for update to authenticated
  using((select auth.uid())=user_id and ((select auth.jwt())->>'aal')='aal2')
  with check((select auth.uid())=user_id and ((select auth.jwt())->>'aal')='aal2');

create index if not exists crm_square_receipt_actions_reservation_owner_idx
  on public.crm_square_receipt_actions(reservation_id,user_id);
