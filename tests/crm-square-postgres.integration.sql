-- Validate that Square writes and settlement require owner-scoped AAL2.
do $$ begin
if not exists(select 1 from pg_class where relname='crm_square_connections')then raise exception 'connections missing';end if;
if not exists(select 1 from pg_class where relname='crm_square_checkouts')then raise exception 'checkouts missing';end if;
if not exists(select 1 from pg_class where relname='crm_square_receipt_actions')then raise exception 'receipt actions missing';end if;
if exists(select 1 from pg_class where relname='crm_square_webhook_events')then raise exception 'webhook ledger must not exist';end if;
if not(select relrowsecurity from pg_class where oid='public.crm_square_connections'::regclass)then raise exception 'connections RLS disabled';end if;
if not(select relrowsecurity from pg_class where oid='public.crm_square_checkouts'::regclass)then raise exception 'checkouts RLS disabled';end if;
if not(select relrowsecurity from pg_class where oid='public.crm_square_receipt_actions'::regclass)then raise exception 'receipt RLS disabled';end if;
if has_table_privilege('anon','public.crm_square_connections','select')then raise exception 'anon can read encrypted credentials';end if;
if not exists(select 1 from pg_trigger where tgname='crm_square_checkouts_owner_guard')then raise exception 'checkout owner guard missing';end if;
if not exists(select 1 from pg_trigger where tgname='crm_square_reservations_payment_guard')then raise exception 'reservation payment lock missing';end if;
if not exists(select 1 from pg_proc where proname='crm_square_complete_checkout')then raise exception 'atomic settlement function missing';end if;
if not exists(select 1 from pg_policies where schemaname='public' and tablename='crm_square_connections' and policyname='crm_square_connections_insert_own' and with_check like '%aal2%')then raise exception 'Square connection inserts do not require AAL2';end if;
if not exists(select 1 from pg_policies where schemaname='public' and tablename='crm_square_checkouts' and policyname='crm_square_checkouts_insert_own' and with_check like '%aal2%')then raise exception 'Square checkout inserts do not require AAL2';end if;
if not exists(select 1 from pg_policies where schemaname='public' and tablename='crm_square_receipt_actions' and policyname='crm_square_receipt_actions_insert_own' and with_check like '%aal2%')then raise exception 'Square receipt actions do not require AAL2';end if;
if position('aal2' in (select prosrc from pg_proc where proname='crm_square_complete_checkout' limit 1))=0 then raise exception 'settlement RPC does not enforce AAL2';end if;
if not has_function_privilege('authenticated','public.crm_square_complete_checkout(uuid,text,text,timestamp with time zone)','execute')then raise exception 'authenticated settlement execute missing';end if;
if has_function_privilege('anon','public.crm_square_complete_checkout(uuid,text,text,timestamp with time zone)','execute')then raise exception 'anon can execute settlement';end if;
if not exists(select 1 from pg_constraint where conname='crm_square_receipt_actions_reservation_owner_fk')then raise exception 'receipt owner foreign key missing';end if;
end $$;
