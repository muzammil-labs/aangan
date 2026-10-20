-- 0007: expenses with a second approver (maker-checker) and the transparency summary every member can see.
-- Someone with billing.manage records a spend; a DIFFERENT person with billing.manage or payments.approve approves it.
-- Only approved expenses are visible to ordinary members and only they count in the numbers.

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  spent_on date not null,
  category text not null check (category in (
    'electricity', 'water', 'security', 'housekeeping', 'lift_amc', 'repairs', 'garden', 'insurance', 'salaries', 'events', 'legal', 'other')),
  description text not null check (char_length(description) between 3 and 200),
  vendor text check (char_length(vendor) <= 120),
  amount_paise bigint not null check (amount_paise > 0 and amount_paise <= 100000000000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  recorded_by uuid not null references public.profiles (id),
  recorded_at timestamptz not null default now(),
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text check (char_length(decision_note) <= 300),
  check ((status = 'pending') = (decided_by is null)),
  -- The person who recorded a spend can never be the one who approves it.
  check (decided_by is null or decided_by <> recorded_by)
);
create index expenses_society_idx on public.expenses (society_id, spent_on desc);
create index expenses_recorded_by_idx on public.expenses (recorded_by);
create index expenses_decided_by_idx on public.expenses (decided_by);
create trigger expenses_audit after insert or update on public.expenses for each row execute function app.audit_row();

alter table public.expenses enable row level security;

create policy expenses_select on public.expenses for select to authenticated
  using (
    (status = 'approved' and app.is_member(society_id))
    or app.has_permission(society_id, 'billing.manage')
    or app.has_permission(society_id, 'payments.approve')
    or app.has_permission(society_id, 'audit.view')
  );
create policy expenses_insert on public.expenses for insert to authenticated
  with check (
    app.has_permission(society_id, 'billing.manage')
    and recorded_by = (select auth.uid())
    and status = 'pending' and decided_by is null
  );
-- No update/delete policies: decisions go through decide_expense.

-- Approve or reject a pending expense recorded by someone else.
create function public.decide_expense(p_expense uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare e public.expenses%rowtype;
begin
  select * into e from public.expenses where id = p_expense for update;
  if e.id is null or not (app.has_permission(e.society_id, 'billing.manage') or app.has_permission(e.society_id, 'payments.approve')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if e.recorded_by = (select auth.uid()) then raise exception 'own_entry' using errcode = 'P0001'; end if;
  if e.status <> 'pending' then raise exception 'already_decided' using errcode = 'P0001'; end if;
  update public.expenses
     set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = (select auth.uid()), decided_at = now(), decision_note = nullif(left(trim(p_note), 300), '')
   where id = e.id;
  perform app.notify_permission(e.society_id, 'billing.manage', (select auth.uid()), 'expense_decided',
    (case when p_approve then 'Expense approved: ' else 'Expense rejected: ' end) || left(e.description, 120), null, '/committee/expenses');
end
$$;

-- Money picture for the transparency page: collected vs spent per month, spending by category,
-- and how complaints are being handled. Aggregates only, so every member may read it.
create function public.transparency_summary(p_society uuid, p_months int default 6)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_months int := greatest(1, least(coalesce(p_months, 6), 24));
  v_from date := (date_trunc('month', current_date) - ((v_months - 1) * interval '1 month'))::date;
  v_result jsonb;
begin
  if not app.is_member(p_society) then raise exception 'not_allowed' using errcode = '42501'; end if;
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
    'balance_paise', (select coalesce(sum(amount_paise), 0) from public.payments where society_id = p_society)
                     - (select coalesce(sum(amount_paise), 0) from public.expenses where society_id = p_society and status = 'approved'),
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

grant select, insert on public.expenses to authenticated;
grant all on public.expenses to service_role;
revoke execute on function public.decide_expense(uuid, boolean, text), public.transparency_summary(uuid, int) from public, anon;
grant execute on function public.decide_expense(uuid, boolean, text), public.transparency_summary(uuid, int) to authenticated, service_role;
