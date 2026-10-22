-- 0030: two reminders for the committee (improvement ideas B6 and B4).
-- 1. A maintenance contract (AMC, 0022) is about to end: 30 days and 7 days before its end date, so there is time to
--    renew or re-tender.
-- 2. On the 1st, last month's "Aangan Clear" report (0024) is ready to check and share with residents.
-- Both go to the inbox (and from there to email and push) of everyone who manages money or the society, worded by key
-- so they read in each person's language. Each is queued at most once, however often the job runs.

create function app.committee_inbox(p_society uuid, p_kind text, p_title text, p_body text, p_link text, p_msg jsonb) returns int
language plpgsql security definer set search_path = ''
as $$
declare
  n int;
begin
  insert into public.inbox_items (society_id, profile_id, kind, title, body, link, msg)
  select distinct p_society, m.profile_id, p_kind, p_title, p_body, p_link, p_msg
    from public.memberships m
    join public.membership_roles r on r.membership_id = m.id
    join public.role_permissions rp on rp.role = r.role
   where m.society_id = p_society and m.status = 'active' and rp.permission in ('billing.manage', 'society.manage')
     -- Once per person, whatever the job's schedule.
     and not exists (select 1 from public.inbox_items i where i.profile_id = m.profile_id and i.kind = p_kind and i.link = p_link);
  get diagnostics n = row_count;
  return n;
end
$$;

-- Contracts ending in exactly 30 or 7 days (India date). Returns how many reminders were queued.
create function app.queue_contract_reminders(p_today date default (now() at time zone 'Asia/Kolkata')::date) returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v record;
  n int := 0;
  v_days int;
begin
  for v in
    select id, society_id, name, amc_end from public.vendors
     where active and amc_end in (p_today + 30, p_today + 7)
  loop
    v_days := v.amc_end - p_today;
    n := n + app.committee_inbox(v.society_id, 'vendor_contract',
      v.name || '''s contract ends in ' || v_days || ' days',
      'It ends on ' || to_char(v.amc_end, 'FMDD Mon YYYY') || '. Renew it, or ask other vendors for quotes, before then.',
      -- The stage is part of the link, so the 30-day and 7-day reminders are separate items.
      '/committee/vendors#' || v.id || '-' || v_days,
      jsonb_build_object('key', 'inboxMsg.contract.ending',
        'vars', jsonb_build_object('vendor', v.name, 'days', v_days, 'date', to_char(v.amc_end, 'YYYY-MM-DD'))));
  end loop;
  return n;
end
$$;

-- On the 1st (India date): last month's report, for every society. Returns how many reminders were queued.
create function app.queue_report_ready(p_today date default (now() at time zone 'Asia/Kolkata')::date) returns int
language plpgsql security definer set search_path = ''
as $$
declare
  s record;
  n int := 0;
  v_month date := (date_trunc('month', p_today) - interval '1 month')::date;
begin
  if extract(day from p_today) <> 1 then return 0; end if;
  for s in select id from public.societies loop
    n := n + app.committee_inbox(s.id, 'report_ready',
      'Your ' || to_char(v_month, 'FMMonth YYYY') || ' report is ready',
      'Check it, then share it with residents in your WhatsApp group.',
      '/reports/' || to_char(v_month, 'YYYY-MM'),
      jsonb_build_object('key', 'inboxMsg.report.ready', 'vars', jsonb_build_object('month', to_char(v_month, 'YYYY-MM-DD'))));
  end loop;
  return n;
end
$$;

revoke execute on function app.committee_inbox(uuid, text, text, text, text, jsonb), app.queue_contract_reminders(date), app.queue_report_ready(date)
  from public, anon, authenticated;
grant execute on function app.queue_contract_reminders(date), app.queue_report_ready(date) to service_role;

-- Daily at 09:05 India time where pg_cron exists; never fails the migration without it.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('aangan-committee-reminders', '35 3 * * *', 'select app.queue_contract_reminders(); select app.queue_report_ready();');
  end if;
exception when others then
  raise notice 'pg_cron not scheduled: %', sqlerrm;
end
$$;
