-- 0005: confirming payments — receipts, allocation to invoices, defaulters and the collection summary.
-- Spec: docs/one-week-build.md (day 5), docs/specs/payments.md §2.1–2.3.
-- A resident's UTR submission is the "maker"; the treasurer's confirmation is the "checker".
-- Confirmation posts bank ← dues (and any excess to advance), pays invoices oldest-first, issues a receipt.

create type public.payment_method as enum ('upi', 'cash', 'cheque', 'bank_transfer');

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  unit_id uuid not null references public.units (id) on delete restrict,
  method public.payment_method not null,
  utr_submission_id uuid unique references public.utr_submissions (id) on delete restrict,
  amount_paise bigint not null check (amount_paise > 0),
  advance_paise bigint not null default 0 check (advance_paise >= 0),
  received_on date not null,
  receipt_number text not null,
  confirmed_by uuid not null references public.profiles (id),
  confirmed_at timestamptz not null default now(),
  note text check (char_length(note) <= 300),
  unique (society_id, receipt_number)
);
create index payments_society_idx on public.payments (society_id, confirmed_at desc);
create index payments_unit_idx on public.payments (unit_id, confirmed_at desc);
create index payments_confirmed_by_idx on public.payments (confirmed_by);

create table public.payment_allocations (
  payment_id uuid not null references public.payments (id) on delete restrict,
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  society_id uuid not null references public.societies (id) on delete restrict,
  amount_paise bigint not null check (amount_paise > 0),
  primary key (payment_id, invoice_id)
);
create index payment_allocations_invoice_idx on public.payment_allocations (invoice_id);
create index payment_allocations_society_idx on public.payment_allocations (society_id);

create trigger payments_audit after insert on public.payments for each row execute function app.audit_row();

