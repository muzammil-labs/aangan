-- 0016: a fair-use allowance for AI features. Every AI call (Ask Aangan, complaint photo, bill photo, notice draft)
-- first takes one unit of a per-person daily allowance, so one person can't use up the society's AI for everyone.
-- Rows hold no content: who, which society, which feature, when.

create table public.ai_usage (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  society_id uuid not null references public.societies (id) on delete cascade,
  kind text not null check (kind in ('helpdesk', 'complaint_photo', 'bill_photo', 'notice_draft')),
  created_at timestamptz not null default now()
);
create index ai_usage_profile_idx on public.ai_usage (profile_id, kind, created_at desc);
create index ai_usage_society_idx on public.ai_usage (society_id, created_at desc);

alter table public.ai_usage enable row level security;

-- People can see their own usage (to show "questions left today"); writes go through take_ai_quota() only.
create policy ai_usage_select on public.ai_usage for select to authenticated
  using (profile_id = (select auth.uid()));

grant select on public.ai_usage to authenticated;
grant all on public.ai_usage to service_role;

-- Takes one unit of the caller's daily allowance for p_kind in p_society. Returns false when the person (or the whole
-- society) has used today's allowance. Windows are rolling 24 hours.
create function public.take_ai_quota(p_society uuid, p_kind text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit int := case p_kind
    when 'helpdesk' then 15
    when 'complaint_photo' then 10
    when 'bill_photo' then 40
    when 'notice_draft' then 15
  end;
  v_used int;
begin
  if v_uid is null or not app.is_member(p_society) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if v_limit is null then raise exception 'bad_kind' using errcode = 'P0001'; end if;

  -- One caller at a time per person and feature, so parallel requests can't overshoot the limit.
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_kind, 0));

  select count(*) into v_used from public.ai_usage
   where profile_id = v_uid and kind = p_kind and created_at > now() - interval '24 hours';
  if v_used >= v_limit then return false; end if;

  select count(*) into v_used from public.ai_usage
   where society_id = p_society and created_at > now() - interval '24 hours';
  if v_used >= 500 then return false; end if;

  insert into public.ai_usage (profile_id, society_id, kind) values (v_uid, p_society, p_kind);
  -- Usage older than a week is never needed again.
  delete from public.ai_usage where profile_id = v_uid and created_at < now() - interval '7 days';
  return true;
end
$$;

revoke execute on function public.take_ai_quota(uuid, text) from public, anon;
grant execute on function public.take_ai_quota(uuid, text) to authenticated;
