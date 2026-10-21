-- 0021: the inbox becomes the outbox. Every inbox item can be emailed once, grouped per person by the app, held back
-- during quiet hours (10 pm–7 am India time) unless urgent, and skipped when the person has no email or has switched
-- that kind of email off. Dues reminders are queued here too: 3 days before the due date, and 1 and 7 days after.
-- claim_email_batch()/finish_email_batch() and the reminder job run with the service role only.

-- ---------------------------------------------------------------------------
-- Delivery state on inbox items
-- ---------------------------------------------------------------------------
alter table public.inbox_items
  add column email_state text not null default 'pending' check (email_state in ('pending', 'sending', 'sent', 'skipped', 'failed')),
  add column email_claimed_at timestamptz,
  add column emailed_at timestamptz,
  add column urgent boolean not null default false;
-- History stays in the inbox; it is never emailed.
update public.inbox_items set email_state = 'skipped';
create index inbox_items_email_queue_idx on public.inbox_items (created_at) where email_state in ('pending', 'sending');

-- Notices are emailed only when the committee marks them important (as before); a pinned one is also urgent, so it
-- may go out during quiet hours.
create or replace function app.notice_after_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.inbox_items (society_id, profile_id, kind, title, body, link, urgent, email_state)
  select distinct new.society_id, m.profile_id, 'notice', new.title, left(new.body, 300), '/notices#' || new.id,
         new.pinned, case when new.important then 'pending' else 'skipped' end
  from public.memberships m
  where m.society_id = new.society_id and m.status = 'active' and m.profile_id <> new.created_by;
  return new;
end
$$;

-- ---------------------------------------------------------------------------
-- Email choices, per person
-- ---------------------------------------------------------------------------
create table public.notification_prefs (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  email_money boolean not null default true,
  email_complaints boolean not null default true,
  email_notices boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger notification_prefs_updated_at before update on public.notification_prefs for each row execute function app.set_updated_at();
alter table public.notification_prefs enable row level security;
create policy notification_prefs_own on public.notification_prefs for all to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));
grant select, insert, update on public.notification_prefs to authenticated;
grant all on public.notification_prefs to service_role;

-- Which email choice an inbox kind falls under.
create function app.notification_group(p_kind text) returns text
language sql immutable set search_path = ''
as $$
  select case
    when p_kind like 'ticket\_%' then 'complaints'
    when p_kind like 'payment\_%' or p_kind like 'dues\_%' or p_kind = 'expense_decided' then 'money'
    else 'notices'
  end
$$;

