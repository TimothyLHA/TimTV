-- TimTV Stremio Add-on + Magnet Vault schema
create extension if not exists pgcrypto;

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  media_type text not null check (media_type in ('movie', 'series')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.saved_magnets (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  title text not null,
  imdb_id text,
  poster_url text,
  magnet_uri text not null,
  info_hash text not null,
  file_idx integer,
  quality_tag text,
  notes text,
  logo_url text,
  background_url text,
  release_year text,
  runtime text,
  imdb_rating text,
  description text,
  genres text[],
  cast_members text[],
  directors text[],
  trailer_yt_id text,
  created_at timestamptz not null default now(),
  constraint saved_magnets_info_hash_format check (info_hash ~ '^[a-f0-9]{40}$')
);

create index if not exists idx_saved_magnets_category_id on public.saved_magnets(category_id);
create index if not exists idx_saved_magnets_imdb_id on public.saved_magnets(imdb_id);
create index if not exists idx_saved_magnets_info_hash on public.saved_magnets(info_hash);

-- Public read access for Stremio endpoints/dashboard reads.
-- Writes are performed only by server routes using SUPABASE_SERVICE_ROLE_KEY + ADMIN_SECRET.
grant usage on schema public to anon, authenticated;
grant select on table public.categories, public.saved_magnets to anon, authenticated;

alter table public.categories enable row level security;
alter table public.saved_magnets enable row level security;

drop policy if exists "public_read_categories" on public.categories;
create policy "public_read_categories" on public.categories
  for select to anon, authenticated using (true);

drop policy if exists "public_read_saved_magnets" on public.saved_magnets;
create policy "public_read_saved_magnets" on public.saved_magnets
  for select to anon, authenticated using (true);

insert into public.categories (slug, name, media_type, sort_order)
values
  ('4k-dolby-vision', '4K Dolby Vision', 'movie', 10),
  ('imax-favorites', 'IMAX Favorites', 'movie', 20),
  ('watch-later', 'Watch Later', 'movie', 30),
  ('series-vault', 'Series Vault', 'series', 40)
on conflict (slug) do nothing;
