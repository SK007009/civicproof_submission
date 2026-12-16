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
