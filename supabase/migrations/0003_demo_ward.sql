insert into public.civicproof_wards (name)
values ('Buildathon Demo Ward')
on conflict (name) do nothing;
