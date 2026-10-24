-- 0042: correcting the opening fund after it was signed off (follows 0040, next-steps plan E9 "Left").
-- A signed-off opening fund is never edited in place. A committee member who manages billing PROPOSES a new amount and/or
-- date with a reason; a DIFFERENT member approves or rejects it. Until it is approved the signed figure stays in force, so
-- reports do not change under anyone's feet. On approval the proposal replaces the signed values (the proposer becomes the
-- recorder and the approver the signer, so the second-person rule holds), and the old values stay in the audit log. A
-- rejected or replaced proposal leaves nothing behind. Months already reported are recomputed from the corrected balance,
-- which is the point of a correction. record_opening_fund / sign_off_opening_fund from 0040 are unchanged.

alter table public.opening_funds
  add column pending_amount_paise bigint check (pending_amount_paise between 0 and 100000000000),
  add column pending_as_of date,
  add column pending_reason text check (char_length(trim(pending_reason)) between 3 and 200),
  add column pending_by uuid references public.profiles (id),
  add column pending_at timestamptz,
  add constraint opening_funds_pending_together check (
    (pending_amount_paise is null) = (pending_as_of is null)
    and (pending_as_of is null) = (pending_reason is null)
    and (pending_reason is null) = (pending_by is null)
    and (pending_by is null) = (pending_at is null)),
  add constraint opening_funds_pending_after_sign_off check (pending_by is null or signed_off_at is not null);
create index opening_funds_pending_by_idx on public.opening_funds (pending_by);

-- Proposes a correction to a signed-off opening fund. Replaces this society's earlier proposal, if any.
create function public.propose_opening_fund_change(p_society uuid, p_amount_paise bigint, p_as_of date, p_reason text)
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
  if p_amount_paise is null or p_amount_paise < 0 or p_amount_paise > 100000000000 then
    raise exception 'bad_amount' using errcode = 'P0001';
  end if;
  if p_as_of is null or p_as_of > (now() at time zone 'Asia/Kolkata')::date or p_as_of < date '2000-01-01' then
    raise exception 'bad_date' using errcode = 'P0001';
  end if;
  if p_reason is null or char_length(trim(p_reason)) not between 3 and 200 then
    raise exception 'bad_reason' using errcode = 'P0001';
  end if;
  select * into f from public.opening_funds where society_id = p_society for update;
  if f.id is null then raise exception 'nothing_to_correct' using errcode = 'P0001'; end if;
  if f.signed_off_at is null then raise exception 'not_signed' using errcode = 'P0001'; end if;
  if f.amount_paise = p_amount_paise and f.as_of = p_as_of then raise exception 'no_change' using errcode = 'P0001'; end if;
  update public.opening_funds
     set pending_amount_paise = p_amount_paise, pending_as_of = p_as_of, pending_reason = trim(p_reason),
         pending_by = v_uid, pending_at = now()
   where id = f.id;
end
$$;

-- A different member approves (the proposal replaces the signed values) or rejects (the proposal is discarded).
create function public.decide_opening_fund_change(p_society uuid, p_approve boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  f public.opening_funds%rowtype;
begin
  if v_uid is null or p_approve is null or not app.has_permission(p_society, 'billing.manage') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into f from public.opening_funds where society_id = p_society for update;
  if f.id is null or f.pending_by is null then raise exception 'nothing_pending' using errcode = 'P0001'; end if;
  if f.pending_by = v_uid then raise exception 'same_person' using errcode = 'P0001'; end if;
  if p_approve then
    update public.opening_funds
       set amount_paise = f.pending_amount_paise, as_of = f.pending_as_of,
           recorded_by = f.pending_by, recorded_at = f.pending_at,
           signed_off_by = v_uid, signed_off_at = now(),
           pending_amount_paise = null, pending_as_of = null, pending_reason = null, pending_by = null, pending_at = null
     where id = f.id;
  else
    update public.opening_funds
       set pending_amount_paise = null, pending_as_of = null, pending_reason = null, pending_by = null, pending_at = null
     where id = f.id;
  end if;
end
$$;

revoke execute on function public.propose_opening_fund_change(uuid, bigint, date, text), public.decide_opening_fund_change(uuid, boolean) from public, anon;
grant execute on function public.propose_opening_fund_change(uuid, bigint, date, text), public.decide_opening_fund_change(uuid, boolean) to authenticated, service_role;
