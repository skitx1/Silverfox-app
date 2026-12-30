-- share_setup.sql   (destination path: repo root, skitx1/silverfox-app/share_setup.sql)
--
-- OBJECTIVE  Online storage for SilverFox family links. Paste into the Supabase
--            SQL Editor and press Run, once.
-- CREATED    2026-12-30 12:45 America/Chicago
-- CONTRACT   create_share(view_key, owner_key, data) / update_share(owner_key, data)
--            get_share(view_key) -> {data, updated_at} / delete_share(owner_key)
--            data = {"day":"YYYY-MM-DD","calories":n,"protein_g":n,"meals":n}

create table if not exists public.shares (
  view_key   text primary key,
  owner_hash text not null unique,
  data       jsonb not null check (length(data::text) < 500),
  updated_at timestamptz not null default now()
);
-- No direct access to the table; only the four functions below.
alter table public.shares enable row level security;
revoke all on public.shares from anon, authenticated;

create or replace function public.create_share(view_key text, owner_key text, data jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.shares (view_key, owner_hash, data)
  select $1, encode(sha256(convert_to($2,'UTF8')),'hex'), $3
  where length($1) between 32 and 64 and length($2) between 32 and 64;
$$;

create or replace function public.update_share(owner_key text, data jsonb)
returns void language sql security definer set search_path = '' as $$
  update public.shares s set data = $2, updated_at = now()
  where s.owner_hash = encode(sha256(convert_to($1,'UTF8')),'hex');
$$;

create or replace function public.get_share(view_key text)
returns jsonb language sql security definer set search_path = '' as $$
  select jsonb_build_object('data', s.data, 'updated_at', s.updated_at)
  from public.shares s where s.view_key = $1;
$$;

create or replace function public.delete_share(owner_key text)
returns void language sql security definer set search_path = '' as $$
  delete from public.shares s
  where s.owner_hash = encode(sha256(convert_to($1,'UTF8')),'hex');
$$;

grant execute on function public.create_share(text,text,jsonb), public.update_share(text,jsonb),
  public.get_share(text), public.delete_share(text) to anon;
