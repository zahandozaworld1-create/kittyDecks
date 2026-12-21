-- Sign-up attempts by hashed network address, so one address can't make accounts in bulk. Server only.
create table if not exists public.signup_attempts (
  ip_hash text not null,
  at timestamptz not null default now()
);
create index if not exists signup_attempts_ip_at on public.signup_attempts (ip_hash, at);
alter table public.signup_attempts enable row level security;
revoke all on public.signup_attempts from anon, authenticated;

-- The sign-up trigger's function is never meant to be called directly.
revoke execute on function public.handle_new_user() from anon, authenticated, public;
