alter table public.civicproof_reports
  drop constraint if exists civicproof_reports_reporter_id_request_id_key;
alter table public.civicproof_reports alter column reporter_id drop not null;
alter table public.civicproof_reports
  add constraint civicproof_reports_request_id_key unique (request_id);

alter table public.civicproof_reports
  add column selected_category text check (selected_category in ('pothole', 'garbage', 'waterlogging', 'streetlight', 'open_manhole', 'live_wire', 'other')),
  add column inferred_category text not null default 'uncertain' check (inferred_category in ('pothole', 'garbage', 'waterlogging', 'streetlight', 'open_manhole', 'live_wire', 'other', 'uncertain')),
  add column inferred_severity text not null default 'uncertain' check (inferred_severity in ('critical', 'high', 'medium', 'low', 'uncertain')),
  add column classifier_status text not null default 'failed' check (classifier_status in ('complete', 'uncertain', 'failed')),
  add column confidence_band text check (confidence_band in ('high', 'medium', 'low')),
  add column normalized_summary text check (normalized_summary is null or char_length(normalized_summary) <= 280),
  add column classification_reason text check (classification_reason is null or char_length(classification_reason) <= 400),
  add column reason_codes text[] not null default '{}',
  add column visual_tags text[] not null default '{}';

create or replace function public.civicproof_create_report(
  p_request_id uuid,
  p_ward_id uuid,
  p_category text,
  p_severity text,
  p_possible_critical boolean,
  p_latitude double precision,
  p_longitude double precision,
  p_location_source text,
  p_accuracy_m double precision,
  p_original_note text,
  p_locale text,
  p_selected_category text,
  p_classifier_status text,
  p_confidence_band text,
  p_normalized_summary text,
  p_classification_reason text,
  p_reason_codes text[],
  p_visual_tags text[],
  p_storage_key text,
  p_mime_type text,
  p_byte_size integer,
  p_sha256 text
)
returns table(report_id uuid, ticket_id uuid, already_reported boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report_id uuid;
  v_ticket_id uuid;
  v_sla_due_at timestamptz;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;

  select r.id, r.ticket_id into v_report_id, v_ticket_id
  from public.civicproof_reports r
  where r.request_id = p_request_id;
  if found then
    return query select v_report_id, v_ticket_id, true;
    return;
  end if;

  v_sla_due_at := pg_catalog.now() + case
    when p_possible_critical then interval '2 hours'
    when p_severity = 'high' then interval '12 hours'
    else interval '48 hours'
  end;

  insert into public.civicproof_tickets (
    ward_id, category, severity, possible_critical,
    latitude, longitude, sla_due_at
  ) values (
    p_ward_id, p_category, p_severity, p_possible_critical,
    p_latitude, p_longitude, v_sla_due_at
  ) returning id into v_ticket_id;

  insert into public.civicproof_reports (
    request_id, ticket_id, original_note, locale,
    submitted_latitude, submitted_longitude, accuracy_m, location_source,
    selected_category, inferred_category, inferred_severity, classifier_status,
    confidence_band, normalized_summary, classification_reason, reason_codes, visual_tags
  ) values (
    p_request_id, v_ticket_id, p_original_note, p_locale,
    p_latitude, p_longitude, p_accuracy_m, p_location_source,
    p_selected_category, p_category, p_severity, p_classifier_status,
    p_confidence_band, p_normalized_summary, p_classification_reason, p_reason_codes, p_visual_tags
  ) on conflict (request_id) do nothing
  returning id into v_report_id;

  if v_report_id is null then
    delete from public.civicproof_tickets t where t.id = v_ticket_id;
    select r.id, r.ticket_id into v_report_id, v_ticket_id
    from public.civicproof_reports r where r.request_id = p_request_id;
    return query select v_report_id, v_ticket_id, true;
    return;
  end if;

  insert into public.civicproof_media (
    report_id, storage_key, mime_type, byte_size, sha256
  ) values (
    v_report_id, p_storage_key, p_mime_type, p_byte_size, p_sha256
  );

  insert into public.civicproof_ticket_events (ticket_id, event_type, reason, new_state)
  values (v_ticket_id, 'created', 'Citizen report received', jsonb_build_object(
    'category', p_category,
    'severity', p_severity,
    'possible_critical', p_possible_critical
  ));

  return query select v_report_id, v_ticket_id, false;
end;
$$;

revoke all on function public.civicproof_create_report(uuid, uuid, text, text, boolean, double precision, double precision, text, double precision, text, text, text, text, text, text, text, text[], text[], text, text, integer, text) from public, anon, authenticated;
grant execute on function public.civicproof_create_report(uuid, uuid, text, text, boolean, double precision, double precision, text, double precision, text, text, text, text, text, text, text, text[], text[], text, text, integer, text) to service_role;
