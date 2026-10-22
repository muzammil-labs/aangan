-- 0024: the monthly "Aangan Clear" report (plan .claude/plans/aangan-clear-report.plan.md).
-- monthly_report(society, month) returns one calendar month (India time) as plain numbers: what came in, what was
-- spent by category, the fund, what is still owed, how complaints went and which contracts were running. Every
-- figure is computed here from the books; no model touches it. It also returns three checks computed a second way
-- (from the ledger), and the report only says "checked" when all three hold:
--   collected_matches_ledger  the month's payments equal the bank debits the ledger holds for those payments
--   fund_matches_ledger       all money in to date equals the ledger's bank balance
--   ledger_balanced           every ledger entry group has debits equal to credits
-- Read-only and additive. Members only: the totals are society-wide, the same as Transparency, and name no flat or person.

create function public.monthly_report(p_society uuid, p_month date) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_start date := date_trunc('month', p_month)::date;
  v_next date := (date_trunc('month', p_month) + interval '1 month')::date;
  v_from timestamptz := v_start::timestamp at time zone 'Asia/Kolkata';
  v_to timestamptz := v_next::timestamp at time zone 'Asia/Kolkata';
  v_this_month date := date_trunc('month', (now() at time zone 'Asia/Kolkata'))::date;
  v_collected bigint;
  v_ledger_collected bigint;
  v_in_to_date bigint;
  v_ledger_bank bigint;
  v_spent bigint;
  v_in_before bigint;
  v_spent_before bigint;
  v_spent_to_date bigint;
begin
  if (select auth.uid()) is null or not app.is_member(p_society) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_month is null or v_start > v_this_month then raise exception 'bad_month' using errcode = 'P0001'; end if;

  select coalesce(sum(amount_paise), 0) into v_collected
    from public.payments where society_id = p_society and received_on >= v_start and received_on < v_next;
  select coalesce(sum(le.debit_paise), 0) into v_ledger_collected
    from public.ledger_entries le join public.payments p on p.id = le.ref_id
   where le.society_id = p_society and le.account = 'bank' and le.ref_type = 'payment'
     and p.received_on >= v_start and p.received_on < v_next;

  select coalesce(sum(amount_paise), 0) into v_in_to_date
    from public.payments where society_id = p_society and received_on < v_next;
  select coalesce(sum(le.debit_paise - le.credit_paise), 0) into v_ledger_bank
    from public.ledger_entries le join public.payments p on p.id = le.ref_id
   where le.society_id = p_society and le.account = 'bank' and le.ref_type = 'payment' and p.received_on < v_next;

  select coalesce(sum(amount_paise), 0) into v_spent
    from public.expenses where society_id = p_society and status = 'approved' and spent_on >= v_start and spent_on < v_next;
  select coalesce(sum(amount_paise), 0) into v_spent_before
    from public.expenses where society_id = p_society and status = 'approved' and spent_on < v_start;
  select coalesce(sum(amount_paise), 0) into v_in_before
    from public.payments where society_id = p_society and received_on < v_start;
  v_spent_to_date := v_spent_before + v_spent;

  return jsonb_build_object(
    'society', (select name from public.societies where id = p_society),
    'month', to_char(v_start, 'YYYY-MM-DD'),
    'is_current', v_start = v_this_month,
    'collected_paise', v_collected,
    'billed_paise', (select coalesce(sum(i.total_paise), 0) from public.invoices i
                      where i.society_id = p_society and i.kind = 'maintenance' and i.period = v_start and i.status <> 'void'),
    'billed_paid_paise', (select coalesce(sum(i.paid_paise), 0) from public.invoices i
                           where i.society_id = p_society and i.kind = 'maintenance' and i.period = v_start and i.status <> 'void'),
    'spent_paise', v_spent,
    'spent_by_category', (
      select coalesce(jsonb_agg(jsonb_build_object('category', c.category, 'spent_paise', c.total) order by c.total desc, c.category), '[]'::jsonb)
        from (select category, sum(amount_paise) as total from public.expenses
               where society_id = p_society and status = 'approved' and spent_on >= v_start and spent_on < v_next
               group by category) c
    ),
    'fund_start_paise', v_in_before - v_spent_before,
    'fund_end_paise', v_in_to_date - v_spent_to_date,
    -- Owed and advance held at the end of the month, from the ledger.
    'owed_paise', (select coalesce(sum(le.debit_paise - le.credit_paise), 0) from public.ledger_entries le
                    where le.society_id = p_society and le.account = 'dues_receivable' and le.created_at < v_to),
    'advance_paise', (select coalesce(sum(le.credit_paise - le.debit_paise), 0) from public.ledger_entries le
                       where le.society_id = p_society and le.account = 'advance' and le.created_at < v_to),
    'flats_owing', (select count(*) from (
                      select le.unit_id from public.ledger_entries le
                       where le.society_id = p_society and le.account = 'dues_receivable' and le.unit_id is not null and le.created_at < v_to
                       group by le.unit_id having sum(le.debit_paise - le.credit_paise) > 0) x),
    'complaints', (
      select jsonb_build_object(
        'raised', (select count(*) from public.tickets t where t.society_id = p_society and t.created_at >= v_from and t.created_at < v_to),
        'fixed', count(*),
        'on_time', count(*) filter (where f.done_at <= f.sla_due_at),
        'avg_rating', round(avg(f.rating)::numeric, 1)
      )
      from (select coalesce(t.resolved_at, t.closed_at) as done_at, t.sla_due_at, t.rating
              from public.tickets t
             where t.society_id = p_society and t.status in ('resolved', 'closed')
               and coalesce(t.resolved_at, t.closed_at) >= v_from and coalesce(t.resolved_at, t.closed_at) < v_to) f
    ),
    'contracts', (
      select coalesce(jsonb_agg(to_jsonb(x) order by x.amc_end, x.name), '[]'::jsonb) from (
        select v.name, v.category, v.amc_end, v.contract_paise
          from public.vendors v
         where v.society_id = p_society and v.active and v.amc_end is not null
           and v.amc_end >= v_start and (v.amc_start is null or v.amc_start < v_next)
         order by v.amc_end, v.name
         limit 8
      ) x
    ),
    'checks', jsonb_build_object(
      'collected_matches_ledger', v_collected = v_ledger_collected,
      'fund_matches_ledger', v_in_to_date = v_ledger_bank,
      'ledger_balanced', not exists (
        select 1 from public.ledger_entries le where le.society_id = p_society
         group by le.entry_group having sum(le.debit_paise) <> sum(le.credit_paise))
    )
  );
end
$$;

revoke execute on function public.monthly_report(uuid, date) from public, anon;
grant execute on function public.monthly_report(uuid, date) to authenticated, service_role;
