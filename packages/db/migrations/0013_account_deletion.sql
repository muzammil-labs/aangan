-- 0013: residents can delete their own account (DPDP right to erasure, Play Store account-deletion requirement).
-- Personal data goes; records the society must keep (complaints, payments, receipts, the ledger, the audit trail) stay,
-- but are no longer tied to a name. The login itself is removed by the app with the auth admin API right after this runs.

alter table public.profiles add column deleted_at timestamptz;

create function public.delete_my_account() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid and deleted_at is null) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- A society must never be left without the people who run its money and members: hand the role over first.
  if exists (
    select 1 from public.memberships m join public.membership_roles r on r.membership_id = m.id
     where m.profile_id = v_uid and m.status = 'active' and r.role in ('president', 'secretary', 'treasurer')
  ) then
    raise exception 'committee_role' using errcode = 'P0001';
  end if;

  delete from public.membership_roles
   where membership_id in (select id from public.memberships where profile_id = v_uid);
  update public.memberships set status = 'left', end_at = now()
   where profile_id = v_uid and status in ('active', 'pending');
  update public.consents set withdrawn_at = now() where profile_id = v_uid and withdrawn_at is null;
  delete from public.inbox_items where profile_id = v_uid;
  update public.profiles
     set full_name = 'Former resident', email = null, phone_hash = null, deleted_at = now()
   where id = v_uid;
end
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated, service_role;
