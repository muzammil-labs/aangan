-- Test-only stand-in for what a real Supabase project already provides:
-- the auth schema, auth.uid(), and the anon / authenticated / service_role roles.
-- Real Supabase reads the user id from the request JWT; here tests set request.jwt.claim.sub.

create schema if not exists auth;

create table if not exists auth.users (
  id uuid primary key,
  email text
);

create or replace function auth.uid() returns uuid
language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end
$$;

grant usage on schema auth to anon, authenticated, service_role;
