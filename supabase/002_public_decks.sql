-- Public deck sharing: every account gets a profile row; decks link to it so lists can show the author's username.
alter table public.profiles drop constraint if exists profiles_username_check;
alter table public.profiles add constraint profiles_username_check check (username ~ '^[A-Za-z0-9_]{3,24}$');

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
insert into public.profiles (id) select id from auth.users on conflict do nothing;

alter table public.decks drop constraint if exists decks_profile_fk;
alter table public.decks add constraint decks_profile_fk foreign key (user_id) references public.profiles (id) on delete cascade;

-- Limits at the trust boundary: anything public is written by players.
alter table public.decks drop constraint if exists decks_limits;
alter table public.decks add constraint decks_limits check (char_length(name) between 1 and 60 and jsonb_typeof(cards) = 'object' and pg_column_size(cards) < 16000);
create index if not exists decks_public_updated on public.decks (updated_at desc) where public;
-- Usernames are unique regardless of case, so "Kitty" and "kitty" can't both exist.
create unique index if not exists profiles_username_ci on public.profiles (lower(username));
