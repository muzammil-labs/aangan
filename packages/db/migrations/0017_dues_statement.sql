-- 0017: the dues statement — arrears, open invoices and advance that always add up to the flat's balance.
-- Spec: docs/specs/payments.md §2.3 and §2.5, docs/board-review.md §13 (1.1).
--
-- Before this, opening-balance arrears lived only in the ledger (no invoice), and a payment was allocated to
-- invoices only: whatever was left became "advance" even while arrears were still owed. The balance was right,
-- but no list of lines explained it. Now a payment settles, in order:
--   1. the invoice the resident chose to pay (if any),
--   2. arrears (the oldest money owed),
--   3. other open invoices, oldest due date first,
--   4. anything left is advance.
-- Existing flats holding advance against open arrears are reclassified once (balance unchanged).

-- How much of a payment went to arrears (the rest is in payment_allocations and advance_paise).
alter table public.payments add column arrears_paise bigint not null default 0 check (arrears_paise >= 0);

-- ---------------------------------------------------------------------------
-- Arrears: money owed on the flat that isn't on any open invoice (opening balances carried over).
-- Dues receivable = arrears + what's left on open invoices, so this is exact by construction.
-- ---------------------------------------------------------------------------
create function app.unit_arrears(p_unit uuid) returns bigint
language sql stable security definer set search_path = ''
as $$
  select (select coalesce(sum(debit_paise - credit_paise), 0) from public.ledger_entries
           where unit_id = p_unit and account = 'dues_receivable')
       - (select coalesce(sum(total_paise - paid_paise), 0) from public.invoices
           where unit_id = p_unit and status in ('issued', 'partially_paid'))
$$;

-- Uses a flat's unused advance against its arrears; returns the amount applied.
create function app.apply_advance_to_arrears(p_unit uuid) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_society uuid;
  v_amount bigint;
begin
  select society_id into v_society from public.units where id = p_unit;
  v_amount := least(app.unit_advance(p_unit), app.unit_arrears(p_unit));
  if v_amount <= 0 then return 0; end if;
  perform app.post_pair(v_society, gen_random_uuid(), 'advance', p_unit, 'dues_receivable', p_unit,
                        v_amount, 'advance_applied', null, 'Advance applied to earlier dues');
  return v_amount;
end
$$;

-- Puts up to p_max of a payment on one open invoice; returns the amount taken.
create function app.allocate_to_invoice(p_payment uuid, p_invoice uuid, p_max bigint) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  inv public.invoices%rowtype;
  v_take bigint;
begin
  select * into inv from public.invoices where id = p_invoice and status in ('issued', 'partially_paid') for update;
  if inv.id is null or p_max <= 0 then return 0; end if;
  v_take := least(p_max, inv.total_paise - inv.paid_paise);
  insert into public.payment_allocations (payment_id, invoice_id, society_id, amount_paise)
  values (p_payment, inv.id, inv.society_id, v_take)
  on conflict (payment_id, invoice_id) do update set amount_paise = public.payment_allocations.amount_paise + excluded.amount_paise;
  update public.invoices
     set paid_paise = paid_paise + v_take,
         status = case when paid_paise + v_take >= total_paise then 'paid'::public.invoice_status else 'partially_paid'::public.invoice_status end
   where id = inv.id;
  return v_take;
end
$$;

