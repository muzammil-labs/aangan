-- 0004: billing — rules, invoices, double-entry ledger, opening-balance posting, UTR submissions.
-- Spec: docs/one-week-build.md (day 4), docs/specs/payments.md §2, docs/specs/database.md §2.4–2.5, ADR 0004.
-- Money is integer paise. Ledger rows and issued invoices are never edited; every change is a new
-- balanced entry group, written only by the SECURITY DEFINER functions below.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.billing_method as enum ('flat', 'per_sqft');
create type public.ledger_account as enum ('dues_receivable', 'advance', 'bank', 'maintenance_income', 'other_income', 'opening_equity');
create type public.invoice_status as enum ('issued', 'partially_paid', 'paid', 'void');
create type public.invoice_kind as enum ('maintenance', 'one_off');
create type public.utr_status as enum ('submitted', 'confirmed', 'rejected');

-- ---------------------------------------------------------------------------
-- Billing rules: what each flat pays per month (several rules add up, e.g. maintenance + sinking fund)
-- ---------------------------------------------------------------------------
create table public.billing_rules (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  name text not null check (char_length(name) between 2 and 80),
  method public.billing_method not null,
  amount_paise bigint not null check (amount_paise between 1 and 10000000),  -- flat: per flat; per_sqft: per sq ft
  due_day smallint not null default 10 check (due_day between 1 and 28),
  active boolean not null default true,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index billing_rules_society_idx on public.billing_rules (society_id) where active;
create index billing_rules_created_by_idx on public.billing_rules (created_by);
create trigger billing_rules_updated_at before update on public.billing_rules for each row execute function app.set_updated_at();
create trigger billing_rules_audit after insert or update or delete on public.billing_rules for each row execute function app.audit_row();

-- ---------------------------------------------------------------------------
-- Invoices (immutable once issued; paid_paise/status move only through payment functions)
-- ---------------------------------------------------------------------------
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  unit_id uuid not null references public.units (id) on delete restrict,
  number text not null,
  kind public.invoice_kind not null default 'maintenance',
  period date,                                     -- first day of the billed month (maintenance)
  issued_at timestamptz not null default now(),
  due_date date not null,
  total_paise bigint not null check (total_paise > 0),
  paid_paise bigint not null default 0 check (paid_paise >= 0),
  status public.invoice_status not null default 'issued',
  created_by uuid references public.profiles (id),
  unique (society_id, number),
  check (paid_paise <= total_paise),
  check ((kind = 'maintenance') = (period is not null))
);
create unique index invoices_one_per_month on public.invoices (unit_id, period) where kind = 'maintenance';
create index invoices_society_idx on public.invoices (society_id, status, due_date);
create index invoices_unit_idx on public.invoices (unit_id, issued_at desc);
create index invoices_created_by_idx on public.invoices (created_by);

create table public.invoice_lines (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  description text not null check (char_length(description) between 1 and 200),
  amount_paise bigint not null check (amount_paise > 0)
);
create index invoice_lines_invoice_idx on public.invoice_lines (invoice_id);
create index invoice_lines_society_idx on public.invoice_lines (society_id);

-- ---------------------------------------------------------------------------
-- Double-entry ledger
-- ---------------------------------------------------------------------------
create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  entry_group uuid not null,
  account public.ledger_account not null,
  unit_id uuid references public.units (id) on delete restrict,
  debit_paise bigint not null default 0 check (debit_paise >= 0),
  credit_paise bigint not null default 0 check (credit_paise >= 0),
  ref_type text not null check (ref_type in ('opening_balance', 'invoice', 'payment', 'advance_applied', 'adjustment')),
  ref_id uuid,
  memo text check (char_length(memo) <= 200),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  check ((debit_paise = 0) <> (credit_paise = 0))
);
create index ledger_entries_society_idx on public.ledger_entries (society_id, created_at);
create index ledger_entries_unit_idx on public.ledger_entries (unit_id, account);
create index ledger_entries_group_idx on public.ledger_entries (entry_group);
create index ledger_entries_ref_idx on public.ledger_entries (ref_type, ref_id);
create index ledger_entries_created_by_idx on public.ledger_entries (created_by);

-- Every entry group must balance (checked at commit, so a group can be written row by row).
create function app.check_ledger_balanced() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare d bigint; c bigint;
begin
  select coalesce(sum(debit_paise), 0), coalesce(sum(credit_paise), 0) into d, c
  from public.ledger_entries where entry_group = new.entry_group;
  if d <> c then
    raise exception 'ledger entry group % is unbalanced (debits %, credits %)', new.entry_group, d, c using errcode = '23514';
  end if;
  return null;
