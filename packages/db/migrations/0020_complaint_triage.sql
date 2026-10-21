-- 0020: complaint triage suggestions. When a committee member asks, AI (or, without AI, the keyword safety check)
-- suggests severity, a safety flag, who to send and a first reply. Nothing is applied until a committee member accepts
-- or edits it; every decision is kept, so "the committee accepts ≥70% of suggestions" can be measured.

alter table public.ai_usage drop constraint ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check
  check (kind in ('helpdesk', 'complaint_photo', 'bill_photo', 'notice_draft', 'complaint_triage'));

-- Same as 0016 with the new kind's allowance.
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

create table public.ticket_ai_suggestions (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete cascade,
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  severity public.ticket_priority not null,
  safety boolean not null default false,
  suggested_staff_id uuid references public.staff (id) on delete set null,
  reply text not null check (char_length(reply) between 1 and 300),
  reason text check (char_length(reason) <= 120),
  source text not null check (source in ('ai', 'rules')),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  decision text check (decision in ('accepted', 'edited', 'dismissed')),
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  check ((decision is null) = (decided_at is null))
);
create index ticket_ai_suggestions_ticket_idx on public.ticket_ai_suggestions (ticket_id, created_at desc);
create index ticket_ai_suggestions_society_idx on public.ticket_ai_suggestions (society_id, created_at desc);
create index ticket_ai_suggestions_staff_idx on public.ticket_ai_suggestions (suggested_staff_id);
create index ticket_ai_suggestions_created_by_idx on public.ticket_ai_suggestions (created_by);
create index ticket_ai_suggestions_decided_by_idx on public.ticket_ai_suggestions (decided_by);

alter table public.ticket_ai_suggestions enable row level security;
create policy ticket_ai_suggestions_select on public.ticket_ai_suggestions for select to authenticated
  using (app.has_permission(society_id, 'tickets.manage'));
grant select on public.ticket_ai_suggestions to authenticated;
grant all on public.ticket_ai_suggestions to service_role;

-- Stores a suggestion for the committee to look at. A suggested staff member who isn't active in the society is dropped.
create function public.save_triage(p_ticket uuid, p_severity public.ticket_priority, p_safety boolean, p_staff uuid,
                                   p_reply text, p_reason text, p_source text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  t public.tickets%rowtype;
  v_id uuid;
begin
  select * into t from public.tickets where id = p_ticket;
  if t.id is null or not app.has_permission(t.society_id, 'tickets.manage') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if t.status = 'closed' then raise exception 'ticket_closed' using errcode = 'P0001'; end if;
  insert into public.ticket_ai_suggestions (society_id, ticket_id, severity, safety, suggested_staff_id, reply, reason, source, created_by)
  values (t.society_id, t.id, p_severity, coalesce(p_safety, false),
          (select id from public.staff where id = p_staff and society_id = t.society_id and active),
          left(trim(p_reply), 300), nullif(left(trim(coalesce(p_reason, '')), 120), ''), p_source, (select auth.uid()))
  returning id into v_id;
  return v_id;
end
$$;

-- Records what the committee did with a suggestion. Accepting or editing sets the complaint's priority; the reply and
-- the assignment go through update_ticket / comment_ticket as usual, so the resident hears it from a person.
create function public.decide_triage(p_suggestion uuid, p_decision text, p_severity public.ticket_priority default null) returns void
language plpgsql security definer set search_path = ''
as $$
declare s public.ticket_ai_suggestions%rowtype;
begin
  select * into s from public.ticket_ai_suggestions where id = p_suggestion for update;
  if s.id is null or not app.has_permission(s.society_id, 'tickets.manage') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if s.decision is not null then raise exception 'already_decided' using errcode = 'P0001'; end if;
  if p_decision not in ('accepted', 'edited', 'dismissed') then raise exception 'bad_decision' using errcode = 'P0001'; end if;
  update public.ticket_ai_suggestions set decision = p_decision, decided_by = (select auth.uid()), decided_at = now() where id = s.id;
  if p_decision <> 'dismissed' then
    update public.tickets set priority = coalesce(p_severity, s.severity) where id = s.ticket_id;
  end if;
end
$$;

revoke execute on function public.save_triage(uuid, public.ticket_priority, boolean, uuid, text, text, text),
  public.decide_triage(uuid, text, public.ticket_priority) from public, anon;
grant execute on function public.save_triage(uuid, public.ticket_priority, boolean, uuid, text, text, text),
  public.decide_triage(uuid, text, public.ticket_priority) to authenticated, service_role;
