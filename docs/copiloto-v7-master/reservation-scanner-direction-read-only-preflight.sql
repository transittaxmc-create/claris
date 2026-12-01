-- Reservation Scanner legacy-direction preflight (READ-ONLY)
-- REVIEW ONLY: execute only in a disposable environment or after separately
-- approved read-only access to the dedicated CRM project. No message body fields.
-- Target project ref: mimgwleghecseoymgdug (verify before use).
-- Confirm all referenced columns exist via information_schema first.

-- 1) Verify expected indicators exist and their types.
select column_name, data_type, is_nullable
from information_schema.columns
where table_schema='public' and table_name='crm_messages'
  and column_name in ('direction','status','send_state','send_via','sent_at','dispatched_at')
order by column_name;

-- 2) Indicator cross-tab, counts only; do not return message contents.
select status, send_state, send_via,
       (sent_at is not null) as has_sent_at,
       (dispatched_at is not null) as has_dispatched_at,
       count(*) as row_count
from public.crm_messages
group by status, send_state, send_via,
         (sent_at is not null), (dispatched_at is not null)
order by row_count desc;

-- 3) Rows requiring reconciliation; counts only, no payload/message body.
select count(*) as unresolved_direction_count
from public.crm_messages
where direction is null or btrim(direction) = '';

-- 4) Candidate outbound indicator counts separately, not an automatic mapping.
select
 count(*) filter (where status in ('approved','sent')) as status_outbound_candidate,
 count(*) filter (where sent_at is not null) as sent_at_candidate,
 count(*) filter (where dispatched_at is not null) as dispatched_at_candidate,
 count(*) filter (where send_state is not null and send_state <> '') as send_state_present,
 count(*) filter (where send_via is not null and send_via <> '') as send_via_present
from public.crm_messages;

-- Any mapping is a human-reviewed decision; absence of outbound indicators
-- alone does NOT establish inbound. The revised migration fails closed when
-- direction remains unresolved.