-- ---------------------------------------------------------------------------
-- Confirm / reject a resident's UTR submission
-- ---------------------------------------------------------------------------
create function public.confirm_utr(p_submission uuid, p_amount_paise bigint default null, p_note text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  s public.utr_submissions%rowtype;
  inv record;
  v_amount bigint;
  v_left bigint;
  v_take bigint;
  v_payment uuid;
  v_group uuid := gen_random_uuid();
  v_receipt text;
begin
  select * into s from public.utr_submissions where id = p_submission for update;
  if s.id is null or not app.has_permission(s.society_id, 'payments.confirm') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if s.status <> 'submitted' then raise exception 'not_pending' using errcode = 'P0001'; end if;
  if s.submitted_by = (select auth.uid()) then
    raise exception 'cannot_confirm_own' using errcode = '42501';  -- maker-checker
  end if;
  v_amount := coalesce(p_amount_paise, s.amount_paise);
  if v_amount <= 0 or v_amount > 10000000000 then raise exception 'invalid_amount' using errcode = 'P0001'; end if;

  v_receipt := 'RCPT-' || lpad(app.next_number(s.society_id, 'receipt')::text, 6, '0');
  insert into public.payments (society_id, unit_id, method, utr_submission_id, amount_paise, received_on, receipt_number, confirmed_by, note)
  values (s.society_id, s.unit_id, 'upi', s.id, v_amount, s.paid_on, v_receipt, (select auth.uid()), nullif(trim(p_note), ''))
  returning id into v_payment;

  -- Pay open invoices oldest-first.
  v_left := v_amount;
  for inv in
    select id, total_paise - paid_paise as open from public.invoices
    where unit_id = s.unit_id and status in ('issued', 'partially_paid')
    order by due_date, issued_at
    for update
  loop
    exit when v_left = 0;
    v_take := least(v_left, inv.open);
    insert into public.payment_allocations (payment_id, invoice_id, society_id, amount_paise) values (v_payment, inv.id, s.society_id, v_take);
    update public.invoices
       set paid_paise = paid_paise + v_take,
           status = case when paid_paise + v_take >= total_paise then 'paid'::public.invoice_status else 'partially_paid'::public.invoice_status end
     where id = inv.id;
    v_left := v_left - v_take;
  end loop;

  -- Ledger: money arrived in the bank; it settles dues, and anything extra is held as advance.
  insert into public.ledger_entries (society_id, entry_group, account, unit_id, debit_paise, credit_paise, ref_type, ref_id, memo, created_by)
  values (s.society_id, v_group, 'bank', null, v_amount, 0, 'payment', v_payment, v_receipt, (select auth.uid()));
  if v_amount - v_left > 0 then
    insert into public.ledger_entries (society_id, entry_group, account, unit_id, debit_paise, credit_paise, ref_type, ref_id, memo, created_by)
    values (s.society_id, v_group, 'dues_receivable', s.unit_id, 0, v_amount - v_left, 'payment', v_payment, v_receipt, (select auth.uid()));
  end if;
  if v_left > 0 then
    insert into public.ledger_entries (society_id, entry_group, account, unit_id, debit_paise, credit_paise, ref_type, ref_id, memo, created_by)
    values (s.society_id, v_group, 'advance', s.unit_id, 0, v_left, 'payment', v_payment, v_receipt || ' (advance)', (select auth.uid()));
    update public.payments set advance_paise = v_left where id = v_payment;
  end if;

  update public.utr_submissions set status = 'confirmed', reviewed_by = (select auth.uid()), reviewed_at = now() where id = s.id;
  perform app.notify_profile(s.society_id, s.submitted_by, 'payment_confirmed',
    'Payment received · receipt ' || v_receipt, 'Thank you. Your payment has been confirmed.', '/dues/receipts/' || v_payment);
  return v_payment;
end
$$;

create function public.reject_utr(p_submission uuid, p_note text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare s public.utr_submissions%rowtype;
begin
  select * into s from public.utr_submissions where id = p_submission for update;
  if s.id is null or not app.has_permission(s.society_id, 'payments.confirm') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if s.status <> 'submitted' then raise exception 'not_pending' using errcode = 'P0001'; end if;
  if char_length(trim(coalesce(p_note, ''))) < 3 then raise exception 'reason_required' using errcode = 'P0001'; end if;
  update public.utr_submissions set status = 'rejected', reviewed_by = (select auth.uid()), reviewed_at = now(), review_note = left(trim(p_note), 300) where id = s.id;
  perform app.notify_profile(s.society_id, s.submitted_by, 'payment_rejected',
    'Payment not found: UTR ' || s.utr, left(trim(p_note), 300), coalesce('/dues/' || s.invoice_id, '/dues'));
end
$$;

-- ---------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------
-- Flats with money due, oldest due date first. Committee only.
create function public.defaulters(p_society uuid)
returns table (unit_id uuid, flat text, balance_paise bigint, oldest_due date, days_overdue int, open_invoices int)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (app.has_permission(p_society, 'billing.manage') or app.has_permission(p_society, 'payments.confirm')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
  with bal as (
    select le.unit_id, sum(case when le.account in ('dues_receivable', 'advance') then le.debit_paise - le.credit_paise else 0 end)::bigint as balance
    from public.ledger_entries le
    where le.society_id = p_society and le.unit_id is not null
    group by le.unit_id
  ), open_inv as (
    select i.unit_id, min(i.due_date) as oldest, count(*)::int as n
    from public.invoices i
    where i.society_id = p_society and i.status in ('issued', 'partially_paid')
    group by i.unit_id
  )
  select u.id, b.name || '-' || u.number, bal.balance, o.oldest,
         greatest(0, current_date - o.oldest)::int, coalesce(o.n, 0)
  from bal
  join public.units u on u.id = bal.unit_id
  join public.blocks b on b.id = u.block_id
  left join open_inv o on o.unit_id = u.id
  where bal.balance > 0
  order by o.oldest nulls last, bal.balance desc;
end
$$;

-- Money picture for a month (aggregates only, so every member can see it: transparency).
create function public.collection_summary(p_society uuid, p_period date)
returns table (billed_paise bigint, collected_paise bigint, outstanding_paise bigint, advance_paise bigint, collection_rate numeric)
language plpgsql stable security definer set search_path = ''
as $$
declare v_period date := date_trunc('month', p_period)::date;
begin
  if not app.is_member(p_society) then raise exception 'not_allowed' using errcode = '42501'; end if;
  return query
  with month_inv as (
    select coalesce(sum(total_paise), 0)::bigint as billed, coalesce(sum(paid_paise), 0)::bigint as paid
    from public.invoices where society_id = p_society and kind = 'maintenance' and period = v_period
  ), bal as (
    select
      coalesce(sum(case when account = 'dues_receivable' then debit_paise - credit_paise else 0 end), 0)::bigint as dues,
      coalesce(sum(case when account = 'advance' then credit_paise - debit_paise else 0 end), 0)::bigint as adv
    from public.ledger_entries where society_id = p_society
  )
  select m.billed, m.paid, bal.dues, bal.adv,
         case when m.billed > 0 then round(m.paid * 100.0 / m.billed, 1) else null end
  from month_inv m, bal;
end
$$;

-- ---------------------------------------------------------------------------
-- RLS and grants
-- ---------------------------------------------------------------------------
alter table public.payments enable row level security;
alter table public.payment_allocations enable row level security;
create policy payments_select on public.payments for select to authenticated using (app.can_view_money(society_id, unit_id));
create policy payment_allocations_select on public.payment_allocations for select to authenticated
  using (exists (select 1 from public.payments p where p.id = payment_id and app.can_view_money(p.society_id, p.unit_id)));
grant select on public.payments, public.payment_allocations to authenticated;
grant all on public.payments, public.payment_allocations to service_role;

revoke execute on function
  public.confirm_utr(uuid, bigint, text), public.reject_utr(uuid, text),
  public.defaulters(uuid), public.collection_summary(uuid, date)
from public, anon;
grant execute on function
  public.confirm_utr(uuid, bigint, text), public.reject_utr(uuid, text),
  public.defaulters(uuid), public.collection_summary(uuid, date)
to authenticated, service_role;
