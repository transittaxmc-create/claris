-- §191 (Miguel 2026-12-11 ~13:01 EST): clasificación editable de
-- toda persona en Copiloto — cliente / familia / amigos / hermanos
-- / business / por clasificar. La app ya sincroniza la categoría
-- en el marcador de notes; esta columna le da su casa propia.
-- Pegar en el SQL Editor del Supabase del CRM (mimgwleghecseoymgdug).
alter table public.crm_clients
  add column if not exists person_category text not null default 'client'
  check (person_category in ('client','family','friends','siblings','business','unclassified'));

-- Rellena desde el marcador que la app ya guarda en notes.
update public.crm_clients
set person_category = substring(notes from '\[Copiloto category: (client|family|friends|siblings|business|unclassified)\]\s*$')
where notes ~ '\[Copiloto category: (client|family|friends|siblings|business|unclassified)\]\s*$';

create index if not exists crm_clients_person_category_idx
  on public.crm_clients (user_id, person_category);