-- ---------------------------------------------------------------------------
-- Delivery (service role only)
-- ---------------------------------------------------------------------------
-- Claims up to p_limit items to email now (optionally for one society), marking them 'sending'. Items that can't be
-- delivered (no email, that kind switched off, or older than 48 hours) are marked 'skipped' first. During quiet hours only urgent items are
-- claimed; the rest wait for the morning. An item stuck in 'sending' for 30 minutes (a crashed run) is claimable again.
create function public.claim_email_batch(p_limit int default 200, p_society uuid default null, p_now timestamptz default now())
returns table (id uuid, profile_id uuid, email text, full_name text, preferred_lang text, society_name text,
               kind text, title text, body text, link text, urgent boolean, created_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_hour int := extract(hour from (p_now at time zone 'Asia/Kolkata'))::int;
  v_quiet boolean := v_hour >= 22 or v_hour < 7;
begin
  update public.inbox_items i
     set email_state = 'skipped'
    from public.profiles p
    left join public.notification_prefs np on np.profile_id = p.id
   where i.profile_id = p.id
     and i.email_state = 'pending'
     and (p_society is null or i.society_id = p_society)
     and (coalesce(trim(p.email), '') = ''
          -- Stale news (e.g. queued while email wasn't set up) is never sent late.
          or i.created_at < p_now - interval '48 hours'
          or not coalesce(case app.notification_group(i.kind)
                            when 'money' then np.email_money
                            when 'complaints' then np.email_complaints
                            else np.email_notices end, true));

  return query
  with c as (
    select q.id from public.inbox_items q
     where (q.email_state = 'pending' or (q.email_state = 'sending' and q.email_claimed_at < p_now - interval '30 minutes'))
       and (p_society is null or q.society_id = p_society)
       and (not v_quiet or q.urgent)
     order by q.created_at
     limit greatest(1, least(coalesce(p_limit, 200), 1000))
     for update skip locked
  )
  update public.inbox_items i
     set email_state = 'sending', email_claimed_at = p_now
    from c
   where i.id = c.id
  returning i.id, i.profile_id,
            (select p.email from public.profiles p where p.id = i.profile_id),
            (select p.full_name from public.profiles p where p.id = i.profile_id),
            (select p.preferred_lang from public.profiles p where p.id = i.profile_id),
            (select s.name from public.societies s where s.id = i.society_id),
            i.kind, i.title, i.body, i.link, i.urgent, i.created_at;
end
$$;

-- Records the outcome of a claimed batch. Failures are final (no retry loop that could email twice).
create function public.finish_email_batch(p_sent uuid[], p_failed uuid[] default '{}') returns void
language sql security definer set search_path = ''
as $$
  update public.inbox_items set email_state = 'sent', emailed_at = now()
   where id = any(coalesce(p_sent, '{}')) and email_state = 'sending';
  update public.inbox_items set email_state = 'failed'
   where id = any(coalesce(p_failed, '{}')) and email_state = 'sending';
$$;

revoke execute on function public.claim_email_batch(int, uuid, timestamptz), public.finish_email_batch(uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.claim_email_batch(int, uuid, timestamptz), public.finish_email_batch(uuid[], uuid[]) to service_role;

-- ---------------------------------------------------------------------------
-- Dues reminders
-- ---------------------------------------------------------------------------
create table public.dues_reminders_sent (
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  stage text not null check (stage in ('due_soon', 'overdue_1', 'overdue_7')),
  society_id uuid not null references public.societies (id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (invoice_id, stage)
);
create index dues_reminders_sent_society_idx on public.dues_reminders_sent (society_id, sent_at desc);
alter table public.dues_reminders_sent enable row level security;
create policy dues_reminders_sent_select on public.dues_reminders_sent for select to authenticated
  using (app.has_permission(society_id, 'billing.manage'));
grant select on public.dues_reminders_sent to authenticated;
grant all on public.dues_reminders_sent to service_role;

-- Queues the day's reminders (once per invoice and stage) into the inbox of every active member of the flat.
-- Returns how many reminders (invoice × stage) it queued.
create function app.queue_dues_reminders(p_today date default (now() at time zone 'Asia/Kolkata')::date) returns int
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  n int := 0;
  v_amount text;
begin
  for r in
    select i.id, i.society_id, i.unit_id, i.due_date, i.total_paise - i.paid_paise as left_paise,
           case when i.due_date = p_today + 3 then 'due_soon'
                when i.due_date = p_today - 1 then 'overdue_1'
                when i.due_date = p_today - 7 then 'overdue_7' end as stage
      from public.invoices i
     where i.status in ('issued', 'partially_paid')
       and i.total_paise > i.paid_paise
       and i.due_date in (p_today + 3, p_today - 1, p_today - 7)
  loop
    insert into public.dues_reminders_sent (invoice_id, stage, society_id) values (r.id, r.stage, r.society_id)
    on conflict do nothing;
    if not found then continue; end if;
    v_amount := '₹' || to_char(r.left_paise / 100.0, 'FM999,999,990');
    insert into public.inbox_items (society_id, profile_id, kind, title, body, link)
    select distinct r.society_id, m.profile_id,
           case when r.stage = 'due_soon' then 'dues_due_soon' else 'dues_overdue' end,
           case when r.stage = 'due_soon' then v_amount || ' maintenance due on ' || to_char(r.due_date, 'FMDD Mon')
                else v_amount || ' maintenance overdue since ' || to_char(r.due_date, 'FMDD Mon') end,
           'Pay by UPI from Dues in Aangan. If you have already paid, add the UTR so the treasurer can confirm it.',
           '/dues'
      from public.memberships m
     where m.unit_id = r.unit_id and m.status = 'active';
    n := n + 1;
  end loop;
  return n;
end
$$;

revoke execute on function app.queue_dues_reminders(date) from public, anon, authenticated;
grant execute on function app.queue_dues_reminders(date) to service_role;

-- Daily at 09:00 India time where pg_cron exists; never fails the migration without it.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('aangan-dues-reminders', '30 3 * * *', 'select app.queue_dues_reminders()');
  end if;
exception when others then
  raise notice 'pg_cron not scheduled: %', sqlerrm;
end
$$;
