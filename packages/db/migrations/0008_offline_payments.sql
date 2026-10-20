-- 0008: cash, cheque and bank-transfer payments recorded by the committee, with a second approver.
-- One committee member records what was received for a flat; a DIFFERENT member confirms it. Only on confirmation does the
-- money post: receipt, invoice allocation (oldest first) and balanced ledger entries, exactly like a confirmed UPI payment.

create table public.offline_payments (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  unit_id uuid not null references public.units (id) on delete restrict,
  method public.payment_method not null check (method in ('cash', 'cheque', 'bank_transfer')),
  amount_paise bigint not null check (amount_paise > 0 and amount_paise <= 10000000000),
  received_on date not null,
  reference text check (char_length(reference) <= 60),
  note text check (char_length(note) <= 300),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
  recorded_by uuid not null references public.profiles (id),
  recorded_at timestamptz not null default now(),
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text check (char_length(decision_note) <= 300),
  payment_id uuid unique references public.payments (id) on delete restrict,
  check ((status = 'pending') = (decided_by is null)),
  check (decided_by is null or decided_by <> recorded_by),
  check ((status = 'confirmed') = (payment_id is not null))
);
create index offline_payments_society_idx on public.offline_payments (society_id, recorded_at desc);
create index offline_payments_unit_idx on public.offline_payments (unit_id);
create index offline_payments_recorded_by_idx on public.offline_payments (recorded_by);
create index offline_payments_decided_by_idx on public.offline_payments (decided_by);
create trigger offline_payments_audit after insert or update on public.offline_payments for each row execute function app.audit_row();

alter table public.offline_payments enable row level security;

create policy offline_payments_select on public.offline_payments for select to authenticated
  using (
    app.has_permission(society_id, 'payments.confirm')
    or app.has_permission(society_id, 'payments.approve')
    or app.has_permission(society_id, 'billing.manage')
  );
create policy offline_payments_insert on public.offline_payments for insert to authenticated
  with check (
    (app.has_permission(society_id, 'payments.confirm') or app.has_permission(society_id, 'billing.manage'))
    and recorded_by = (select auth.uid())
    and status = 'pending' and decided_by is null and payment_id is null
    and exists (select 1 from public.units u where u.id = unit_id and u.society_id = offline_payments.society_id)
  );
-- No update/delete policies: decisions go through decide_offline_payment.

-- Confirm or reject an offline payment recorded by someone else. Returns the new payment's id on confirmation.
create function public.decide_offline_payment(p_id uuid, p_approve boolean, p_note text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  o public.offline_payments%rowtype;
  inv record;
  v_left bigint;
  v_take bigint;
  v_payment uuid;
  v_group uuid := gen_random_uuid();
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

  v_left := o.amount_paise;
  for inv in
    select id, total_paise - paid_paise as open from public.invoices
    where unit_id = o.unit_id and status in ('issued', 'partially_paid')
    order by due_date, issued_at
    for update
  loop
    exit when v_left = 0;
    v_take := least(v_left, inv.open);
    insert into public.payment_allocations (payment_id, invoice_id, society_id, amount_paise) values (v_payment, inv.id, o.society_id, v_take);
    update public.invoices
       set paid_paise = paid_paise + v_take,
           status = case when paid_paise + v_take >= total_paise then 'paid'::public.invoice_status else 'partially_paid'::public.invoice_status end
     where id = inv.id;
    v_left := v_left - v_take;
  end loop;

  insert into public.ledger_entries (society_id, entry_group, account, unit_id, debit_paise, credit_paise, ref_type, ref_id, memo, created_by)
  values (o.society_id, v_group, 'bank', null, o.amount_paise, 0, 'payment', v_payment, v_receipt, v_uid);
  if o.amount_paise - v_left > 0 then
    insert into public.ledger_entries (society_id, entry_group, account, unit_id, debit_paise, credit_paise, ref_type, ref_id, memo, created_by)
    values (o.society_id, v_group, 'dues_receivable', o.unit_id, 0, o.amount_paise - v_left, 'payment', v_payment, v_receipt, v_uid);
  end if;
  if v_left > 0 then
    insert into public.ledger_entries (society_id, entry_group, account, unit_id, debit_paise, credit_paise, ref_type, ref_id, memo, created_by)
    values (o.society_id, v_group, 'advance', o.unit_id, 0, v_left, 'payment', v_payment, v_receipt || ' (advance)', v_uid);
    update public.payments set advance_paise = v_left where id = v_payment;
  end if;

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

grant select, insert on public.offline_payments to authenticated;
grant all on public.offline_payments to service_role;
revoke execute on function public.decide_offline_payment(uuid, boolean, text) from public, anon;
grant execute on function public.decide_offline_payment(uuid, boolean, text) to authenticated, service_role;
