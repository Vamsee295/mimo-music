-- Each account's own Mimo: library, history, Replay, settings and queue as one document (lib/cloud.ts merges them on
-- the phone). rev goes up with every save, so two phones can't overwrite each other unnoticed.
create table public.libraries (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 4000000),
  rev bigint not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.libraries enable row level security;
revoke all on public.libraries from anon, authenticated;
grant select, insert, update, delete on public.libraries to authenticated;
create policy "own library: read" on public.libraries for select to authenticated using ((select auth.uid()) = user_id);
create policy "own library: create" on public.libraries for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own library: save" on public.libraries for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own library: delete" on public.libraries for delete to authenticated using ((select auth.uid()) = user_id);
