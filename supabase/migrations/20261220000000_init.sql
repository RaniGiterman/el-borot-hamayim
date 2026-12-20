-- אל בורות המים — initial schema
-- Catalog tables are public-read and written only by the service role (ingestion).
-- Personal tables are isolated per user with Row Level Security.

create extension if not exists postgis;

-- ---------- catalog ----------
create table if not exists public.trails (
  id            text primary key,
  name_he       text not null,
  name_en       text,
  kind          text not null check (kind in ('long-distance','regional')),
  curated       boolean not null default false,
  region        text,
  official      jsonb not null default '{}'::jsonb,
  sources       jsonb not null default '[]'::jsonb,
  safety        text,
  osm_relation  bigint,
  computed_km   numeric(8,2),
  geom          geography(MultiLineString, 4326),
  verified_at   date not null,
  updated_at    timestamptz not null default now()
);

create table if not exists public.trail_segments (
  id              text primary key,
  trail_id        text not null references public.trails(id) on delete cascade,
  n               int  not null,
  name_he         text not null,
  difficulty      text check (difficulty in ('easy','moderate','difficult','very-difficult')),
  official_km     numeric(8,2),
  computed_km     numeric(8,2),
  geometry_source text,
  geom            geography(MultiLineString, 4326),
  unique (trail_id, n)
);
create index if not exists trail_segments_geom_idx on public.trail_segments using gist (geom);

-- ---------- personal ----------
create table if not exists public.profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) <= 60),
  created_at   timestamptz not null default now()
);

create table if not exists public.activities (
  id           uuid primary key,
  user_id      uuid not null references auth.users(id) on delete cascade default auth.uid(),
  date         date not null,
  title        text check (char_length(title) <= 120),
  duration_min int  check (duration_min between 0 and 60*24*30),
  distance_km  numeric(8,2) check (distance_km >= 0 and distance_km < 5000),
  notes        text check (char_length(notes) <= 5000),
  rating       smallint check (rating between 1 and 5),
  companions   text check (char_length(companions) <= 300),
  source       text not null check (source in ('manual','quick','gps','gpx')),
  is_public    boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists activities_user_idx on public.activities (user_id, date);

create table if not exists public.activity_segments (
  activity_id uuid not null references public.activities(id) on delete cascade,
  segment_id  text not null references public.trail_segments(id) on delete restrict,
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  primary key (activity_id, segment_id)
);

create table if not exists public.gps_tracks (
  activity_id uuid primary key references public.activities(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  geom        geography(LineString, 4326),
  points      jsonb not null default '[]'::jsonb  -- [lon,lat,ms,accuracy]
);

create table if not exists public.achievements (
  user_id        uuid not null references auth.users(id) on delete cascade default auth.uid(),
  achievement_id text not null,
  earned_on      date,
  primary key (user_id, achievement_id)
);

-- One reward per user per segment, ever: duplicate first-completions are impossible by constraint.
create table if not exists public.reward_transactions (
  id             bigint generated always as identity primary key,
  user_id        uuid not null references auth.users(id) on delete cascade default auth.uid(),
  segment_id     text not null references public.trail_segments(id) on delete restrict,
  activity_id    uuid not null references public.activities(id) on delete cascade,
  points         int  not null check (points >= 0),
  breakdown      jsonb not null,
  scoring_version int not null,
  created_at     timestamptz not null default now(),
  unique (user_id, segment_id)
);

-- ---------- RLS ----------
alter table public.trails               enable row level security;
alter table public.trail_segments       enable row level security;
alter table public.profiles             enable row level security;
alter table public.activities           enable row level security;
alter table public.activity_segments    enable row level security;
alter table public.gps_tracks           enable row level security;
alter table public.achievements         enable row level security;
alter table public.reward_transactions  enable row level security;

create policy "catalog readable" on public.trails         for select using (true);
create policy "catalog readable" on public.trail_segments for select using (true);

create policy "own profile"  on public.profiles            for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows"     on public.activities          for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows"     on public.activity_segments   for all using (user_id = auth.uid()) with check (user_id = auth.uid()
  and exists (select 1 from public.activities a where a.id = activity_id and a.user_id = auth.uid()));
create policy "own rows"     on public.gps_tracks          for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows"     on public.achievements        for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows"     on public.reward_transactions for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Public summaries expose only what the owner opted into; never start/end points.
create or replace view public.public_activity_summaries with (security_invoker = false) as
  select a.id, a.date, a.title, a.duration_min, a.distance_km
  from public.activities a where a.is_public;
grant select on public.public_activity_summaries to anon, authenticated;
