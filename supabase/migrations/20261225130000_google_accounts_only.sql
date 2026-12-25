-- On top of "only your own": only accounts made with Google. app_metadata is set by the sign-in service, not by the user.
create policy "google accounts only" on public.libraries as restrictive for all to authenticated
  using (coalesce((select auth.jwt()) -> 'app_metadata' -> 'providers' ? 'google', false))
  with check (coalesce((select auth.jwt()) -> 'app_metadata' -> 'providers' ? 'google', false));
