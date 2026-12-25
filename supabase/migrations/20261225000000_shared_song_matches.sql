-- YouTube answers shared by everyone (kept 30 days at most) and how much each person used today.
-- Only the "youtube" edge function (service role) touches these: RLS is on and there are no policies.
create table public.yt_cache (
  key text primary key,
  results jsonb not null,
  at timestamptz not null default now()
);
create index yt_cache_at on public.yt_cache (at);
create table public.yt_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  kind text not null,
  n int not null default 1,
  primary key (user_id, day, kind)
);
alter table public.yt_cache enable row level security;
alter table public.yt_usage enable row level security;
revoke all on public.yt_cache, public.yt_usage from anon, authenticated;
grant all on public.yt_cache, public.yt_usage to service_role;

-- Count one use; false when today's limit is reached. One statement, so two requests at once can't both slip through.
-- The day is Google's (it resets at midnight Pacific).
create function public.yt_spend(uid uuid, what text, most int) returns boolean
language plpgsql set search_path = '' as $$
declare
  today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  delete from public.yt_usage where user_id = uid and day < today - 7;
  insert into public.yt_usage as u (user_id, day, kind) values (uid, today, what)
  on conflict (user_id, day, kind) do update set n = u.n + 1 where u.n < most;
  return found;
end $$;
revoke all on function public.yt_spend(uuid, text, int) from public, anon, authenticated;
grant execute on function public.yt_spend(uuid, text, int) to service_role;
