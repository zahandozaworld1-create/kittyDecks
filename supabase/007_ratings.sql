-- Ranked ratings (Elo). Anyone can read them; only the server writes, through record_result.
create table if not exists public.ratings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  rating int not null default 1000,
  wins int not null default 0,
  losses int not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.ratings enable row level security;
drop policy if exists "ratings are public" on public.ratings;
create policy "ratings are public" on public.ratings for select using (true);
revoke insert, update, delete on public.ratings from anon, authenticated;
create index if not exists ratings_rank on public.ratings (rating desc);

-- One finished ranked game: K = 32, both rows locked so two games ending at once can't lose an update.
create or replace function public.record_result(winner uuid, loser uuid) returns table (user_id uuid, rating int, change int)
language plpgsql security definer set search_path = public as $$
declare rw int; rl int; d int;
begin
  insert into ratings (user_id) values (winner), (loser) on conflict do nothing;
  select r.rating into rw from ratings r where r.user_id = winner for update;
  select r.rating into rl from ratings r where r.user_id = loser for update;
  d := greatest(1, round(32 * (1 - 1 / (1 + power(10, (rl - rw) / 400.0)))));
  update ratings r set rating = r.rating + d, wins = r.wins + 1, updated_at = now() where r.user_id = winner;
  update ratings r set rating = r.rating - d, losses = r.losses + 1, updated_at = now() where r.user_id = loser;
  return query select winner, rw + d, d union all select loser, rl - d, -d;
end $$;
revoke execute on function public.record_result(uuid, uuid) from public, anon, authenticated;
