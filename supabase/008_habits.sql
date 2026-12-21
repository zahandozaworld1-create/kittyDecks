-- How players play each deck (src/lib/habits.ts). Counted per exact deck ("d:..."), per flag ("f:...") and for every deck ("*").
-- Anyone can read it (the computer plays from it); writes go only through learn(), which checks and caps them.
create table if not exists public.habits (
  deck text not null,
  card text not null,
  act text not null,
  lane text not null default '',
  turn smallint not null,
  n int not null default 0,
  primary key (deck, card, act, lane, turn)
);
alter table public.habits enable row level security;
drop policy if exists "habits are public" on public.habits;
create policy "habits are public" on public.habits for select using (true);
revoke insert, update, delete on public.habits from anon, authenticated;

create or replace function public.learn(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 300 then raise exception 'bad batch'; end if;
  insert into habits as h (deck, card, act, lane, turn, n)
  select r->>'deck', r->>'card', r->>'act', coalesce(r->>'lane', ''), (r->>'turn')::smallint, least(greatest((r->>'n')::int, 1), 20)
  from jsonb_array_elements(p) r
  where r->>'deck' ~ '^(\*|d:[a-z0-9]{1,10}|f:[A-Za-z0-9_./-]{1,40})$'
    and length(r->>'card') between 1 and 80
    and r->>'act' in ('call', 'buddy', 'equip', 'cast', 'counter', 'charge', 'attack')
    and coalesce(r->>'lane', '') in ('', 'left', 'center', 'right', 'item', 'fighter')
    and (r->>'turn')::int between 1 and 6
  on conflict (deck, card, act, lane, turn) do update set n = h.n + excluded.n;
end $$;
revoke execute on function public.learn(jsonb) from public;
grant execute on function public.learn(jsonb) to anon, authenticated;
