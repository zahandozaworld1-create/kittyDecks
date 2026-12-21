-- Friends: a row is a request from user_id to friend_id until friend_id accepts it.
create table if not exists public.friends (
  user_id uuid not null references auth.users on delete cascade,
  friend_id uuid not null references auth.users on delete cascade,
  accepted boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);
-- One row per pair, whoever asked first.
create unique index if not exists friends_pair on public.friends (least(user_id, friend_id), greatest(user_id, friend_id));
alter table public.friends enable row level security;

drop policy if exists "see own friends" on public.friends;
create policy "see own friends" on public.friends for select using (auth.uid() in (user_id, friend_id));
drop policy if exists "ask a friend" on public.friends;
create policy "ask a friend" on public.friends for insert with check (auth.uid() = user_id and not accepted);
drop policy if exists "accept a request" on public.friends;
create policy "accept a request" on public.friends for update using (auth.uid() = friend_id) with check (auth.uid() = friend_id and accepted);
drop policy if exists "remove a friend" on public.friends;
create policy "remove a friend" on public.friends for delete using (auth.uid() in (user_id, friend_id));
-- Accepting may change only "accepted", never who the row is between.
revoke update on public.friends from anon, authenticated;
grant update (accepted) on public.friends to authenticated;
