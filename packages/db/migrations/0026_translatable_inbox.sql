-- 0026: inbox items that can be read in the person's language (milestone 7, slice 3;
-- plan .claude/plans/telugu-signoff.plan.md).
-- Until now the database wrote each inbox item as finished English text, so a Telugu-language resident got English
-- reminders in the inbox and in email. An item may now also carry `msg`: a message key and plain values, for example
--   {"key": "inboxMsg.dues.dueSoon", "vars": {"amount_paise": 275000, "date": "2026-10-10"}}
-- The app looks the key up in the person's language, formats the amount and date for them, and falls back to the
-- stored English title and body if it can't. Items without `msg` behave exactly as before. First user: the dues
-- reminders, which every resident gets; other kinds move over the same way later.

alter table public.inbox_items
  add column msg jsonb check (
    msg is null or (
      jsonb_typeof(msg) = 'object'
      and (msg ->> 'key') ~ '^[A-Za-z][A-Za-z0-9_.]{0,80}$'
      and (msg -> 'vars' is null or jsonb_typeof(msg -> 'vars') = 'object')
    )
  );

-- The email batch now also returns `msg`, so the digest can be written in the person's language. A function's return
-- type can't change in place, so it is dropped and created again, with the same rules and the same grants as 0021.
drop function public.claim_email_batch(int, uuid, timestamptz);

create function public.claim_email_batch(p_limit int default 200, p_society uuid default null, p_now timestamptz default now())
returns table (id uuid, profile_id uuid, email text, full_name text, preferred_lang text, society_name text,
               kind text, title text, body text, link text, urgent boolean, created_at timestamptz, msg jsonb)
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
            i.kind, i.title, i.body, i.link, i.urgent, i.created_at, i.msg;
end
$$;

revoke execute on function public.claim_email_batch(int, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.claim_email_batch(int, uuid, timestamptz) to service_role;

-- Dues reminders (0021) with the key and values attached. The stored English is exactly what it was.
create or replace function app.queue_dues_reminders(p_today date default (now() at time zone 'Asia/Kolkata')::date) returns int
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
    insert into public.inbox_items (society_id, profile_id, kind, title, body, link, msg)
    select distinct r.society_id, m.profile_id,
           case when r.stage = 'due_soon' then 'dues_due_soon' else 'dues_overdue' end,
           case when r.stage = 'due_soon' then v_amount || ' maintenance due on ' || to_char(r.due_date, 'FMDD Mon')
                else v_amount || ' maintenance overdue since ' || to_char(r.due_date, 'FMDD Mon') end,
           'Pay by UPI from Dues in Aangan. If you have already paid, add the UTR so the treasurer can confirm it.',
           '/dues',
           jsonb_build_object(
             'key', case when r.stage = 'due_soon' then 'inboxMsg.dues.dueSoon' else 'inboxMsg.dues.overdue' end,
             'vars', jsonb_build_object('amount_paise', r.left_paise, 'date', to_char(r.due_date, 'YYYY-MM-DD')))
      from public.memberships m
     where m.unit_id = r.unit_id and m.status = 'active';
    n := n + 1;
  end loop;
  return n;
end
$$;
