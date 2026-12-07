-- Prevent browser-authenticated users from forging Square linkage metadata
-- through the existing crm_clients table grants. Only trusted service_role
-- code may set or change the Square customer ID and sync state.
create or replace function public.crm_clients_protect_square_link()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if current_user <> 'service_role' then
    if tg_op = 'INSERT' then
      if new.square_customer_id is not null
        or new.square_sync_state <> 'not_linked'
        or new.square_synced_at is not null then
        raise exception 'square_link_fields_are_server_managed'
          using errcode = '42501';
      end if;
    elsif tg_op = 'UPDATE' then
      if new.square_customer_id is distinct from old.square_customer_id
        or new.square_sync_state is distinct from old.square_sync_state
        or new.square_synced_at is distinct from old.square_synced_at then
        raise exception 'square_link_fields_are_server_managed'
          using errcode = '42501';
      end if;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.crm_clients_protect_square_link() from public, anon, authenticated;

drop trigger if exists crm_clients_protect_square_link on public.crm_clients;
create trigger crm_clients_protect_square_link
before insert or update of square_customer_id, square_sync_state, square_synced_at
on public.crm_clients
for each row execute function public.crm_clients_protect_square_link();

comment on function public.crm_clients_protect_square_link() is
  'Only trusted service_role server code may set or change Square customer linkage fields; authenticated browser clients cannot forge provider IDs or sync state.';
