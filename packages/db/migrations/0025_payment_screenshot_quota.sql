-- 0025: a daily allowance for reading UPI payment screenshots (plan .claude/plans/payment-screenshot.plan.md).
-- A resident can have the UTR, amount, date and payee read from a screenshot instead of typing them. Like every AI
-- feature it draws on a per-person daily allowance (0016), so a stuck button or a script can't run up a bill:
-- 20 reads a person a day, within the existing per-society cap. Same function as 0020 with one more kind.

alter table public.ai_usage drop constraint ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check
  check (kind in ('helpdesk', 'complaint_photo', 'bill_photo', 'notice_draft', 'complaint_triage', 'payment_screenshot'));

create or replace function public.take_ai_quota(p_society uuid, p_kind text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit int := case p_kind
    when 'helpdesk' then 15
    when 'complaint_photo' then 10
    when 'bill_photo' then 40
    when 'notice_draft' then 15
    when 'complaint_triage' then 40
    when 'payment_screenshot' then 20
  end;
  v_used int;
begin
  if v_uid is null or not app.is_member(p_society) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if v_limit is null then raise exception 'bad_kind' using errcode = 'P0001'; end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_kind, 0));

  select count(*) into v_used from public.ai_usage
   where profile_id = v_uid and kind = p_kind and created_at > now() - interval '24 hours';
  if v_used >= v_limit then return false; end if;

  select count(*) into v_used from public.ai_usage
   where society_id = p_society and created_at > now() - interval '24 hours';
  if v_used >= 500 then return false; end if;

  insert into public.ai_usage (profile_id, society_id, kind) values (v_uid, p_society, p_kind);
  delete from public.ai_usage where profile_id = v_uid and created_at < now() - interval '7 days';
  return true;
end
$$;
