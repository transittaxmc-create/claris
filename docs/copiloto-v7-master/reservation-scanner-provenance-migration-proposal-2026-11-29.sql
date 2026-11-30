-- Copiloto V7 Reservation Scanner provenance schema
-- STATUS: DESIGN APPROVED; EXECUTION NOT AUTHORIZED. DO NOT EXECUTE until Miguel separately authorizes migration execution after read-only schema/RLS/Storage audit.
-- Target: dedicated CRM Supabase project mimgwleghecseoymgdug ONLY.
-- Related security finding: docs/copiloto-v7-master/crm-messages-anon-insert-security-finding-2026-11-29.md
-- This proposal does not touch the legacy finance project.
--
-- Read-only audit completed 2026-11-29:
-- - Applied migrations: 20261126024701, 20261126033314, 20261126035245,
--   20261127224018, 20261127224752 (five total).
-- - crm_messages currently has no lane/fn/direction or scanner provenance columns.
-- - crm_messages RLS is enabled; four authenticated owner-scoped policies exist.
-- - A separate legacy crm_messages_anon_insert policy + anon INSERT grant
--   (WITH CHECK true) and SECURITY DEFINER owner-fill trigger were found.
--   This is a production security blocker; this scanner migration does not
--   modify it. Resolve it separately with an approved webhook authentication design.
-- - crm-client-photos is private and has authenticated owner-folder policies
--   for SELECT/INSERT/UPDATE/DELETE. No Storage policy change is needed here.
-- - Bucket has no size/MIME restrictions; the application enforces the scanner
--   6 MiB per-image limit and JPEG/PNG/WebP signature validation.
--
-- Still required before execution:
-- 1) The read-only audit confirms prepared migrations 20261128143000 and
--    20261128190000 are NOT applied. This scanner migration is self-contained
--    for lane/fn/direction + provenance columns; do not replay the prepared
--    batches as part of this scanner step.
-- 2) Review duplicates and rollback/recovery plan; verify all SQL against the
--    exact live schema one final time. Obtain separate explicit execution approval.
-- 3) Resolve the separate anon INSERT/webhook security finding before any
--    production enablement; this proposal deliberately leaves that policy untouched.
--
-- Design: reuse crm_messages and the existing private crm-client-photos
-- bucket. Evidence object paths use:
--   <user_id>/reservation-scans/<message_id>/<evidence_id>.<ext>
-- The live owner-folder policies were read-only verified; the migration does not alter them.
--
-- No Storage policy is broadened here. No public bucket is created.

begin;

-- Reconcile the lane foundation if the prepared lane migration is not yet
-- reflected in the live schema. IF NOT EXISTS makes these additions
-- compatible with an already-applied copy of that migration.
alter table public.crm_messages
  add column if not exists lane text,
  add column if not exists fn text,
  add column if not exists direction text,
  add column if not exists source_type text not null default 'conversation',
  add column if not exists source_platform text not null default '',
  add column if not exists source_reference text not null default '',
  add column if not exists source_metadata jsonb not null default '{}'::jsonb,
  add column if not exists extraction_original jsonb not null default '{}'::jsonb,
  add column if not exists extraction_reviewed jsonb not null default '{}'::jsonb,
  add column if not exists evidence jsonb not null default '[]'::jsonb,
  add column if not exists evidence_hashes text[] not null default '{}'::text[],
  add column if not exists dedupe_key text,
  add column if not exists scan_attempt_key text,
  add column if not exists source_review_state text not null default 'not_applicable';

-- Preserve old lane values while allowing the canonical business lanes.
-- Empty strings are the app's historical "unassigned" representation;
-- normalize them to NULL before applying the constraint.
update public.crm_messages set lane = null where lane = '';

do $$
declare
  invalid_lanes text[];
  invalid_directions text[];
begin
  select array_agg(distinct lane)
    into invalid_lanes
  from public.crm_messages
  where lane is not null
    and lane not in (
      'sms_transport',
      'wa_business_transport', -- legacy compatibility; no new records should use it
      'wa_personal',
      'taxes',
      'transport_reservations'
    );

  if invalid_lanes is not null then
    raise exception 'Unexpected crm_messages.lane values; review/backfill before migration: %', invalid_lanes;
  end if;

  select array_agg(distinct direction)
    into invalid_directions
  from public.crm_messages
  where direction not in ('inbound', 'outbound');

  if invalid_directions is not null then
    raise exception 'Unexpected crm_messages.direction values; review/backfill before migration: %', invalid_directions;
  end if;
