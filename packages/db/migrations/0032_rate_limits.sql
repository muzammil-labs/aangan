-- 0032: a small burst limiter (remaining-work T3).
-- Daily AI allowances already exist (0016). This is for bursts: someone hammering the email-code login, guessing
-- codes, retrying a staff job link, or posting complaints in a loop. A counter per (bucket, key, time window); the app
-- asks take_rate_limit() and refuses when it says no. Keys are hashed in the app (an IP address or token is never
-- stored in clear). The table is service-role only; there is no policy and no grant for anyone else.

create table public.rate_limits (
  bucket text not null check (char_length(bucket) between 1 and 60),
  key text not null check (char_length(key) between 1 and 200),
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (bucket, key, window_start)
);
create index rate_limits_window_idx on public.rate_limits (window_start);
alter table public.rate_limits enable row level security;
grant all on public.rate_limits to service_role;

-- Counts one hit and says whether it is within the limit for the current window. Windows are fixed slots of
-- p_window_seconds, so a burst can be up to twice the limit across a boundary: fine for abuse control.
create function public.take_rate_limit(p_bucket text, p_key text, p_limit int, p_window_seconds int) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_start timestamptz;
  v_hits int;
begin
  if p_limit < 1 or p_window_seconds < 1 or p_window_seconds > 86400 then raise exception 'bad_limit' using errcode = 'P0001'; end if;
  v_start := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.rate_limits as r (bucket, key, window_start, hits) values (p_bucket, p_key, v_start, 1)
  on conflict (bucket, key, window_start) do update set hits = r.hits + 1
  returning r.hits into v_hits;
  -- Tidy old slots now and then (about one call in fifty), so the table stays small without a scheduled job.
  if random() < 0.02 then
    delete from public.rate_limits where window_start < now() - interval '2 days';
  end if;
  return v_hits <= p_limit;
end
$$;
revoke execute on function public.take_rate_limit(text, text, int, int) from public, anon, authenticated;
grant execute on function public.take_rate_limit(text, text, int, int) to service_role;
