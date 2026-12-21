-- Every player for the owner's dashboard. Server only.
create or replace function public.admin_players() returns jsonb language sql security definer set search_path = public, auth as $$
  select coalesce(jsonb_agg(x order by x.joined desc), '[]') from (
    select u.id, p.username, u.created_at joined, u.last_sign_in_at seen,
      case when u.email like '%@users.kittydecks.vercel.app' then 'username' else coalesce(u.raw_app_meta_data->>'provider', 'email') end method,
      (select coalesce(sum(copies), 0) from collections c where c.user_id = u.id) cards,
      (select count(*) from decks d where d.user_id = u.id) decks,
      (select rating from ratings r where r.user_id = u.id) rating
    from auth.users u left join profiles p on p.id = u.id
  ) x;
$$;
revoke execute on function public.admin_players() from public, anon, authenticated;
grant execute on function public.admin_players() to service_role;
