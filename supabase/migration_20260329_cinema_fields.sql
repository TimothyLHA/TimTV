-- Migration: add cinematic metadata fields to saved_magnets
alter table if exists public.saved_magnets add column if not exists logo_url text;
alter table if exists public.saved_magnets add column if not exists background_url text;
alter table if exists public.saved_magnets add column if not exists release_year text;
alter table if exists public.saved_magnets add column if not exists runtime text;
alter table if exists public.saved_magnets add column if not exists imdb_rating text;
alter table if exists public.saved_magnets add column if not exists description text;
alter table if exists public.saved_magnets add column if not exists genres text[];
alter table if exists public.saved_magnets add column if not exists cast_members text[];
alter table if exists public.saved_magnets add column if not exists directors text[];
alter table if exists public.saved_magnets add column if not exists trailer_yt_id text;
