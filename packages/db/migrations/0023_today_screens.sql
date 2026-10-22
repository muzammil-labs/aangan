-- 0023: the Today screens (docs/board-review.md §6.2, plan .claude/plans/today-screens.plan.md).
-- Each role's first screen is built from ONE function call instead of a dozen queries:
--   resident_today(society)  what needs a resident: open polls their flat hasn't voted on, their complaints with
--                            progress, the society this month, the newest notice.
--   committee_today(society) what needs a committee member to decide, per permission, plus this month's numbers.
-- Both only read, run as the caller's identity (auth.uid()) and refuse non-members. Additive: nothing existing changes.

create function public.resident_today(p_society uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_month date := date_trunc('month', (now() at time zone 'Asia/Kolkata'))::date;
  v_units int;
begin
  if v_uid is null or not app.is_member(p_society) then raise exception 'not_allowed' using errcode = '42501'; end if;
  select count(*) into v_units from public.units where society_id = p_society;

  return jsonb_build_object(
    -- Open polls none of my flats has voted on yet, soonest to close first.
    'polls', (
      select coalesce(jsonb_agg(to_jsonb(x) order by x.closes_at), '[]'::jsonb) from (
        select p.id, p.question, p.closes_at,
               (select count(*) from public.poll_votes v where v.poll_id = p.id)::int as flats_voted,
               v_units as flats_total
          from public.polls p
         where p.society_id = p_society and p.closed_at is null and p.closes_at > now()
           and not exists (select 1 from public.poll_votes v where v.poll_id = p.id and v.unit_id in (select app.my_units(p_society)))
         order by p.closes_at
         limit 3
      ) x
    ),
    -- My own open complaints, newest first, with what the tracker needs.
    'tickets', (
      select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) from (
        select t.id, t.number, t.title, t.status, t.sla_due_at, t.eta_at, t.created_at,
               s.name as staff_name,
               coalesce((select e.data ->> 'via' = 'link' from public.ticket_events e
                          where e.ticket_id = t.id and e.kind = 'status' and e.data ->> 'status' = 'resolved'
                          order by e.created_at desc limit 1), false) as fixed_by_staff
          from public.tickets t
          left join public.staff s on s.id = t.assigned_staff_id
         where t.society_id = p_society and t.raised_by = v_uid and t.status <> 'closed'
         order by t.created_at desc
         limit 5
      ) x
    ),
    'open_tickets', (select count(*) from public.tickets t where t.society_id = p_society and t.raised_by = v_uid and t.status <> 'closed'),
    -- The society this month: the same sources as Transparency, so the numbers agree.
    'month', jsonb_build_object(
      'billed_paise', (select coalesce(sum(i.total_paise), 0) from public.invoices i
                        where i.society_id = p_society and i.kind = 'maintenance' and i.period = v_month),
      'collected_paise', (select coalesce(sum(i.paid_paise), 0) from public.invoices i
                           where i.society_id = p_society and i.kind = 'maintenance' and i.period = v_month),
      'fixed', (select count(*) from public.tickets t
                 where t.society_id = p_society and t.status in ('resolved', 'closed')
                   and coalesce(t.resolved_at, t.closed_at) >= v_month),
      'spent_paise', (select coalesce(sum(x.amount_paise), 0) from public.expenses x
                       where x.society_id = p_society and x.status = 'approved' and x.spent_on >= v_month)
    ),
    -- The newest notice (pinned first), and whether I have opened it.
    'notice', (
      select jsonb_build_object('id', n.id, 'title', n.title, 'pinned', n.pinned, 'created_at', n.created_at,
                                'read', exists (select 1 from public.notice_reads r where r.notice_id = n.id and r.profile_id = v_uid))
        from public.notices n
       where n.society_id = p_society and n.deleted_at is null
       order by n.pinned desc, n.created_at desc
       limit 1
    )
  );
end
$$;

