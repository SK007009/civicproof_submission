-- CivicProof pending migrations 0004–0007. Run once on the intended project.
begin;
do $$
begin
  if to_regclass('public.civicproof_reports') is null or to_regclass('public.civicproof_profiles') is null or to_regclass('public.civicproof_media') is null then
    raise exception 'Base schema missing. Apply 0001–0003 first.';
  end if;
  if to_regprocedure('public.civicproof_link_report(uuid,uuid,integer,double precision,text)') is not null
    or to_regclass('public.civicproof_repairs') is not null
    or to_regprocedure('public.civicproof_claim_officer(uuid,uuid)') is not null
    or to_regprocedure('public.civicproof_create_citizen_report(uuid,jsonb)') is not null then
    raise exception 'One or more pending migrations already exist. Review migration history before running this bundle.';
  end if;
  if (select count(*) from public.civicproof_profiles where role = 'officer') > 1 then
    raise exception 'Multiple officers exist. Reconcile them before applying 0006.';
  end if;
end;
$$;

-- 0004_link_report.sql

-- Link only a newly created provisional report to a still-current, compatible ticket.
-- The server supplies validated comparison evidence; this function rechecks location,
-- scope, version and report ownership while holding row locks.
create or replace function public.civicproof_link_report(
  p_report_id uuid,
  p_target_ticket_id uuid,
  p_expected_version integer,
  p_score double precision,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  source_id uuid;
  source_ticket public.civicproof_tickets%rowtype;
  target_ticket public.civicproof_tickets%rowtype;
  source_report public.civicproof_reports%rowtype;
  distance_m double precision;
  source_rank integer;
  target_rank integer;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  if p_score is null or p_score < 0.75 or p_score > 1 or p_reason is null or char_length(trim(p_reason)) not between 3 and 400 then
    raise exception 'invalid comparison evidence' using errcode = '22023';
  end if;
  select * into source_report from public.civicproof_reports where id = p_report_id for update;
  if not found then raise exception 'report not found'; end if;
  source_id := source_report.ticket_id;
  if source_id = p_target_ticket_id then raise exception 'already linked'; end if;
  select * into source_ticket from public.civicproof_tickets where id = source_id for update;
  select * into target_ticket from public.civicproof_tickets where id = p_target_ticket_id for update;
  if not found then raise exception 'target not found'; end if;
  if source_ticket.ward_id <> target_ticket.ward_id
    or source_ticket.category <> target_ticket.category
    or target_ticket.status not in ('open', 'acknowledged', 'in_progress')
    or target_ticket.version <> p_expected_version
    or target_ticket.created_at > source_ticket.created_at
    or source_report.location_source <> 'device'
    or source_report.accuracy_m is null or source_report.accuracy_m > 30
    or (select count(*) from public.civicproof_reports where ticket_id = source_id) <> 1
    or not exists (
      select 1 from public.civicproof_reports r where r.ticket_id = p_target_ticket_id
        and r.location_source = 'device' and r.accuracy_m <= 30
    ) then
    raise exception 'candidate changed or evidence is insufficient' using errcode = '40001';
  end if;
  distance_m := 6371000 * 2 * asin(sqrt(least(1, greatest(0,
    power(sin(radians(source_ticket.latitude - target_ticket.latitude) / 2), 2)
    + cos(radians(source_ticket.latitude)) * cos(radians(target_ticket.latitude))
      * power(sin(radians(source_ticket.longitude - target_ticket.longitude) / 2), 2)
  ))));
  if distance_m > 50 then raise exception 'candidate is outside radius' using errcode = '40001'; end if;

  source_rank := case source_ticket.severity when 'critical' then 5 when 'high' then 4 when 'medium' then 3 when 'low' then 2 else 1 end;
  target_rank := case target_ticket.severity when 'critical' then 5 when 'high' then 4 when 'medium' then 3 when 'low' then 2 else 1 end;
  update public.civicproof_tickets set
    possible_critical = source_ticket.possible_critical or target_ticket.possible_critical,
    severity = case when source_rank > target_rank then source_ticket.severity else target_ticket.severity end,
    sla_due_at = least(source_ticket.sla_due_at, target_ticket.sla_due_at),
    version = version + 1,
    updated_at = now()
  where id = p_target_ticket_id;
  update public.civicproof_reports set ticket_id = p_target_ticket_id,
    reason_codes = array_append(array_remove(reason_codes, 'MATCH_REVIEW:' || p_target_ticket_id::text), 'MATCH_LINKED')
  where id = p_report_id;
  update public.civicproof_ticket_events set
    ticket_id = p_target_ticket_id,
    event_type = case when event_type = 'created' then 'provisional_report_created' else event_type end
  where ticket_id = source_id;
  delete from public.civicproof_tickets where id = source_id;
  insert into public.civicproof_ticket_events (ticket_id, event_type, reason, new_state)
  values (p_target_ticket_id, 'report_linked', p_reason, jsonb_build_object(
    'report_id', p_report_id, 'provisional_ticket_id', source_id,
    'distance_m', distance_m, 'score', p_score
  ));
  return p_target_ticket_id;
end;
$$;

revoke all on function public.civicproof_link_report(uuid, uuid, integer, double precision, text) from public, anon, authenticated;
grant execute on function public.civicproof_link_report(uuid, uuid, integer, double precision, text) to service_role;


-- 0005_officer_workflows.sql

alter table public.civicproof_tickets
  add column redirect_ticket_id uuid references public.civicproof_tickets(id);

create table public.civicproof_repairs (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.civicproof_tickets(id),
  media_id uuid not null unique references public.civicproof_media(id),
  officer_id uuid not null references auth.users(id),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index civicproof_repairs_ticket_idx on public.civicproof_repairs(ticket_id, created_at desc);
-- Preserve repair attachments and redirects created by the base-schema journal fallback.
insert into public.civicproof_repairs (ticket_id, media_id, officer_id, note, created_at)
select e.ticket_id, m.id, e.actor_id, left(coalesce(e.reason, ''), 500), e.created_at
from public.civicproof_ticket_events e join public.civicproof_media m on m.id::text = e.new_state->>'media_id'
where e.event_type = 'repair_uploaded' and e.actor_id is not null and m.report_id is null
on conflict (media_id) do nothing;
update public.civicproof_tickets t set redirect_ticket_id = x.target_id
from (select distinct on (e.ticket_id) e.ticket_id, target.id as target_id
  from public.civicproof_ticket_events e join public.civicproof_tickets target on target.id::text = e.new_state->>'target_ticket_id'
  where e.event_type = 'report_reassigned' order by e.ticket_id, e.created_at desc) x
where t.id = x.ticket_id and t.status = 'closed' and t.redirect_ticket_id is null;
alter table public.civicproof_repairs enable row level security;
create policy "officers read own ward repairs" on public.civicproof_repairs for select to authenticated using (
  exists (select 1 from public.civicproof_tickets t
    join public.civicproof_profiles p on p.user_id = (select auth.uid())
    where t.id = civicproof_repairs.ticket_id and p.role in ('officer', 'admin')
      and (p.role = 'admin' or p.ward_id = t.ward_id))
);

create or replace function public.civicproof_set_sla() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.sla_due_at := new.created_at + case
    when new.possible_critical or new.severity = 'critical' then interval '2 hours'
    when new.severity in ('high', 'uncertain') then interval '8 hours'
    when new.severity = 'medium' then interval '24 hours'
    else interval '48 hours' end;
  return new;
end;
$$;
create trigger civicproof_ticket_sla before insert on public.civicproof_tickets
  for each row execute function public.civicproof_set_sla();
update public.civicproof_tickets set sla_due_at = least(sla_due_at, created_at + case
  when possible_critical or severity = 'critical' then interval '2 hours'
  when severity in ('high', 'uncertain') then interval '8 hours'
  when severity = 'medium' then interval '24 hours' else interval '48 hours' end)
where status in ('open', 'acknowledged', 'in_progress');

create or replace function public.civicproof_officer_transition(
  p_actor uuid, p_ticket uuid, p_version integer, p_status text, p_reason text
) returns integer language plpgsql security definer set search_path = '' as $$
declare t public.civicproof_tickets%rowtype; p public.civicproof_profiles%rowtype;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'service role required' using errcode = '42501'; end if;
  select * into t from public.civicproof_tickets where id = p_ticket for update;
  if not found then raise exception 'ticket not found' using errcode = 'P0002'; end if;
  select * into p from public.civicproof_profiles where user_id = p_actor;
  if not found or p.role not in ('officer', 'admin') or (p.role <> 'admin' and p.ward_id is distinct from t.ward_id) then
    raise exception 'officer scope required' using errcode = '42501';
  end if;
  if t.version <> p_version or t.redirect_ticket_id is not null then raise exception 'stale ticket' using errcode = '40001'; end if;
  if p_reason is null or char_length(trim(p_reason)) not between 3 and 500 then raise exception 'reason required' using errcode = '22023'; end if;
  if not ((t.status = 'open' and p_status = 'acknowledged')
    or (t.status = 'acknowledged' and p_status = 'in_progress')
    or (t.status = 'in_progress' and p_status = 'resolved')
    or (t.status = 'resolved' and p_status = 'open')) then
    raise exception 'invalid transition' using errcode = '40001';
  end if;
  if p_status = 'resolved' and (
    not exists (select 1 from public.civicproof_media m join public.civicproof_reports r on r.id = m.report_id
      where r.ticket_id = p_ticket and m.public_approved and m.public_storage_key is not null)
    or not exists (select 1 from public.civicproof_repairs f join public.civicproof_media m on m.id = f.media_id
      where f.ticket_id = p_ticket and m.public_approved and m.public_storage_key is not null)
  ) then raise exception 'approved before and after evidence required' using errcode = '40001'; end if;
  update public.civicproof_tickets set status = p_status, version = version + 1, updated_at = now(),
    resolved_at = case when p_status = 'resolved' then now() when p_status = 'open' then null else resolved_at end
  where id = p_ticket;
  insert into public.civicproof_ticket_events (ticket_id, actor_id, event_type, reason, previous_state, new_state)
  values (p_ticket, p_actor, 'status_changed', trim(p_reason), jsonb_build_object('status', t.status, 'version', t.version),
    jsonb_build_object('status', p_status, 'version', t.version + 1));
  return t.version + 1;
end;
$$;

create or replace function public.civicproof_officer_add_repair(
  p_actor uuid, p_ticket uuid, p_media uuid, p_note text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare t public.civicproof_tickets%rowtype; p public.civicproof_profiles%rowtype; repair_id uuid;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'service role required' using errcode = '42501'; end if;
  select * into t from public.civicproof_tickets where id = p_ticket for update;
  if not found then raise exception 'ticket not found' using errcode = 'P0002'; end if;
  select * into p from public.civicproof_profiles where user_id = p_actor;
  if not found or p.role not in ('officer', 'admin') or (p.role <> 'admin' and p.ward_id is distinct from t.ward_id) then
    raise exception 'officer scope required' using errcode = '42501';
  end if;
  if t.status <> 'in_progress' or t.redirect_ticket_id is not null then raise exception 'ticket is not in progress' using errcode = '40001'; end if;
  if char_length(coalesce(p_note, '')) > 500 or not exists (select 1 from public.civicproof_media where id = p_media and report_id is null) then
    raise exception 'invalid repair evidence' using errcode = '22023';
  end if;
  insert into public.civicproof_repairs (ticket_id, media_id, officer_id, note)
    values (p_ticket, p_media, p_actor, coalesce(p_note, '')) returning id into repair_id;
  update public.civicproof_tickets set version = version + 1, updated_at = now() where id = p_ticket;
  insert into public.civicproof_ticket_events (ticket_id, actor_id, event_type, reason, new_state)
    values (p_ticket, p_actor, 'repair_uploaded', 'After photo attached', jsonb_build_object('repair_id', repair_id, 'media_id', p_media));
  return repair_id;
end;
$$;

create or replace function public.civicproof_officer_approve_media(
  p_actor uuid, p_ticket uuid, p_media uuid, p_public_key text, p_reason text
) returns void language plpgsql security definer set search_path = '' as $$
declare t public.civicproof_tickets%rowtype; p public.civicproof_profiles%rowtype;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'service role required' using errcode = '42501'; end if;
  select * into t from public.civicproof_tickets where id = p_ticket for update;
  if not found then raise exception 'ticket not found' using errcode = 'P0002'; end if;
  select * into p from public.civicproof_profiles where user_id = p_actor;
  if not found or p.role not in ('officer', 'admin') or (p.role <> 'admin' and p.ward_id is distinct from t.ward_id) then
    raise exception 'officer scope required' using errcode = '42501';
  end if;
  if p_public_key not like 'approved/%' or p_reason is null or char_length(trim(p_reason)) not between 3 and 500 then
    raise exception 'approval reason and key required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.civicproof_media m join public.civicproof_reports r on r.id = m.report_id
      where m.id = p_media and r.ticket_id = p_ticket)
    and not exists (select 1 from public.civicproof_repairs f where f.media_id = p_media and f.ticket_id = p_ticket) then
    raise exception 'media is outside ticket' using errcode = '42501';
  end if;
  update public.civicproof_media set public_approved = true, public_storage_key = p_public_key where id = p_media;
  update public.civicproof_tickets set version = version + 1, updated_at = now() where id = p_ticket;
  insert into public.civicproof_ticket_events (ticket_id, actor_id, event_type, reason, new_state)
    values (p_ticket, p_actor, 'media_approved', trim(p_reason), jsonb_build_object('media_id', p_media));
end;
$$;

create or replace function public.civicproof_officer_reassign(
  p_actor uuid, p_report uuid, p_target uuid, p_version integer, p_reason text
) returns void language plpgsql security definer set search_path = '' as $$
declare r public.civicproof_reports%rowtype; s public.civicproof_tickets%rowtype;
  t public.civicproof_tickets%rowtype; p public.civicproof_profiles%rowtype;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'service role required' using errcode = '42501'; end if;
  select * into r from public.civicproof_reports where id = p_report for update;
  if not found then raise exception 'report not found' using errcode = 'P0002'; end if;
  select * into s from public.civicproof_tickets where id = r.ticket_id for update;
  select * into t from public.civicproof_tickets where id = p_target for update;
  if not found or s.id = t.id or s.ward_id <> t.ward_id or s.version <> p_version then raise exception 'stale or invalid target' using errcode = '40001'; end if;
  select * into p from public.civicproof_profiles where user_id = p_actor;
  if not found or p.role not in ('officer', 'admin') or (p.role <> 'admin' and p.ward_id is distinct from s.ward_id) then
    raise exception 'officer scope required' using errcode = '42501';
  end if;
  if p_reason is null or char_length(trim(p_reason)) not between 3 and 500
    or (t.status in ('resolved', 'closed') and t.redirect_ticket_id is distinct from s.id) then
    raise exception 'invalid reassignment' using errcode = '40001';
  end if;
  update public.civicproof_reports set ticket_id = t.id,
    reason_codes = array_append(reason_codes, 'OFFICER_REASSIGNED') where id = r.id;
  update public.civicproof_tickets set possible_critical = possible_critical or s.possible_critical,
    severity = case when s.possible_critical or possible_critical then 'critical'
      when (case s.severity when 'high' then 4 when 'medium' then 3 when 'low' then 2 else 1 end) >
           (case severity when 'high' then 4 when 'medium' then 3 when 'low' then 2 else 1 end)
      then s.severity else severity end,
    sla_due_at = least(sla_due_at, s.sla_due_at), status = case when redirect_ticket_id = s.id then 'open' else status end,
    redirect_ticket_id = null, resolved_at = case when redirect_ticket_id = s.id then null else resolved_at end,
    version = version + 1, updated_at = now() where id = t.id;
  if not exists (select 1 from public.civicproof_reports where ticket_id = s.id) then
    update public.civicproof_tickets set status = 'closed', redirect_ticket_id = t.id, version = version + 1, updated_at = now() where id = s.id;
  else
    update public.civicproof_tickets set version = version + 1, updated_at = now() where id = s.id;
  end if;
  insert into public.civicproof_ticket_events (ticket_id, actor_id, event_type, reason, new_state) values
    (s.id, p_actor, 'report_reassigned', trim(p_reason), jsonb_build_object('report_id', r.id, 'target_ticket_id', t.id)),
    (t.id, p_actor, 'report_linked', trim(p_reason), jsonb_build_object('report_id', r.id, 'source_ticket_id', s.id));
end;
$$;

create or replace function public.civicproof_officer_review_flag(
  p_actor uuid, p_report uuid, p_code text, p_decision text, p_reason text
) returns void language plpgsql security definer set search_path = '' as $$
declare r public.civicproof_reports%rowtype; t public.civicproof_tickets%rowtype; p public.civicproof_profiles%rowtype;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'service role required' using errcode = '42501'; end if;
  select * into r from public.civicproof_reports where id = p_report for update;
  if not found then raise exception 'report not found' using errcode = 'P0002'; end if;
  select * into t from public.civicproof_tickets where id = r.ticket_id for update;
  select * into p from public.civicproof_profiles where user_id = p_actor;
  if not found or p.role not in ('officer', 'admin') or (p.role <> 'admin' and p.ward_id is distinct from t.ward_id) then
    raise exception 'officer scope required' using errcode = '42501';
  end if;
  if p_code not in ('EXACT_REUSE', 'NEAR_REUSE', 'EXIF_GPS_MISMATCH', 'EXIF_TIME_ODD', 'INTEGRITY_LOOKUP_UNAVAILABLE')
    or not (p_code = any(r.reason_codes)) or p_decision not in ('dismissed', 'confirmed_abuse')
    or p_reason is null or char_length(trim(p_reason)) not between 3 and 500 then
    raise exception 'invalid review' using errcode = '22023';
  end if;
  update public.civicproof_reports set reason_codes = array_append(reason_codes, 'REVIEWED:' || p_code || ':' || p_decision) where id = r.id;
  insert into public.civicproof_ticket_events (ticket_id, actor_id, event_type, reason, new_state)
    values (t.id, p_actor, 'flag_reviewed', trim(p_reason), jsonb_build_object('report_id', r.id, 'code', p_code, 'decision', p_decision));
end;
$$;

create or replace function public.civicproof_officer_keep_report(
  p_actor uuid, p_report uuid, p_reason text
) returns void language plpgsql security definer set search_path = '' as $$
declare r public.civicproof_reports%rowtype; t public.civicproof_tickets%rowtype; p public.civicproof_profiles%rowtype;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'service role required' using errcode = '42501'; end if;
  select * into r from public.civicproof_reports where id = p_report for update;
  if not found then raise exception 'report not found' using errcode = 'P0002'; end if;
  select * into t from public.civicproof_tickets where id = r.ticket_id for update;
  select * into p from public.civicproof_profiles where user_id = p_actor;
  if not found or p.role not in ('officer', 'admin') or (p.role <> 'admin' and p.ward_id is distinct from t.ward_id) then
    raise exception 'officer scope required' using errcode = '42501';
  end if;
  if p_reason is null or char_length(trim(p_reason)) not between 3 and 500 then raise exception 'reason required' using errcode = '22023'; end if;
  update public.civicproof_reports set reason_codes = array_append(
    array(select code from unnest(reason_codes) code where code not like 'MATCH_REVIEW:%'), 'MATCH_REVIEW_DISMISSED')
    where id = r.id;
  insert into public.civicproof_ticket_events (ticket_id, actor_id, event_type, reason, new_state)
    values (t.id, p_actor, 'match_reviewed', trim(p_reason), jsonb_build_object('report_id', r.id, 'decision', 'keep_separate'));
end;
$$;

revoke all on function public.civicproof_officer_transition(uuid, uuid, integer, text, text) from public, anon, authenticated;
revoke all on function public.civicproof_officer_add_repair(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.civicproof_officer_approve_media(uuid, uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.civicproof_officer_reassign(uuid, uuid, uuid, integer, text) from public, anon, authenticated;
revoke all on function public.civicproof_officer_review_flag(uuid, uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.civicproof_officer_keep_report(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.civicproof_officer_transition(uuid, uuid, integer, text, text) to service_role;
grant execute on function public.civicproof_officer_add_repair(uuid, uuid, uuid, text) to service_role;
grant execute on function public.civicproof_officer_approve_media(uuid, uuid, uuid, text, text) to service_role;
grant execute on function public.civicproof_officer_reassign(uuid, uuid, uuid, integer, text) to service_role;
grant execute on function public.civicproof_officer_review_flag(uuid, uuid, text, text, text) to service_role;
grant execute on function public.civicproof_officer_keep_report(uuid, uuid, text) to service_role;


-- 0006_single_officer.sql

-- Resolve any existing multiple officer profiles before applying this migration.
create unique index civicproof_one_officer on public.civicproof_profiles ((true))
  where role = 'officer';

create or replace function public.civicproof_claim_officer(p_user uuid, p_ward uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  insert into public.civicproof_profiles(user_id, role, ward_id)
  values (p_user, 'officer', p_ward)
  on conflict (user_id) do update set role = 'officer', ward_id = excluded.ward_id
    where civicproof_profiles.role = 'citizen';
  if not found then raise exception 'profile already privileged' using errcode = '23505'; end if;
end;
$$;
revoke all on function public.civicproof_claim_officer(uuid, uuid) from public, anon, authenticated;
grant execute on function public.civicproof_claim_officer(uuid, uuid) to service_role;


-- 0007_authenticated_reports.sql

-- Apply after 0001–0006. The service-only wrapper binds the verified server user
-- to the report in the same transaction as ticket creation.
create or replace function public.civicproof_create_citizen_report(p_reporter uuid, p_payload jsonb)
returns table(report_id uuid, ticket_id uuid, already_reported boolean)
language plpgsql security definer set search_path = '' as $$
declare
  result record;
  owner_id uuid;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  if p_reporter is null or not exists (select 1 from auth.users where id = p_reporter) then
    raise exception 'valid reporter required' using errcode = '42501';
  end if;
  select r.reporter_id into owner_id from public.civicproof_reports r
    where r.request_id = (p_payload->>'request_id')::uuid;
  if found and owner_id is distinct from p_reporter then
    raise exception 'request belongs to another reporter' using errcode = '42501';
  end if;
  select * into result from public.civicproof_create_report(
    (p_payload->>'request_id')::uuid, (p_payload->>'ward_id')::uuid,
    p_payload->>'category', p_payload->>'severity', (p_payload->>'possible_critical')::boolean,
    (p_payload->>'latitude')::double precision, (p_payload->>'longitude')::double precision,
    p_payload->>'location_source', (p_payload->>'accuracy_m')::double precision,
    p_payload->>'original_note', p_payload->>'locale', p_payload->>'selected_category',
    p_payload->>'classifier_status', p_payload->>'confidence_band',
    p_payload->>'normalized_summary', p_payload->>'classification_reason',
    array(select jsonb_array_elements_text(p_payload->'reason_codes')),
    array(select jsonb_array_elements_text(p_payload->'visual_tags')),
    p_payload->>'storage_key', p_payload->>'mime_type',
    (p_payload->>'byte_size')::integer, p_payload->>'sha256'
  );
  if result.already_reported then
    select r.reporter_id into owner_id from public.civicproof_reports r where r.id = result.report_id;
    if owner_id is distinct from p_reporter then
      raise exception 'request belongs to another reporter' using errcode = '42501';
    end if;
  else
    update public.civicproof_reports set reporter_id = p_reporter where id = result.report_id;
  end if;
  return query select result.report_id::uuid, result.ticket_id::uuid, result.already_reported::boolean;
end;
$$;
revoke all on function public.civicproof_create_citizen_report(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.civicproof_create_citizen_report(uuid,jsonb) to service_role;


commit;