end
$$;
create constraint trigger ledger_entries_balanced after insert on public.ledger_entries
  deferrable initially deferred for each row execute function app.check_ledger_balanced();

-- The ledger is append-only for everyone, including service code.
create function app.ledger_immutable() returns trigger
language plpgsql
as $$
begin
  raise exception 'ledger entries can''t be changed or deleted; post an adjustment instead' using errcode = '42501';
end
$$;
create trigger ledger_entries_immutable before update or delete on public.ledger_entries for each row execute function app.ledger_immutable();

-- Writes one balanced pair: debit one account, credit another.
create function app.post_pair(p_society uuid, p_group uuid, p_debit public.ledger_account, p_debit_unit uuid,
                              p_credit public.ledger_account, p_credit_unit uuid, p_amount bigint,
                              p_ref_type text, p_ref_id uuid, p_memo text)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.ledger_entries (society_id, entry_group, account, unit_id, debit_paise, credit_paise, ref_type, ref_id, memo, created_by)
  values (p_society, p_group, p_debit, p_debit_unit, p_amount, 0, p_ref_type, p_ref_id, p_memo, (select auth.uid())),
         (p_society, p_group, p_credit, p_credit_unit, 0, p_amount, p_ref_type, p_ref_id, p_memo, (select auth.uid()))
$$;

-- What a flat owes right now: dues receivable minus unused advance (negative = credit in hand).
create function public.unit_balance(p_unit uuid) returns bigint
language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(case when account = 'dues_receivable' then debit_paise - credit_paise
                           when account = 'advance' then debit_paise - credit_paise else 0 end), 0)::bigint
  from public.ledger_entries
  where unit_id = p_unit
    and (
      unit_id in (select app.my_units(society_id))
      or app.has_permission(society_id, 'billing.manage')
      or app.has_permission(society_id, 'payments.confirm')
    )
$$;

-- Unused advance on a flat (credit balance on the advance account), in paise.
create function app.unit_advance(p_unit uuid) returns bigint
language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(credit_paise - debit_paise), 0)::bigint from public.ledger_entries where unit_id = p_unit and account = 'advance'
$$;

-- Uses a flat's unused advance against an invoice; returns the amount applied.
create function app.apply_advance(p_invoice uuid) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  inv public.invoices%rowtype;
  v_amount bigint;
begin
  select * into inv from public.invoices where id = p_invoice for update;
  v_amount := least(app.unit_advance(inv.unit_id), inv.total_paise - inv.paid_paise);
  if v_amount <= 0 then return 0; end if;
  perform app.post_pair(inv.society_id, gen_random_uuid(), 'advance', inv.unit_id, 'dues_receivable', inv.unit_id,
                        v_amount, 'advance_applied', inv.id, 'Advance applied to ' || inv.number);
  update public.invoices
     set paid_paise = paid_paise + v_amount,
         status = case when paid_paise + v_amount >= total_paise then 'paid'::public.invoice_status else 'partially_paid'::public.invoice_status end
   where id = inv.id;
  return v_amount;
end
$$;

-- ---------------------------------------------------------------------------
-- Opening balances reach the ledger the moment the treasurer signs them off
-- ---------------------------------------------------------------------------
alter table public.opening_balances add column posted_at timestamptz;

create function app.post_opening_balance() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.signed_off_at is not null and old.signed_off_at is null and new.posted_at is null and new.amount_paise <> 0 then
    if new.amount_paise > 0 then
      perform app.post_pair(new.society_id, gen_random_uuid(), 'dues_receivable', new.unit_id, 'opening_equity', null,
                            new.amount_paise, 'opening_balance', new.id, 'Opening balance (dues)');
    else
      perform app.post_pair(new.society_id, gen_random_uuid(), 'opening_equity', null, 'advance', new.unit_id,
                            -new.amount_paise, 'opening_balance', new.id, 'Opening balance (advance)');
    end if;
    new.posted_at := now();
  end if;
  return new;
end
$$;
-- Runs before the day-2 lock trigger only matters for already-signed rows; sign-off itself is allowed.
create trigger opening_balances_post before update on public.opening_balances for each row execute function app.post_opening_balance();

