-- Server-run games. Only the server (secret key) reads or writes them: the state holds both players' hidden cards.
create table if not exists public.matches (
  id text primary key,
  state jsonb not null,
  seq int not null default 0,          -- bumped on every move; a write only lands on the version it read
  players uuid[] not null default '{}',
  winner uuid,
  ranked boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.matches enable row level security; -- no policies: players reach it only through /api/match
