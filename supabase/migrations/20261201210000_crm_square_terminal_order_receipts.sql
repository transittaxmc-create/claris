-- Link each Square Terminal checkout to a durable, itemized Square Order.
-- The order is created idempotently before the Terminal checkout and reused on retries.
alter table public.crm_square_checkouts
  add column if not exists square_order_id text;

create unique index if not exists crm_square_checkouts_square_order_id_uidx
  on public.crm_square_checkouts(square_order_id)
  where square_order_id is not null;