-- ---------------------------------------------------------------------------
-- Invoice runs and one-off charges
-- ---------------------------------------------------------------------------
create function app.issue_invoice(p_society uuid, p_unit uuid, p_kind public.invoice_kind, p_period date,
                                  p_due date, p_lines jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_total bigint;
  v_number text;
  l jsonb;
begin
  select sum((x->>'amount_paise')::bigint) into v_total from jsonb_array_elements(p_lines) x;
  v_number := 'INV-' || lpad(app.next_number(p_society, 'invoice')::text, 6, '0');
  insert into public.invoices (society_id, unit_id, number, kind, period, due_date, total_paise, created_by)
  values (p_society, p_unit, v_number, p_kind, p_period, p_due, v_total, (select auth.uid()))
  returning id into v_id;
  for l in select * from jsonb_array_elements(p_lines) loop
    insert into public.invoice_lines (society_id, invoice_id, description, amount_paise)
    values (p_society, v_id, l->>'description', (l->>'amount_paise')::bigint);
  end loop;
  perform app.post_pair(p_society, gen_random_uuid(), 'dues_receivable', p_unit,
                        case when p_kind = 'maintenance' then 'maintenance_income'::public.ledger_account else 'other_income'::public.ledger_account end,
                        null, v_total, 'invoice', v_id, v_number);
  perform app.apply_advance(v_id);
  return v_id;
end
$$;

-- Monthly maintenance for every flat. Safe to run twice: a flat already billed for the month is skipped.
create function public.run_invoices(p_society uuid, p_period date)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_period date := date_trunc('month', p_period)::date;
  v_due_day smallint;
  u record;
  r record;
  v_lines jsonb;
  v_missing_area boolean;
  n_created int := 0; n_existing int := 0; n_no_area int := 0; v_total bigint := 0; v_amount bigint;
begin
  if not app.has_permission(p_society, 'billing.manage') then raise exception 'not_allowed' using errcode = '42501'; end if;
  if not exists (select 1 from public.billing_rules where society_id = p_society and active) then
    raise exception 'no_rules' using errcode = 'P0001';
  end if;
  select min(due_day) into v_due_day from public.billing_rules where society_id = p_society and active;

  for u in select id, area_sqft from public.units where society_id = p_society order by id loop
    if exists (select 1 from public.invoices where unit_id = u.id and period = v_period and kind = 'maintenance') then
      n_existing := n_existing + 1;
      continue;
    end if;
    v_lines := '[]'::jsonb;
    v_missing_area := false;
    for r in select * from public.billing_rules where society_id = p_society and active order by created_at loop
      if r.method = 'per_sqft' then
        if u.area_sqft is null then v_missing_area := true; continue; end if;
        v_amount := r.amount_paise * u.area_sqft;
      else
        v_amount := r.amount_paise;
      end if;
      v_lines := v_lines || jsonb_build_object('description', r.name || ' · ' || to_char(v_period, 'Mon YYYY'), 'amount_paise', v_amount);
    end loop;
    if v_missing_area then n_no_area := n_no_area + 1; continue; end if;
    if jsonb_array_length(v_lines) = 0 then continue; end if;
    perform app.issue_invoice(p_society, u.id, 'maintenance', v_period, v_period + (v_due_day - 1), v_lines);
    n_created := n_created + 1;
    select v_total + sum((x->>'amount_paise')::bigint) into v_total from jsonb_array_elements(v_lines) x;
  end loop;

  return jsonb_build_object('created', n_created, 'already_billed', n_existing, 'missing_area', n_no_area, 'total_paise', v_total);
end
$$;

-- A one-off charge on one flat (e.g. "Painting contribution").
create function public.add_charge(p_unit uuid, p_description text, p_amount_paise bigint, p_due date)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_society uuid;
begin
  select society_id into v_society from public.units where id = p_unit;
  if v_society is null or not app.has_permission(v_society, 'billing.manage') then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > 10000000000 then raise exception 'invalid_amount' using errcode = 'P0001'; end if;
  if char_length(coalesce(trim(p_description), '')) not between 2 and 200 then raise exception 'invalid_description' using errcode = 'P0001'; end if;
  return app.issue_invoice(v_society, p_unit, 'one_off', null, coalesce(p_due, current_date + 14),
                           jsonb_build_array(jsonb_build_object('description', trim(p_description), 'amount_paise', p_amount_paise)));
end
$$;

-- ---------------------------------------------------------------------------
-- UTR submissions: a resident says "I paid by UPI, here's the reference"; the treasurer confirms (day 5)
-- ---------------------------------------------------------------------------
create table public.utr_submissions (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  unit_id uuid not null references public.units (id) on delete restrict,
  invoice_id uuid references public.invoices (id) on delete restrict,
  submitted_by uuid not null references public.profiles (id),
  utr text not null check (utr ~ '^[0-9]{12}$'),
  amount_paise bigint not null check (amount_paise between 100 and 10000000000),
  paid_on date not null,
  status public.utr_status not null default 'submitted',
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  review_note text check (char_length(review_note) <= 300),
  created_at timestamptz not null default now(),
  unique (society_id, utr)
);
create index utr_submissions_queue_idx on public.utr_submissions (society_id, status, created_at);
create index utr_submissions_unit_idx on public.utr_submissions (unit_id);
create index utr_submissions_invoice_idx on public.utr_submissions (invoice_id);
create index utr_submissions_submitted_by_idx on public.utr_submissions (submitted_by);
create index utr_submissions_reviewed_by_idx on public.utr_submissions (reviewed_by);

create function public.submit_utr(p_invoice uuid, p_utr text, p_amount_paise bigint, p_paid_on date)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  inv public.invoices%rowtype;
  v_id uuid;
  v_utr text := regexp_replace(coalesce(p_utr, ''), '\s', '', 'g');
begin
  select * into inv from public.invoices where id = p_invoice;
  if inv.id is null or inv.unit_id not in (select app.my_units(inv.society_id)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_utr !~ '^[0-9]{12}$' then raise exception 'invalid_utr' using errcode = 'P0001'; end if;
  if p_amount_paise is null or p_amount_paise < 100 then raise exception 'invalid_amount' using errcode = 'P0001'; end if;
  if p_paid_on is null or p_paid_on > current_date + 1 or p_paid_on < current_date - 120 then
    raise exception 'invalid_date' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.utr_submissions where society_id = inv.society_id and utr = v_utr) then
    raise exception 'duplicate_utr' using errcode = '23505';
  end if;

  insert into public.utr_submissions (society_id, unit_id, invoice_id, submitted_by, utr, amount_paise, paid_on)
  values (inv.society_id, inv.unit_id, inv.id, (select auth.uid()), v_utr, p_amount_paise, p_paid_on)
  returning id into v_id;

  perform app.notify_permission(inv.society_id, 'payments.confirm', (select auth.uid()), 'payment_submitted',
    'Payment to confirm: ' || inv.number, 'UTR ' || v_utr || ' · ₹' || to_char(p_amount_paise / 100.0, 'FM99,99,99,990.00'),
    '/committee/payments');
  return v_id;
end
$$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.billing_rules enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_lines enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.utr_submissions enable row level security;

create function app.can_view_money(p_society uuid, p_unit uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select (p_unit is not null and p_unit in (select app.my_units(p_society)))
      or app.has_permission(p_society, 'billing.manage')
      or app.has_permission(p_society, 'payments.confirm')
      or app.has_permission(p_society, 'audit.view')
$$;

-- Members see the rules (transparency); only billing managers change them.
create policy billing_rules_select on public.billing_rules for select to authenticated using (app.is_member(society_id));
create policy billing_rules_write on public.billing_rules for all to authenticated
  using (app.has_permission(society_id, 'billing.manage'))
  with check (app.has_permission(society_id, 'billing.manage'));

create policy invoices_select on public.invoices for select to authenticated using (app.can_view_money(society_id, unit_id));
create policy invoice_lines_select on public.invoice_lines for select to authenticated
  using (exists (select 1 from public.invoices i where i.id = invoice_id and app.can_view_money(i.society_id, i.unit_id)));
create policy ledger_select on public.ledger_entries for select to authenticated using (app.can_view_money(society_id, unit_id));
create policy utr_select on public.utr_submissions for select to authenticated
  using (submitted_by = (select auth.uid()) or app.can_view_money(society_id, unit_id));

grant select, insert, update, delete on public.billing_rules to authenticated, service_role;
grant select on public.invoices, public.invoice_lines, public.ledger_entries, public.utr_submissions to authenticated;
grant all on public.invoices, public.invoice_lines, public.utr_submissions to service_role;
grant select, insert on public.ledger_entries to service_role;

revoke execute on function
  public.run_invoices(uuid, date), public.add_charge(uuid, text, bigint, date),
  public.submit_utr(uuid, text, bigint, date), public.unit_balance(uuid)
from public, anon;
grant execute on function
  public.run_invoices(uuid, date), public.add_charge(uuid, text, bigint, date),
  public.submit_utr(uuid, text, bigint, date), public.unit_balance(uuid)
to authenticated, service_role;
revoke execute on function
  app.post_pair(uuid, uuid, public.ledger_account, uuid, public.ledger_account, uuid, bigint, text, uuid, text),
  app.issue_invoice(uuid, uuid, public.invoice_kind, date, date, jsonb), app.apply_advance(uuid), app.unit_advance(uuid)
from public, anon, authenticated;
