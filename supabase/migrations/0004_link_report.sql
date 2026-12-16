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