-- Settles a just-recorded payment (see the order at the top) and writes its balanced ledger group.
create function app.settle_payment(p_payment uuid, p_invoice uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  p public.payments%rowtype;
  inv record;
  v_left bigint;
  v_arrears bigint;
  v_group uuid := gen_random_uuid();
begin
  select * into p from public.payments where id = p_payment for update;
  -- Lock the flat's open invoices first: arrears are worked out from them.
  -- Measured before any allocation: allocating raises paid_paise before this payment's ledger rows exist.
  perform 1 from public.invoices where unit_id = p.unit_id and status in ('issued', 'partially_paid') for update;
  v_arrears := greatest(app.unit_arrears(p.unit_id), 0);
  v_left := p.amount_paise;

  if p_invoice is not null then
    v_left := v_left - app.allocate_to_invoice(p.id, p_invoice, v_left);
  end if;
  v_arrears := least(v_left, v_arrears);
  v_left := v_left - v_arrears;
  for inv in
    select id from public.invoices
    where unit_id = p.unit_id and status in ('issued', 'partially_paid')
    order by due_date, issued_at
  loop
    exit when v_left = 0;
    v_left := v_left - app.allocate_to_invoice(p.id, inv.id, v_left);
  end loop;

  -- Money arrived in the bank; it settles dues (invoices and arrears), and anything extra is held as advance.
  insert into public.ledger_entries (society_id, entry_group, account, unit_id, debit_paise, credit_paise, ref_type, ref_id, memo, created_by)
  values (p.society_id, v_group, 'bank', null, p.amount_paise, 0, 'payment', p.id, p.receipt_number, p.confirmed_by);
  if p.amount_paise - v_left > 0 then
    insert into public.ledger_entries (society_id, entry_group, account, unit_id, debit_paise, credit_paise, ref_type, ref_id, memo, created_by)
    values (p.society_id, v_group, 'dues_receivable', p.unit_id, 0, p.amount_paise - v_left, 'payment', p.id, p.receipt_number, p.confirmed_by);
  end if;
  if v_left > 0 then
    insert into public.ledger_entries (society_id, entry_group, account, unit_id, debit_paise, credit_paise, ref_type, ref_id, memo, created_by)
    values (p.society_id, v_group, 'advance', p.unit_id, 0, v_left, 'payment', p.id, p.receipt_number || ' (advance)', p.confirmed_by);
  end if;
  update public.payments set advance_paise = v_left, arrears_paise = v_arrears where id = p.id;
end
$$;

-- ---------------------------------------------------------------------------
-- Confirming payments now goes through settle_payment (same signatures, same checks and notices as 0005/0008).
-- ---------------------------------------------------------------------------
create or replace function public.confirm_utr(p_submission uuid, p_amount_paise bigint default null, p_note text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  s public.utr_submissions%rowtype;
  v_amount bigint;
  v_payment uuid;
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
  perform app.settle_payment(v_payment, s.invoice_id);

  update public.utr_submissions set status = 'confirmed', reviewed_by = (select auth.uid()), reviewed_at = now() where id = s.id;
  perform app.notify_profile(s.society_id, s.submitted_by, 'payment_confirmed',
    'Payment received · receipt ' || v_receipt, 'Thank you. Your payment has been confirmed.', '/dues/receipts/' || v_payment);
  return v_payment;
end
$$;

create or replace function public.decide_offline_payment(p_id uuid, p_approve boolean, p_note text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  o public.offline_payments%rowtype;
  v_payment uuid;
  v_receipt text;
  v_uid uuid := (select auth.uid());
  m record;
begin
  select * into o from public.offline_payments where id = p_id for update;
  if o.id is null or not (app.has_permission(o.society_id, 'payments.confirm') or app.has_permission(o.society_id, 'payments.approve')
                          or app.has_permission(o.society_id, 'billing.manage')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if o.recorded_by = v_uid then raise exception 'own_entry' using errcode = 'P0001'; end if;
  if o.status <> 'pending' then raise exception 'already_decided' using errcode = 'P0001'; end if;

  if not p_approve then
    update public.offline_payments set status = 'rejected', decided_by = v_uid, decided_at = now(), decision_note = nullif(left(trim(p_note), 300), '') where id = o.id;
    return null;
  end if;

  v_receipt := 'RCPT-' || lpad(app.next_number(o.society_id, 'receipt')::text, 6, '0');
  insert into public.payments (society_id, unit_id, method, amount_paise, received_on, receipt_number, confirmed_by, note)
  values (o.society_id, o.unit_id, o.method, o.amount_paise, o.received_on, v_receipt, v_uid,
          nullif(trim(concat_ws(' · ', nullif(trim(o.reference), ''), nullif(trim(o.note), ''))), ''))
  returning id into v_payment;
  perform app.settle_payment(v_payment, null);

  update public.offline_payments
     set status = 'confirmed', decided_by = v_uid, decided_at = now(), decision_note = nullif(left(trim(p_note), 300), ''), payment_id = v_payment
   where id = o.id;

  -- Everyone in the flat sees the receipt in their inbox.
  for m in select distinct profile_id from public.memberships where unit_id = o.unit_id and status = 'active' loop
    perform app.notify_profile(o.society_id, m.profile_id, 'payment_confirmed',
      'Payment received · receipt ' || v_receipt, 'Your ' || o.method::text || ' payment has been recorded. Thank you.', '/dues/receipts/' || v_payment);
  end loop;
  return v_payment;
end
$$;

-- Arrears signed off after a flat already holds advance: use the advance on them straight away.
create or replace function app.post_opening_balance() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.signed_off_at is not null and old.signed_off_at is null and new.posted_at is null and new.amount_paise <> 0 then
    if new.amount_paise > 0 then
      perform app.post_pair(new.society_id, gen_random_uuid(), 'dues_receivable', new.unit_id, 'opening_equity', null,
                            new.amount_paise, 'opening_balance', new.id, 'Opening balance (dues)');
      perform app.apply_advance_to_arrears(new.unit_id);
    else
      perform app.post_pair(new.society_id, gen_random_uuid(), 'opening_equity', null, 'advance', new.unit_id,
                            -new.amount_paise, 'opening_balance', new.id, 'Opening balance (advance)');
    end if;
    new.posted_at := now();
  end if;
  return new;
end
$$;

-- ---------------------------------------------------------------------------
-- UTR submissions: against one invoice (as before) or against the whole statement (no invoice)
-- ---------------------------------------------------------------------------
create function app.record_utr(p_unit uuid, p_invoice uuid, p_utr text, p_amount_paise bigint, p_paid_on date)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  u record;
  v_id uuid;
  v_utr text := regexp_replace(coalesce(p_utr, ''), '\s', '', 'g');
  v_ref text;
begin
  select un.id, un.society_id, coalesce(b.name || '-', '') || un.number as flat into u
  from public.units un left join public.blocks b on b.id = un.block_id where un.id = p_unit;
  if u.id is null or u.id not in (select app.my_units(u.society_id)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_utr !~ '^[0-9]{12}$' then raise exception 'invalid_utr' using errcode = 'P0001'; end if;
  if p_amount_paise is null or p_amount_paise < 100 or p_amount_paise > 10000000000 then raise exception 'invalid_amount' using errcode = 'P0001'; end if;
  if p_paid_on is null or p_paid_on > current_date + 1 or p_paid_on < current_date - 120 then
    raise exception 'invalid_date' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.utr_submissions where society_id = u.society_id and utr = v_utr) then
    raise exception 'duplicate_utr' using errcode = '23505';
  end if;

  insert into public.utr_submissions (society_id, unit_id, invoice_id, submitted_by, utr, amount_paise, paid_on)
  values (u.society_id, u.id, p_invoice, (select auth.uid()), v_utr, p_amount_paise, p_paid_on)
  returning id into v_id;

  v_ref := coalesce((select number from public.invoices where id = p_invoice), 'Flat ' || u.flat);
  perform app.notify_permission(u.society_id, 'payments.confirm', (select auth.uid()), 'payment_submitted',
    'Payment to confirm: ' || v_ref, 'UTR ' || v_utr || ' · ₹' || to_char(p_amount_paise / 100.0, 'FM99,99,99,990.00'),
    '/committee/payments');
  return v_id;
end
$$;

create or replace function public.submit_utr(p_invoice uuid, p_utr text, p_amount_paise bigint, p_paid_on date)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_unit uuid;
begin
  select unit_id into v_unit from public.invoices where id = p_invoice;
  if v_unit is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  return app.record_utr(v_unit, p_invoice, p_utr, p_amount_paise, p_paid_on);
end
$$;

-- "Pay ₹5,750": one UPI payment for everything on the statement.
create function public.submit_flat_utr(p_unit uuid, p_utr text, p_amount_paise bigint, p_paid_on date)
returns uuid
language sql security definer set search_path = ''
as $$
  select app.record_utr(p_unit, null, p_utr, p_amount_paise, p_paid_on)
$$;

-- ---------------------------------------------------------------------------
-- The statement: one read for the Dues screen. balance_paise = arrears_paise + Σ open_invoices.open_paise
-- − advance_paise, always (it is the same ledger sum as unit_balance, split into the lines that make it up).
-- ---------------------------------------------------------------------------
create function public.dues_statement(p_unit uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  u record;
  v_dues bigint;
  v_adv bigint;
  v_open bigint;
begin
  select un.id, un.society_id, un.number, un.area_sqft, b.name as block into u
  from public.units un left join public.blocks b on b.id = un.block_id where un.id = p_unit;
  if u.id is null or not app.can_view_money(u.society_id, u.id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select coalesce(sum(case when account = 'dues_receivable' then debit_paise - credit_paise else 0 end), 0),
         coalesce(sum(case when account = 'advance' then credit_paise - debit_paise else 0 end), 0)
    into v_dues, v_adv
  from public.ledger_entries where unit_id = p_unit;
  select coalesce(sum(total_paise - paid_paise), 0) into v_open
  from public.invoices where unit_id = p_unit and status in ('issued', 'partially_paid');

  return jsonb_build_object(
    'unit_id', u.id,
    'block', u.block,
    'number', u.number,
    'area_sqft', u.area_sqft,
    'today', (now() at time zone 'Asia/Kolkata')::date,
    'balance_paise', v_dues - v_adv,
    'arrears_paise', v_dues - v_open,
    'arrears_as_of', (select as_of from public.opening_balances where unit_id = p_unit and posted_at is not null and amount_paise > 0),
    'advance_paise', v_adv,
    'open_invoices', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', i.id, 'number', i.number, 'kind', i.kind, 'period', i.period, 'due_date', i.due_date,
               'total_paise', i.total_paise, 'paid_paise', i.paid_paise, 'open_paise', i.total_paise - i.paid_paise,
               'label', (select string_agg(l.description, ' + ' order by l.id) from public.invoice_lines l where l.invoice_id = i.id))
             order by i.due_date, i.issued_at), '[]'::jsonb)
      from public.invoices i where i.unit_id = p_unit and i.status in ('issued', 'partially_paid')),
    'paid_invoices', (
      select coalesce(jsonb_agg(x order by x->>'due_date' desc), '[]'::jsonb) from (
        select jsonb_build_object('id', i.id, 'number', i.number, 'kind', i.kind, 'period', i.period, 'due_date', i.due_date,
                                  'total_paise', i.total_paise) as x
        from public.invoices i where i.unit_id = p_unit and i.status = 'paid'
        order by i.due_date desc limit 12) t),
    'payments', (
      select coalesce(jsonb_agg(x order by x->>'received_on' desc), '[]'::jsonb) from (
        select jsonb_build_object('id', p.id, 'receipt_number', p.receipt_number, 'method', p.method,
                                  'amount_paise', p.amount_paise, 'received_on', p.received_on) as x
        from public.payments p where p.unit_id = p_unit
        order by p.received_on desc, p.confirmed_at desc limit 12) t),
    'pending', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'utr', s.utr, 'amount_paise', s.amount_paise,
                                                   'paid_on', s.paid_on, 'invoice_id', s.invoice_id) order by s.created_at), '[]'::jsonb)
      from public.utr_submissions s where s.unit_id = p_unit and s.status = 'submitted'),
    'rules', (
      select coalesce(jsonb_agg(jsonb_build_object('name', r.name, 'method', r.method, 'amount_paise', r.amount_paise, 'due_day', r.due_day)
                                order by r.created_at), '[]'::jsonb)
      from public.billing_rules r where r.society_id = u.society_id and r.active)
  );