create function public.committee_today(p_society uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_month date := date_trunc('month', (now() at time zone 'Asia/Kolkata'))::date;
  v_money boolean;
  v_expenses boolean;
  v_tickets boolean;
  v_members boolean;
  v_residents int;
  v_latest_notice uuid;
  v_result jsonb;
begin
  if v_uid is null or not app.is_member(p_society) then raise exception 'not_allowed' using errcode = '42501'; end if;
  v_money := app.has_permission(p_society, 'payments.confirm') or app.has_permission(p_society, 'billing.manage');
  v_expenses := app.has_permission(p_society, 'payments.approve') or app.has_permission(p_society, 'billing.manage');
  v_tickets := app.has_permission(p_society, 'tickets.manage');
  v_members := app.has_permission(p_society, 'members.approve');
  if not (v_money or v_expenses or v_tickets or v_members or app.has_permission(p_society, 'audit.view')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select count(distinct m.profile_id) into v_residents
    from public.memberships m where m.society_id = p_society and m.status = 'active' and m.unit_id is not null;
  select n.id into v_latest_notice from public.notices n
   where n.society_id = p_society and n.deleted_at is null order by n.created_at desc limit 1;

  v_result := jsonb_build_object(
    -- Payments residents have submitted, waiting for the treasurer or president to check against the bank.
    'payments', case when not v_money then null else jsonb_build_object(
      'total', (select count(*) from public.utr_submissions s where s.society_id = p_society and s.status = 'submitted'),
      'items', (
        select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]'::jsonb) from (
          select s.id, s.utr, s.amount_paise, s.paid_on, s.created_at, b.name || '-' || u.number as flat
            from public.utr_submissions s
            join public.units u on u.id = s.unit_id
            join public.blocks b on b.id = u.block_id
           where s.society_id = p_society and s.status = 'submitted'
           order by s.created_at
           limit 4
        ) x
      )
    ) end,
    -- Expenses another person recorded: the caller is the second approver. Their own are not offered (0007).
    'expenses', case when not v_expenses then null else jsonb_build_object(
      'total', (select count(*) from public.expenses e where e.society_id = p_society and e.status = 'pending' and e.recorded_by <> v_uid),
      'items', (
        select coalesce(jsonb_agg(to_jsonb(x) order by x.recorded_at), '[]'::jsonb) from (
          select e.id, e.description, e.vendor, e.amount_paise, e.recorded_at
            from public.expenses e
           where e.society_id = p_society and e.status = 'pending' and e.recorded_by <> v_uid
           order by e.recorded_at
           limit 4
        ) x
      )
    ) end,
    'overdue_tickets', case when not v_tickets then null else jsonb_build_object(
      'total', (select count(*) from public.tickets t
                 where t.society_id = p_society and t.status in ('open', 'assigned', 'in_progress') and t.sla_due_at < now()),
      'items', (
        select coalesce(jsonb_agg(to_jsonb(x) order by x.sla_due_at), '[]'::jsonb) from (
          select t.id, t.number, t.title, t.status, t.sla_due_at,
                 case when t.unit_id is null then null else b.name || '-' || u.number end as flat
            from public.tickets t
            left join public.units u on u.id = t.unit_id
            left join public.blocks b on b.id = u.block_id
           where t.society_id = p_society and t.status in ('open', 'assigned', 'in_progress') and t.sla_due_at < now()
           order by t.sla_due_at
           limit 4
        ) x
      )
    ) end,
    'joins', case when not v_members then null else jsonb_build_object(
      'total', (select count(*) from public.memberships m where m.society_id = p_society and m.status = 'pending'),
      'items', (
        select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]'::jsonb) from (
          select m.id, m.relation, m.created_at, p.full_name as name,
                 case when m.unit_id is null then null else b.name || '-' || u.number end as flat
            from public.memberships m
            join public.profiles p on p.id = m.profile_id
            left join public.units u on u.id = m.unit_id
            left join public.blocks b on b.id = u.block_id
           where m.society_id = p_society and m.status = 'pending'
           order by m.created_at
           limit 4
        ) x
      )
    ) end
  );

  return v_result || jsonb_build_object('month', jsonb_build_object(
    'billed_paise', (select coalesce(sum(i.total_paise), 0) from public.invoices i
                      where i.society_id = p_society and i.kind = 'maintenance' and i.period = v_month),
    'collected_paise', (select coalesce(sum(i.paid_paise), 0) from public.invoices i
                         where i.society_id = p_society and i.kind = 'maintenance' and i.period = v_month),
    -- Flats with a bill past its due date (money roles only).
    'overdue_flats', case when not v_money then null else (
      select count(distinct i.unit_id) from public.invoices i
       where i.society_id = p_society and i.status in ('issued', 'partially_paid')
         and i.due_date < (now() at time zone 'Asia/Kolkata')::date) end,
    -- Same definition as Transparency: of complaints raised in 90 days that are fixed, how many on time.
    'fixed', (select count(*) from public.tickets t
               where t.society_id = p_society and t.created_at >= now() - interval '90 days' and t.status in ('resolved', 'closed')),
    'fixed_on_time', (select count(*) from public.tickets t
                       where t.society_id = p_society and t.created_at >= now() - interval '90 days' and t.status in ('resolved', 'closed')
                         and coalesce(t.resolved_at, t.closed_at) <= t.sla_due_at),
    -- Share of residents who opened the newest notice; null when there is none or no residents yet.
    'notice_read_percent', case when v_latest_notice is null or v_residents = 0 then null else (
      select round(100.0 * count(*) / v_residents)::int from public.notice_reads r where r.notice_id = v_latest_notice) end
  )) || jsonb_build_object('setup', jsonb_build_object(
    -- The first-weeks checklist reads these, so the overview needs no further queries for it.
    'units', (select count(*) from public.units where society_id = p_society),
    'rules', (select count(*) from public.billing_rules where society_id = p_society),
    'invoices', (select count(*) from public.invoices where society_id = p_society),
    'residents', v_residents,
    'notices', (select count(*) from public.notices where society_id = p_society and deleted_at is null),
    'baselines', (select count(*) from public.society_baselines where society_id = p_society),
    'upi_set', (select upi_id is not null from public.societies where id = p_society)
  ));
end
$$;

revoke execute on function public.resident_today(uuid), public.committee_today(uuid) from public, anon;
grant execute on function public.resident_today(uuid), public.committee_today(uuid) to authenticated, service_role;