end $$;

-- FAIL-CLOSED direction backfill gate.
-- Never infer inbound merely because outbound indicators are absent.
-- Reconcile legacy rows through a separate read-only report and an explicitly
-- reviewed mapping before rerunning this proposal. This guard avoids silently
-- classifying ambiguous legacy messages.
do $
begin
  if exists (
    select 1 from public.crm_messages
    where direction is null or btrim(direction) = ''
  ) then
    raise exception 'Unresolved legacy direction values: reconcile inbound/outbound explicitly before migration; no automatic inference permitted';
  end if;
end $;


update public.crm_messages
set source_type = 'conversation'
where source_type is null or source_type = '';

update public.crm_messages
set source_platform = ''
where source_platform is null;

update public.crm_messages
set source_reference = ''
where source_reference is null;

update public.crm_messages
set source_metadata = '{}'::jsonb
where source_metadata is null;

update public.crm_messages
set extraction_original = '{}'::jsonb
where extraction_original is null;

update public.crm_messages
set extraction_reviewed = '{}'::jsonb
where extraction_reviewed is null;

update public.crm_messages
set evidence = '[]'::jsonb
where evidence is null;

update public.crm_messages
set evidence_hashes = '{}'::text[]
where evidence_hashes is null;

update public.crm_messages
set source_review_state = 'not_applicable'
where source_review_state is null or source_review_state = '';

alter table public.crm_messages
  alter column direction set default 'inbound',
  alter column direction set not null,
  alter column source_type set default 'conversation',
  alter column source_type set not null,
  alter column source_platform set default '',
  alter column source_platform set not null,
  alter column source_reference set default '',
  alter column source_reference set not null,
  alter column source_metadata set default '{}'::jsonb,
  alter column source_metadata set not null,
  alter column extraction_original set default '{}'::jsonb,
  alter column extraction_original set not null,
  alter column extraction_reviewed set default '{}'::jsonb,
  alter column extraction_reviewed set not null,
  alter column evidence set default '[]'::jsonb,
  alter column evidence set not null,
  alter column evidence_hashes set default '{}'::text[],
  alter column evidence_hashes set not null,
  alter column source_review_state set default 'not_applicable',
  alter column source_review_state set not null;

alter table public.crm_messages
  drop constraint if exists crm_messages_lane_check;

alter table public.crm_messages
  add constraint crm_messages_lane_check
  check (
    lane is null
    or lane in (
      'sms_transport',
      'wa_business_transport',
      'wa_personal',
      'taxes',
      'transport_reservations'
    )
  ) not valid;

alter table public.crm_messages
  validate constraint crm_messages_lane_check;

-- Scanner source columns were added in the initial ALTER above, before backfill/validation.

do $$
declare
  invalid_sources text[];
  invalid_review_states text[];
begin
  select array_agg(distinct source_type)
    into invalid_sources
  from public.crm_messages
  where source_type not in ('conversation', 'reservation_scan', 'job_offer');

  if invalid_sources is not null then
    raise exception 'Unexpected crm_messages.source_type values: %', invalid_sources;
  end if;

  select array_agg(distinct source_review_state)
    into invalid_review_states
  from public.crm_messages
  where source_review_state not in (
    'not_applicable', 'pending', 'needs_review', 'linked', 'dismissed'
  );

  if invalid_review_states is not null then
    raise exception 'Unexpected crm_messages.source_review_state values: %', invalid_review_states;
  end if;

  if exists (
    select 1
    from public.crm_messages
    where jsonb_typeof(source_metadata) is distinct from 'object'
       or jsonb_typeof(extraction_original) is distinct from 'object'
       or jsonb_typeof(extraction_reviewed) is distinct from 'object'
       or jsonb_typeof(evidence) is distinct from 'array'
  ) then
    raise exception 'Unexpected scanner provenance JSON shape; inspect rows before migration';
  end if;
end $$;

alter table public.crm_messages
  drop constraint if exists crm_messages_direction_check,
  drop constraint if exists crm_messages_source_type_check,
  drop constraint if exists crm_messages_source_review_state_check,
  drop constraint if exists crm_messages_source_metadata_object_check,
  drop constraint if exists crm_messages_extraction_original_object_check,
  drop constraint if exists crm_messages_extraction_reviewed_object_check,
  drop constraint if exists crm_messages_evidence_array_check;

