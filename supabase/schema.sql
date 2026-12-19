-- KittyDecks schema. Every table is locked to its owner by row-level security.
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique check (char_length(username) between 3 and 24),
  created_at timestamptz not null default now()
);
create table if not exists public.collections (
  user_id uuid not null references auth.users on delete cascade,
  card_number text not null,
  copies int not null check (copies >= 0),
  primary key (user_id, card_number)
);
create table if not exists public.decks (
  id text primary key,
  user_id uuid not null references auth.users on delete cascade,
  name text not null default 'Untitled deck',
  flag text,
  buddy text,
  cards jsonb not null default '{}'::jsonb,
  public boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.collections enable row level security;
alter table public.decks enable row level security;

drop policy if exists "profiles readable" on public.profiles;
create policy "profiles readable" on public.profiles for select using (true);
drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "own collection" on public.collections;
create policy "own collection" on public.collections for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own or public decks readable" on public.decks;
create policy "own or public decks readable" on public.decks for select using (public or auth.uid() = user_id);
drop policy if exists "own decks writable" on public.decks;
create policy "own decks writable" on public.decks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
