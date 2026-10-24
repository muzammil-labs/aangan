-- 0040: the society's opening fund (next-steps plan E9).
-- The monthly report's "Society fund" was all payments minus all approved expenses since Aangan began. A society that joins
-- with money already in its bank would see a fund that is too low (or negative) beside a "checked" line. A society can now
-- record the money in its bank account at the start of a date, entered by one committee member and signed off by a second
-- (maker-checker, like opening balances). Until it is signed off, nothing about the bank balance is shown and the report
-- calls the number what it is: collected minus spent since joining.
--   fund_basis 'bank'          the fund = opening fund + payments from that date on - approved expenses from that date on
--   fund_basis 'since_joining' the old figure (all payments minus all approved expenses)
-- 'bank' applies to a month that starts on or after the opening date; earlier months keep 'since_joining'.
-- Additive: monthly_report and transparency_summary keep every key they had, so the code already live keeps working.

create table public.opening_funds (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null unique references public.societies (id) on delete cascade,
  amount_paise bigint not null check (amount_paise between 0 and 100000000000),
  -- The balance at the START of this day: payments and expenses dated on or after it are added on top.
  as_of date not null,
  recorded_by uuid not null references public.profiles (id),
  recorded_at timestamptz not null default now(),
  signed_off_by uuid references public.profiles (id),
  signed_off_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint opening_funds_second_person check (signed_off_by is null or signed_off_by <> recorded_by),
  constraint opening_funds_signed_together check ((signed_off_by is null) = (signed_off_at is null))
);
create index opening_funds_recorded_by_idx on public.opening_funds (recorded_by);
create index opening_funds_signed_off_by_idx on public.opening_funds (signed_off_by);
create trigger opening_funds_updated_at before update on public.opening_funds for each row execute function app.set_updated_at();
create trigger opening_funds_audit after insert or update or delete on public.opening_funds for each row execute function app.audit_row();

alter table public.opening_funds enable row level security;

-- Only the people who manage billing see the entry (members see the signed-off figure only through the report and the
-- transparency summary, which are security definer). Nobody writes the table directly: the two functions below do, and
-- the first refuses to change an entry once it is signed off.
create policy opening_funds_select on public.opening_funds for select to authenticated
  using (app.has_permission(society_id, 'billing.manage'));

grant select on public.opening_funds to authenticated;
grant all on public.opening_funds to service_role;

-- Records (or replaces, until it is signed off) the money in the society's bank at the start of p_as_of.
create function public.record_opening_fund(p_society uuid, p_amount_paise bigint, p_as_of date)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not app.has_permission(p_society, 'billing.manage') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_amount_paise is null or p_amount_paise < 0 or p_amount_paise > 100000000000 then
    raise exception 'bad_amount' using errcode = 'P0001';
  end if;
  if p_as_of is null or p_as_of > (now() at time zone 'Asia/Kolkata')::date or p_as_of < date '2000-01-01' then
    raise exception 'bad_date' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.opening_funds where society_id = p_society and signed_off_at is not null) then
    raise exception 'locked' using errcode = 'P0001';
  end if;
  insert into public.opening_funds (society_id, amount_paise, as_of, recorded_by)
  values (p_society, p_amount_paise, p_as_of, v_uid)
  on conflict (society_id) do update
    set amount_paise = excluded.amount_paise, as_of = excluded.as_of,
        recorded_by = excluded.recorded_by, recorded_at = now()
    where public.opening_funds.signed_off_at is null;
end
$$;