alter table public.crm_messages
  add constraint crm_messages_direction_check
    check (direction in ('inbound', 'outbound')) not valid,
  add constraint crm_messages_source_type_check
    check (source_type in ('conversation', 'reservation_scan', 'job_offer')) not valid,
  add constraint crm_messages_source_review_state_check
    check (source_review_state in (
      'not_applicable', 'pending', 'needs_review', 'linked', 'dismissed'
    )) not valid,
  add constraint crm_messages_source_metadata_object_check
    check (jsonb_typeof(source_metadata) = 'object') not valid,
  add constraint crm_messages_extraction_original_object_check
    check (jsonb_typeof(extraction_original) = 'object') not valid,
  add constraint crm_messages_extraction_reviewed_object_check
    check (jsonb_typeof(extraction_reviewed) = 'object') not valid,
  add constraint crm_messages_evidence_array_check
    check (jsonb_typeof(evidence) = 'array') not valid;

alter table public.crm_messages
  validate constraint crm_messages_direction_check,
  validate constraint crm_messages_source_type_check,
  validate constraint crm_messages_source_review_state_check,
  validate constraint crm_messages_source_metadata_object_check,
  validate constraint crm_messages_extraction_original_object_check,
  validate constraint crm_messages_extraction_reviewed_object_check,
  validate constraint crm_messages_evidence_array_check;

-- A stable server-computed booking fingerprint prevents concurrent duplicate
-- scanner messages. NULL means identity was too weak; those records are never
-- auto-merged and remain subject to manual duplicate review.
do $$
begin
  if exists (
    select 1
    from public.crm_messages
    where source_type = 'reservation_scan'
      and dedupe_key is not null
    group by user_id, dedupe_key
    having count(*) > 1
  ) then
    raise exception 'Duplicate reservation-scan dedupe keys already exist; reconcile before creating unique index';
  end if;
end $$;

create unique index if not exists crm_messages_reservation_scan_dedupe_uidx
  on public.crm_messages (user_id, dedupe_key)
  where source_type = 'reservation_scan' and dedupe_key is not null;

-- Same-batch retry idempotency is separate from the booking dedupe key:
-- weak booking identity keeps dedupe_key NULL, while a repeated save request
-- from the same confirmed scan attempt still resolves to one source message.
create unique index if not exists crm_messages_reservation_scan_attempt_uidx
  on public.crm_messages (user_id, scan_attempt_key)
  where source_type = 'reservation_scan' and scan_attempt_key is not null;
 
-- A scanner source can be linked only after the owner saves a reservation.
-- Enforce one source ↔ one reservation at the database boundary as well.
do $$
begin
  if exists (
    select 1 from public.crm_messages
    where source_type = 'reservation_scan'
      and reservation_id is not null
    group by user_id, reservation_id
    having count(*) > 1
  ) then
    raise exception 'A reservation is already linked to multiple scanner sources; reconcile before creating unique index';
  end if;
end $$;

alter table public.crm_messages
  drop constraint if exists crm_messages_scanner_link_state_check;

alter table public.crm_messages
  add constraint crm_messages_scanner_link_state_check
  check (
    source_type <> 'reservation_scan'
    or ((source_review_state = 'linked') = (reservation_id is not null))
  ) not valid;
alter table public.crm_messages
  validate constraint crm_messages_scanner_link_state_check;

create unique index if not exists crm_messages_reservation_scan_reservation_uidx
  on public.crm_messages (user_id, reservation_id)
  where source_type = 'reservation_scan' and reservation_id is not null;

create index if not exists crm_messages_reservation_scan_review_idx
  on public.crm_messages (user_id, source_review_state, created_at desc)
  where source_type = 'reservation_scan';

create index if not exists crm_messages_evidence_hashes_gin_idx
  on public.crm_messages using gin (evidence_hashes);

commit;

-- Post-migration verification (read-only):
-- 1) Confirm the new columns and CHECK constraints exist.
-- 2) Confirm crm_messages RLS remains enabled and the four authenticated
--    owner-scoped policies remain unchanged. Verify the pre-existing anon INSERT
--    policy has been separately hardened before production. This migration
--    intentionally does not alter webhook policy behavior.
-- 3) Confirm crm-client-photos is private and Storage SELECT/INSERT/UPDATE/
--    DELETE policies still restrict the first folder to auth.uid().
-- 4) Confirm ordinary conversation rows default to source_type=conversation
--    and source_review_state=not_applicable.
-- 5) Confirm no scanner row can be created with a foreign-owner evidence path.
