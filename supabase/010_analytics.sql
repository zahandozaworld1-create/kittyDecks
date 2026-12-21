-- Anonymous page views for the owner's dashboard: no cookies, no addresses. "visitor" is a hash that changes every
-- day, so a visitor can be counted once per day but never followed from one day to the next.
create table if not exists public.page_views (
  day date not null,
  path text not null check (char_length(path) <= 120),
  visitor text not null,
  country text,
  mobile boolean not null default false,
  n int not null default 1,
  primary key (day, path, visitor)
);
alter table public.page_views enable row level security;
revoke all on public.page_views from anon, authenticated;

create or replace function public.record_view(p_day date, p_path text, p_visitor text, p_country text, p_mobile boolean)
returns void language sql security definer set search_path = public as $$
  insert into page_views (day, path, visitor, country, mobile) values (p_day, p_path, p_visitor, p_country, p_mobile)
  on conflict (day, path, visitor) do update set n = page_views.n + 1;
$$;

create or replace function public.admin_stats() returns jsonb language sql security definer set search_path = public, auth as $$
  with days as (select generate_series(current_date - 29, current_date, '1 day')::date as day),
  v as (select * from page_views where day > current_date - 30)
  select jsonb_build_object(
    'accounts', (select count(*) from auth.users),
    'new7', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'active7', (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'providers', (select coalesce(jsonb_object_agg(p, n), '{}') from (
      select case when email like '%@users.kittydecks.vercel.app' then 'username' else coalesce(raw_app_meta_data->>'provider', 'email') end p, count(*) n
      from auth.users group by 1) x),
    'daily', (select jsonb_agg(jsonb_build_object(
        'day', d.day,
        'views', coalesce((select sum(n) from v where v.day = d.day), 0),
        'visitors', (select count(distinct visitor) from v where v.day = d.day),
        'signups', (select count(*) from auth.users u where u.created_at::date = d.day)) order by d.day) from days d),
    'pages', (select coalesce(jsonb_agg(x order by x.views desc), '[]') from (
      select path, sum(n) views, count(distinct (day, visitor)) visitors from v group by path order by 2 desc limit 10) x),
    'countries', (select coalesce(jsonb_agg(x order by x.visitors desc), '[]') from (
      select coalesce(country, '??') country, count(distinct (day, visitor)) visitors from v group by 1 order by 2 desc limit 8) x),
    'mobile', (select round(100.0 * coalesce(sum(n) filter (where mobile), 0) / nullif(sum(n), 0)) from v),
    'game', jsonb_build_object(
      'collectors', (select count(distinct user_id) from collections),
      'cards', (select coalesce(sum(copies), 0) from collections),
      'starters', (select count(*) from claims where starter is not null),
      'decks', (select count(*) from decks),
      'publicDecks', (select count(*) from decks where public),
      'matches', (select count(*) from matches),
      'ranked', (select count(*) from matches where ranked),
      'matches30', (select count(*) from matches where created_at > now() - interval '30 days'),
      'rated', (select count(*) from ratings),
      'friendships', (select count(*) from friends where accepted),
      'cpuPlays', (select coalesce(sum(n), 0) from habits where deck = '*'))
  );
$$;

revoke execute on function public.record_view(date, text, text, text, boolean), public.admin_stats() from public, anon, authenticated;
grant execute on function public.record_view(date, text, text, text, boolean), public.admin_stats() to service_role;
