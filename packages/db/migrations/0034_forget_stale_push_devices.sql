-- 0034: forget push devices that have gone quiet (remaining-work T6; follows 0028).
-- A device that hasn't taken a notification for 90 days (or was added 90 days ago and never took one) is almost
-- certainly gone: a phone that was reset, a browser that was uninstalled. Forgetting it keeps the table small and
-- the sends fast. The person can turn notifications on again from Account at any time.

create function app.forget_stale_push_devices(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = ''
as $$
declare
  n int;
begin
  delete from public.push_subscriptions where coalesce(last_ok_at, created_at) < p_now - interval '90 days';
  get diagnostics n = row_count;
  return n;
end
$$;
revoke execute on function app.forget_stale_push_devices(timestamptz) from public, anon, authenticated;
grant execute on function app.forget_stale_push_devices(timestamptz) to service_role;

-- Daily at 03:15 India time where pg_cron exists; never fails the migration without it.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('aangan-forget-stale-push-devices', '45 21 * * *', 'select app.forget_stale_push_devices()');
  end if;
exception when others then
  raise notice 'pg_cron not scheduled: %', sqlerrm;
end
$$;
