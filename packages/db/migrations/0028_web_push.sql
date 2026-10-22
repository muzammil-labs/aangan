-- 0028: web push (milestone 3, slice 3; plan .claude/plans/reach-outside-the-app.plan.md).
-- A person can turn on notifications on a phone or computer; each device is a push subscription. Inbox items are
-- pushed once, like email (0021): quiet hours hold back all but urgent items, stale news is never pushed late, and
-- only items for people with a device are claimed. Important notices only, as with email. Delivery runs with the
-- service role; nothing is sent until the app has VAPID keys.

-- ---------------------------------------------------------------------------
-- Devices
-- ---------------------------------------------------------------------------
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  -- The server POSTs to this address, so only the browsers' own push services are accepted (no request forgery
  -- to arbitrary hosts): Google (Chrome, Android), Mozilla, Apple and Microsoft.
  endpoint text not null unique check (
    length(endpoint) <= 1000
    and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'
  ),
  p256dh text not null check (length(p256dh) between 40 and 200),
  auth text not null check (length(auth) between 10 and 100),
  created_at timestamptz not null default now(),
  last_ok_at timestamptz
);
create index push_subscriptions_profile_idx on public.push_subscriptions (profile_id);
alter table public.push_subscriptions enable row level security;
-- A person sees and removes only their own devices; adding goes through save_push_subscription.
create policy push_subscriptions_own_select on public.push_subscriptions for select to authenticated
  using (profile_id = (select auth.uid()));
create policy push_subscriptions_own_delete on public.push_subscriptions for delete to authenticated
  using (profile_id = (select auth.uid()));
grant select, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;

-- Saves this device for the signed-in person. A browser has one subscription; if someone else signed in on it
-- before, it moves to the new person. At most 10 devices a person: the oldest is dropped.
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint and profile_id <> v_uid;
  insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth) values (v_uid, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth;
  delete from public.push_subscriptions
   where profile_id = v_uid
     and id not in (select s.id from public.push_subscriptions s where s.profile_id = v_uid order by s.created_at desc limit 10);
end
$$;
revoke execute on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Delivery state on inbox items
-- ---------------------------------------------------------------------------
alter table public.inbox_items
  add column push_state text not null default 'pending' check (push_state in ('pending', 'sending', 'sent', 'skipped', 'failed')),
  add column push_claimed_at timestamptz;
-- History is never pushed.
update public.inbox_items set push_state = 'skipped';
create index inbox_items_push_queue_idx on public.inbox_items (created_at) where push_state in ('pending', 'sending');

-- Notices are pushed only when the committee marks them important, like email (0021).
create or replace function app.notice_after_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.inbox_items (society_id, profile_id, kind, title, body, link, urgent, email_state, push_state)
  select distinct new.society_id, m.profile_id, 'notice', new.title, left(new.body, 300), '/notices#' || new.id,
         new.pinned, case when new.important then 'pending' else 'skipped' end, case when new.important then 'pending' else 'skipped' end
  from public.memberships m
  where m.society_id = new.society_id and m.status = 'active' and m.profile_id <> new.created_by;
  return new;
end
$$;

-- Claims up to p_limit items to push now, marking them 'sending'. Items for people with no device, or older than
-- 12 hours (a push is about now), are skipped first. Quiet hours (10 pm–7 am India time) hold back all but urgent
-- items. An item stuck in 'sending' for 30 minutes is claimable again.
create function public.claim_push_batch(p_limit int default 200, p_society uuid default null, p_now timestamptz default now())
returns table (id uuid, profile_id uuid, preferred_lang text, kind text, title text, body text, link text,
               urgent boolean, created_at timestamptz, msg jsonb)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_hour int := extract(hour from (p_now at time zone 'Asia/Kolkata'))::int;
  v_quiet boolean := v_hour >= 22 or v_hour < 7;
begin
  update public.inbox_items i
     set push_state = 'skipped'
   where i.push_state = 'pending'
     and (p_society is null or i.society_id = p_society)
     and (i.created_at < p_now - interval '12 hours'
          or not exists (select 1 from public.push_subscriptions s where s.profile_id = i.profile_id));

  return query
  with c as (
    select q.id from public.inbox_items q
     where (q.push_state = 'pending' or (q.push_state = 'sending' and q.push_claimed_at < p_now - interval '30 minutes'))
       and (p_society is null or q.society_id = p_society)
       and (not v_quiet or q.urgent)
     order by q.created_at
     limit greatest(1, least(coalesce(p_limit, 200), 1000))
     for update skip locked
  )
  update public.inbox_items i
     set push_state = 'sending', push_claimed_at = p_now
    from c
   where i.id = c.id
  returning i.id, i.profile_id,
            (select p.preferred_lang from public.profiles p where p.id = i.profile_id),
            i.kind, i.title, i.body, i.link, i.urgent, i.created_at, i.msg;
end
$$;

-- Records the outcome of a claimed batch. Failures are final (never pushed twice).
create function public.finish_push_batch(p_sent uuid[], p_failed uuid[] default '{}') returns void
language sql security definer set search_path = ''
as $$
  update public.inbox_items set push_state = 'sent'
   where id = any(coalesce(p_sent, '{}')) and push_state = 'sending';
  update public.inbox_items set push_state = 'failed'
   where id = any(coalesce(p_failed, '{}')) and push_state = 'sending';
$$;

revoke execute on function public.claim_push_batch(int, uuid, timestamptz), public.finish_push_batch(uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.claim_push_batch(int, uuid, timestamptz), public.finish_push_batch(uuid[], uuid[]) to service_role;

-- Deleting an account (0013) removes its devices too, so nothing is pushed to a former resident.
create function app.profile_deleted_forget_devices() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.push_subscriptions where profile_id = new.id;
  return new;
end
$$;
create trigger profiles_deleted_forget_devices after update of deleted_at on public.profiles
  for each row when (new.deleted_at is not null and old.deleted_at is null)
  execute function app.profile_deleted_forget_devices();
