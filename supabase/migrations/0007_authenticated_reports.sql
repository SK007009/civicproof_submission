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