-- A second committee member confirms it against the bank statement. After this the entry cannot be changed.
create function public.sign_off_opening_fund(p_society uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  f public.opening_funds%rowtype;
begin
  if v_uid is null or not app.has_permission(p_society, 'billing.manage') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into f from public.opening_funds where society_id = p_society for update;
  if f.id is null then raise exception 'nothing_to_sign' using errcode = 'P0001'; end if;
  if f.signed_off_at is not null then raise exception 'locked' using errcode = 'P0001'; end if;
  if f.recorded_by = v_uid then raise exception 'same_person' using errcode = 'P0001'; end if;
  update public.opening_funds set signed_off_by = v_uid, signed_off_at = now() where id = f.id;
end
$$;

revoke execute on function public.record_opening_fund(uuid, bigint, date), public.sign_off_opening_fund(uuid) from public, anon;
grant execute on function public.record_opening_fund(uuid, bigint, date), public.sign_off_opening_fund(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- The monthly report: same as 0024 plus the fund basis. Every key it had is unchanged in name and meaning except that
-- fund_start_paise and fund_end_paise follow the basis above.
-- ---------------------------------------------------------------------------
create or replace function public.monthly_report(p_society uuid, p_month date) returns jsonb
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
  v_of public.opening_funds%rowtype;
  v_basis text := 'since_joining';
  v_fund_start bigint;
  v_fund_end bigint;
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

  -- The fund: from the signed-off bank balance when the month starts on or after its date, otherwise as before.
  select * into v_of from public.opening_funds where society_id = p_society and signed_off_at is not null;
  if v_of.id is not null and v_of.as_of <= v_start then
    v_basis := 'bank';
    v_fund_start := v_of.amount_paise
      + (select coalesce(sum(amount_paise), 0) from public.payments where society_id = p_society and received_on >= v_of.as_of and received_on < v_start)
      - (select coalesce(sum(amount_paise), 0) from public.expenses where society_id = p_society and status = 'approved' and spent_on >= v_of.as_of and spent_on < v_start);
    v_fund_end := v_fund_start + v_collected - v_spent;
  else
    v_fund_start := v_in_before - v_spent_before;
    v_fund_end := v_in_to_date - v_spent_to_date;
  end if;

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
    'fund_basis', v_basis,
    'fund_start_paise', v_fund_start,
    'fund_end_paise', v_fund_end,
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

-- ---------------------------------------------------------------------------
-- The transparency page's "Society fund" follows the same rule as the report.
-- ---------------------------------------------------------------------------
create or replace function public.transparency_summary(p_society uuid, p_months int default 6)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_months int := greatest(1, least(coalesce(p_months, 6), 24));
  v_from date := (date_trunc('month', current_date) - ((v_months - 1) * interval '1 month'))::date;
  v_of public.opening_funds%rowtype;
  v_balance bigint;
  v_result jsonb;
begin
  if not app.is_member(p_society) then raise exception 'not_allowed' using errcode = '42501'; end if;

  select * into v_of from public.opening_funds where society_id = p_society and signed_off_at is not null;
  if v_of.id is not null then
    v_balance := v_of.amount_paise
      + (select coalesce(sum(amount_paise), 0) from public.payments where society_id = p_society and received_on >= v_of.as_of)
      - (select coalesce(sum(amount_paise), 0) from public.expenses where society_id = p_society and status = 'approved' and spent_on >= v_of.as_of);
  else
    v_balance := (select coalesce(sum(amount_paise), 0) from public.payments where society_id = p_society)
               - (select coalesce(sum(amount_paise), 0) from public.expenses where society_id = p_society and status = 'approved');
  end if;

  select jsonb_build_object(
    'months', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'month', to_char(m.d, 'YYYY-MM-DD'),
        'collected_paise', (select coalesce(sum(p.amount_paise), 0) from public.payments p
                             where p.society_id = p_society and date_trunc('month', p.received_on) = m.d),
        'spent_paise', (select coalesce(sum(x.amount_paise), 0) from public.expenses x
                         where x.society_id = p_society and x.status = 'approved' and date_trunc('month', x.spent_on) = m.d)
      ) order by m.d), '[]'::jsonb)
      from generate_series(v_from::timestamp, date_trunc('month', current_date)::timestamp, interval '1 month') as m(d)
    ),
    'categories', (
      select coalesce(jsonb_agg(jsonb_build_object('category', c.category, 'spent_paise', c.total) order by c.total desc), '[]'::jsonb)
      from (select category, sum(amount_paise) as total from public.expenses
             where society_id = p_society and status = 'approved' and spent_on >= v_from group by category) c
    ),
    'balance_paise', v_balance,
    'fund_basis', case when v_of.id is not null then 'bank' else 'since_joining' end,
    'complaints', (
      select jsonb_build_object(
        'raised', count(*),
        'fixed', count(*) filter (where status in ('resolved', 'closed')),
        'on_time', count(*) filter (where status in ('resolved', 'closed') and coalesce(resolved_at, closed_at) <= sla_due_at),
        'avg_rating', round(avg(rating)::numeric, 1)
      )
      from public.tickets where society_id = p_society and created_at >= now() - interval '90 days'
    )
  ) into v_result;
  return v_result;
end
$$;
