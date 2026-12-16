create extension if not exists pgcrypto;

create table public.civicproof_wards (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table public.civicproof_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('citizen', 'officer', 'admin')),
  ward_id uuid references public.civicproof_wards(id),
  created_at timestamptz not null default now(),
  check ((role = 'citizen' and ward_id is null) or role in ('officer', 'admin'))
);

create table public.civicproof_tickets (
  id uuid primary key default gen_random_uuid(),
  ward_id uuid not null references public.civicproof_wards(id),
  category text not null check (category in ('pothole', 'garbage', 'waterlogging', 'streetlight', 'open_manhole', 'live_wire', 'other', 'uncertain')),
  severity text not null check (severity in ('critical', 'high', 'medium', 'low', 'uncertain')),
  possible_critical boolean not null default false,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  status text not null default 'open' check (status in ('open', 'acknowledged', 'in_progress', 'resolved', 'closed')),
  sla_due_at timestamptz not null,
  resolved_at timestamptz,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.civicproof_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id),
  request_id uuid not null,
  ticket_id uuid not null references public.civicproof_tickets(id),
  original_note text not null default '' check (char_length(original_note) <= 500),
  locale text,
  submitted_latitude double precision not null check (submitted_latitude between -90 and 90),
  submitted_longitude double precision not null check (submitted_longitude between -180 and 180),
  accuracy_m double precision check (accuracy_m is null or accuracy_m >= 0),
  location_source text not null check (location_source in ('device', 'manual')),
  created_at timestamptz not null default now(),
  unique (reporter_id, request_id)
);

create table public.civicproof_media (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references public.civicproof_reports(id) on delete cascade,
  storage_key text not null unique,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  byte_size integer not null check (byte_size between 1 and 5242880),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  perceptual_hash text check (perceptual_hash is null or perceptual_hash ~ '^[a-f0-9]{16}$'),
  exif_gps_latitude double precision,
  exif_gps_longitude double precision,
  exif_captured_at timestamptz,
  public_storage_key text unique,
  public_approved boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.civicproof_ticket_events (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.civicproof_tickets(id) on delete cascade,
  actor_id uuid references auth.users(id),
  event_type text not null,
  reason text,
  previous_state jsonb,
  new_state jsonb,
  created_at timestamptz not null default now()
);

create index civicproof_reports_ticket_id_idx on public.civicproof_reports(ticket_id);
create index civicproof_reports_request_id_idx on public.civicproof_reports(reporter_id, request_id);
create index civicproof_media_sha256_idx on public.civicproof_media(sha256);
create index civicproof_tickets_ward_status_idx on public.civicproof_tickets(ward_id, status);
create index civicproof_tickets_priority_idx on public.civicproof_tickets(possible_critical desc, severity, sla_due_at);
create index civicproof_ticket_events_created_idx on public.civicproof_ticket_events(ticket_id, created_at desc);

alter table public.civicproof_wards enable row level security;
alter table public.civicproof_profiles enable row level security;
alter table public.civicproof_tickets enable row level security;
alter table public.civicproof_reports enable row level security;
alter table public.civicproof_media enable row level security;
alter table public.civicproof_ticket_events enable row level security;

-- Application writes go through server routes that validate the Supabase user and ward.
-- No client write policies are granted here. Public APIs must select safe fields explicitly.
create policy "users read own profile" on public.civicproof_profiles
  for select to authenticated using (user_id = (select auth.uid()));

create policy "officers read own ward tickets" on public.civicproof_tickets
  for select to authenticated using (
    exists (
      select 1 from public.civicproof_profiles p
      where p.user_id = (select auth.uid())
        and p.role in ('officer', 'admin')
        and (p.role = 'admin' or p.ward_id = civicproof_tickets.ward_id)
    )
  );

create policy "officers read own ward reports" on public.civicproof_reports
  for select to authenticated using (
    exists (
      select 1 from public.civicproof_tickets t
      join public.civicproof_profiles p on p.user_id = (select auth.uid())
      where t.id = civicproof_reports.ticket_id
        and p.role in ('officer', 'admin')
        and (p.role = 'admin' or p.ward_id = t.ward_id)
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('civicproof-evidence-private', 'civicproof-evidence-private', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