end
$$;

-- Statements for every flat the signed-in person belongs to in a society (usually one).
create function public.my_dues(p_society uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(public.dues_statement(un.id) order by b.name, un.number), '[]'::jsonb)
  from public.units un left join public.blocks b on b.id = un.block_id
  where un.id in (select app.my_units(p_society))
$$;

-- ---------------------------------------------------------------------------
-- One-time: flats that hold advance while arrears are still open (payments confirmed before this migration).
-- ---------------------------------------------------------------------------
do $$
declare r record;
begin
  for r in select distinct unit_id from public.ledger_entries where account = 'advance' and unit_id is not null loop
    perform app.apply_advance_to_arrears(r.unit_id);
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function
  public.submit_flat_utr(uuid, text, bigint, date), public.dues_statement(uuid), public.my_dues(uuid)
from public, anon;
grant execute on function
  public.submit_flat_utr(uuid, text, bigint, date), public.dues_statement(uuid), public.my_dues(uuid)
to authenticated, service_role;
revoke execute on function
  app.unit_arrears(uuid), app.apply_advance_to_arrears(uuid), app.allocate_to_invoice(uuid, uuid, bigint),
  app.settle_payment(uuid, uuid), app.record_utr(uuid, uuid, text, bigint, date)
from public, anon, authenticated;
