-- CMS unit limits (MUE). Adds two new tables. Changes nothing that exists.
create table if not exists public.mue_releases (
  quarter text primary key,            -- 2027Q1
  release text not null,
  file text not null,
  code_count integer not null,
  loaded_at timestamptz not null default now()
);
create table if not exists public.mue_limits (
  release text not null,
  code text not null,
  units integer not null,
  mai smallint not null check (mai in (1,2,3)),
  why text,
  primary key (release, code)
);
-- Server only, same as the other CMS tables: no policies, so the public key reads nothing.
alter table public.mue_releases enable row level security;
alter table public.mue_limits enable row level security;
