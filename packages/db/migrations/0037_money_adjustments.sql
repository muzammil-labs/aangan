-- 0037: correcting a flat's balance, with a second person (next-steps plan E7).
-- A wrong opening balance or a missed charge is fixed by a new, dated entry with a reason, never by editing an old one
-- (the ledger refuses edits). One committee member who manages billing records the correction; a DIFFERENT member
-- approves it, and only then does it post: a balanced ledger group with ref_type 'adjustment'. Invoices are never
-- touched, so the money invariants (0033) keep holding.
--   charge  the flat owes more: dues receivable up (as arrears), and any advance the flat holds is used on it.
--   credit  the flat owes less: arrears go down first; whatever is left is held as advance for the next invoices.
-- The flat's members are told, with the reason, in their own language (inbox_items.msg).

create table public.money_adjustments (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  unit_id uuid not null references public.units (id) on delete restrict,
  direction text not null check (direction in ('charge', 'credit')),
  amount_paise bigint not null check (amount_paise > 0 and amount_paise <= 10000000000),
  reason text not null check (char_length(trim(reason)) between 3 and 200),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  recorded_by uuid not null references public.profiles (id),
  recorded_at timestamptz not null default now(),
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text check (char_length(decision_note) <= 300),
  entry_group uuid unique,
  check ((status = 'pending') = (decided_by is null)),
  check (decided_by is null or decided_by <> recorded_by),
  check ((status = 'approved') = (entry_group is not null))
);
create index money_adjustments_society_idx on public.money_adjustments (society_id, recorded_at desc);
create index money_adjustments_unit_idx on public.money_adjustments (unit_id);
create index money_adjustments_recorded_by_idx on public.money_adjustments (recorded_by);
create index money_adjustments_decided_by_idx on public.money_adjustments (decided_by);
create trigger money_adjustments_audit after insert or update on public.money_adjustments for each row execute function app.audit_row();

alter table public.money_adjustments enable row level security;

create policy money_adjustments_select on public.money_adjustments for select to authenticated
  using (
    app.has_permission(society_id, 'billing.manage')
    or app.has_permission(society_id, 'payments.approve')
    or app.has_permission(society_id, 'payments.confirm')
  );
create policy money_adjustments_insert on public.money_adjustments for insert to authenticated
  with check (
    app.has_permission(society_id, 'billing.manage')
    and recorded_by = (select auth.uid())
    and status = 'pending' and decided_by is null and entry_group is null
    and exists (select 1 from public.units u where u.id = unit_id and u.society_id = money_adjustments.society_id)
  );
-- No update/delete policies: decisions go through decide_adjustment.

-- Approve or reject an adjustment recorded by someone else. Returns the ledger entry group on approval.
create function public.decide_adjustment(p_id uuid, p_approve boolean, p_note text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  a public.money_adjustments%rowtype;
  v_uid uuid := (select auth.uid());
  v_group uuid := gen_random_uuid();
  v_memo text;
  v_to_arrears bigint;
  v_amount text;
  m record;
begin
  select * into a from public.money_adjustments where id = p_id for update;
  if a.id is null or v_uid is null
     or not (app.has_permission(a.society_id, 'billing.manage') or app.has_permission(a.society_id, 'payments.approve')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if a.recorded_by = v_uid then raise exception 'own_entry' using errcode = 'P0001'; end if;
  if a.status <> 'pending' then raise exception 'already_decided' using errcode = 'P0001'; end if;

  if not p_approve then
    update public.money_adjustments set status = 'rejected', decided_by = v_uid, decided_at = now(), decision_note = nullif(left(trim(p_note), 300), '') where id = a.id;
    return null;
  end if;

  v_memo := left('Adjustment: ' || trim(a.reason), 200);
  if a.direction = 'charge' then
    perform app.post_pair(a.society_id, v_group, 'dues_receivable', a.unit_id, 'opening_equity', null,
                          a.amount_paise, 'adjustment', a.id, v_memo);
  else
    v_to_arrears := least(a.amount_paise, greatest(app.unit_arrears(a.unit_id), 0));
    if v_to_arrears > 0 then
      perform app.post_pair(a.society_id, v_group, 'opening_equity', null, 'dues_receivable', a.unit_id,
                            v_to_arrears, 'adjustment', a.id, v_memo);
    end if;
    if a.amount_paise - v_to_arrears > 0 then
      perform app.post_pair(a.society_id, v_group, 'opening_equity', null, 'advance', a.unit_id,
                            a.amount_paise - v_to_arrears, 'adjustment', a.id, v_memo);
    end if;
  end if;

  update public.money_adjustments
     set status = 'approved', decided_by = v_uid, decided_at = now(), decision_note = nullif(left(trim(p_note), 300), ''), entry_group = v_group
   where id = a.id;

  -- A charge may be met at once by advance the flat already holds.
  if a.direction = 'charge' then perform app.apply_advance_to_arrears(a.unit_id); end if;

  v_amount := '₹' || to_char(a.amount_paise / 100.0, 'FM999,999,990.00');
  for m in select distinct profile_id from public.memberships where unit_id = a.unit_id and status = 'active' loop
    insert into public.inbox_items (society_id, profile_id, kind, title, body, link, msg)
    values (a.society_id, m.profile_id, 'dues_adjusted',
            case when a.direction = 'charge' then v_amount || ' added to your dues' else v_amount || ' taken off your dues' end,
            'Reason: ' || trim(a.reason),
            '/dues',
            jsonb_build_object(
              'key', case when a.direction = 'charge' then 'inboxMsg.dues.adjustedUp' else 'inboxMsg.dues.adjustedDown' end,
              'vars', jsonb_build_object('amount_paise', a.amount_paise, 'reason', trim(a.reason))));
  end loop;
  return v_group;
end
$$;

grant select, insert on public.money_adjustments to authenticated;
grant all on public.money_adjustments to service_role;
revoke execute on function public.decide_adjustment(uuid, boolean, text) from public, anon;
grant execute on function public.decide_adjustment(uuid, boolean, text) to authenticated, service_role;
