-- Server pack opening: players can read their collection but only the server (service role) can add to it.
drop policy if exists "own collection" on public.collections;
drop policy if exists "own collection readable" on public.collections;
create policy "own collection readable" on public.collections for select using (auth.uid() = user_id);

-- Server-only bookkeeping per account: the free starter taken and the last box opened (rate limit). RLS on, no policies.
create table if not exists public.claims (
  user_id uuid primary key references auth.users on delete cascade,
  starter text,
  last_open timestamptz
);
alter table public.claims enable row level security;

create or replace function public.add_cards(p_user uuid, p_numbers text[]) returns void
language sql security definer set search_path = '' as $$
  insert into public.collections (user_id, card_number, copies)
  select p_user, n, count(*) from unnest(p_numbers) as n group by n
  on conflict (user_id, card_number) do update set copies = public.collections.copies + excluded.copies;
$$;

-- True if this account may open a box now (at most one every 2 seconds), recording the time atomically.
create or replace function public.try_open(p_user uuid) returns boolean
language sql security definer set search_path = '' as $$
  with up as (
    insert into public.claims (user_id, last_open) values (p_user, now())
    on conflict (user_id) do update set last_open = now()
      where public.claims.last_open is null or public.claims.last_open < now() - interval '2 seconds'
    returning 1)
  select exists (select 1 from up);
$$;

-- True if the starter was recorded now; false if this account already took one.
create or replace function public.claim_starter(p_user uuid, p_starter text) returns boolean
language sql security definer set search_path = '' as $$
  with up as (
    insert into public.claims (user_id, starter) values (p_user, p_starter)
    on conflict (user_id) do update set starter = excluded.starter where public.claims.starter is null
    returning 1)
  select exists (select 1 from up);
$$;

revoke all on function public.add_cards(uuid, text[]), public.try_open(uuid), public.claim_starter(uuid, text) from public, anon, authenticated;
grant execute on function public.add_cards(uuid, text[]), public.try_open(uuid), public.claim_starter(uuid, text) to service_role;

-- Profiles: players may only change their username (the row itself is made by the sign-up trigger).
revoke insert, update on public.profiles from anon, authenticated;
grant update (username) on public.profiles to authenticated;
