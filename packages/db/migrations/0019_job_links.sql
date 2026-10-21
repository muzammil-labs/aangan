-- 0019: staff job links. The committee shares a complaint with the assigned staff member as a link (usually on
-- WhatsApp); staff don't log in. From the link they say "On my way" with an arrival time, add an after photo, and
-- mark it done; the resident then confirms or reopens, as before. Only a hash of the link's secret is stored.
-- job_view()/job_act() run with the service role only (the /j route hashes the token first); signed-in users can't call them.

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------
alter table public.staff add column preferred_lang text not null default 'en' check (preferred_lang in ('en', 'te', 'hi', 'ur'));

alter table public.tickets
  add column eta_at timestamptz,
  -- resolved_at is cleared when a resident reopens; the first fix time is kept for the fix-time metric.
  add column first_resolved_at timestamptz,
  add column no_photo_reason text check (no_photo_reason in ('no_camera', 'not_visible'));
update public.tickets set first_resolved_at = resolved_at where resolved_at is not null;

alter table public.ticket_events add column actor_staff_id uuid references public.staff (id) on delete set null;
alter table public.ticket_events add constraint ticket_events_one_actor check (actor_id is null or actor_staff_id is null);
create index ticket_events_actor_staff_idx on public.ticket_events (actor_staff_id);
alter table public.ticket_events drop constraint ticket_events_kind_check;
alter table public.ticket_events add constraint ticket_events_kind_check
  check (kind in ('created', 'assigned', 'status', 'comment', 'reopened', 'closed', 'photo', 'escalated', 'link_issued', 'link_revoked'));

alter table public.ticket_media add column actor_staff_id uuid references public.staff (id) on delete set null;
create index ticket_media_actor_staff_idx on public.ticket_media (actor_staff_id);

-- ---------------------------------------------------------------------------
-- Links
-- ---------------------------------------------------------------------------
create table public.job_links (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete cascade,
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  staff_id uuid not null references public.staff (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz,
  action_count int not null default 0,
  upload_count int not null default 0
);
create unique index job_links_one_live on public.job_links (ticket_id) where revoked_at is null;
create index job_links_society_idx on public.job_links (society_id);
create index job_links_staff_idx on public.job_links (staff_id);
create index job_links_created_by_idx on public.job_links (created_by);

alter table public.job_links enable row level security;
-- The committee sees which links exist and when they were used; never the hash.
create policy job_links_select on public.job_links for select to authenticated
  using (app.has_permission(society_id, 'tickets.manage'));
grant select (id, society_id, ticket_id, staff_id, created_by, created_at, expires_at, revoked_at, last_used_at, action_count, upload_count)
  on public.job_links to authenticated;
grant all on public.job_links to service_role;

-- Revokes the live link of a ticket (if any) and records it on the timeline.
create function app.revoke_job_link(p_ticket uuid, p_reason text) returns void
language plpgsql security definer set search_path = ''
as $$
declare l public.job_links%rowtype;
begin
  update public.job_links set revoked_at = now() where ticket_id = p_ticket and revoked_at is null returning * into l;
  if l.id is not null then
    insert into public.ticket_events (society_id, ticket_id, actor_id, kind, note, data)
    values (l.society_id, l.ticket_id, (select auth.uid()), 'link_revoked', null, jsonb_build_object('reason', p_reason));
  end if;
end
$$;

-- A new link for the assigned staff member; any earlier link stops working. p_hash is sha256(token) in hex,
-- computed by the server; the token itself is never stored.
create function public.issue_job_link(p_ticket uuid, p_hash text) returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  t public.tickets%rowtype;
  v_expires timestamptz := now() + interval '7 days';
begin
  select * into t from public.tickets where id = p_ticket for update;
  if t.id is null or not app.has_permission(t.society_id, 'tickets.manage') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if t.status = 'closed' then raise exception 'ticket_closed' using errcode = 'P0001'; end if;
  if t.assigned_staff_id is null then raise exception 'staff_required' using errcode = 'P0001'; end if;
  perform app.revoke_job_link(p_ticket, 'reissued');
  insert into public.job_links (society_id, ticket_id, staff_id, token_hash, created_by, expires_at)
  values (t.society_id, t.id, t.assigned_staff_id, p_hash, (select auth.uid()), v_expires);
  insert into public.ticket_events (society_id, ticket_id, actor_id, kind, data)
  values (t.society_id, t.id, (select auth.uid()), 'link_issued',
          jsonb_build_object('staff', (select name from public.staff where id = t.assigned_staff_id)));
  return v_expires;
end
$$;

create function public.revoke_job_link(p_ticket uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.tickets where id = p_ticket and app.has_permission(society_id, 'tickets.manage')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform app.revoke_job_link(p_ticket, 'revoked');
end
$$;

-- Links die when the job moves to someone else, is closed, or the staff member is deactivated.
create function app.tickets_revoke_links() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'closed' and old.status is distinct from 'closed' then
    perform app.revoke_job_link(new.id, 'closed');
  elsif new.assigned_staff_id is distinct from old.assigned_staff_id then
    perform app.revoke_job_link(new.id, 'reassigned');
  end if;
  return new;
end
$$;
create trigger tickets_revoke_links after update of status, assigned_staff_id on public.tickets
  for each row execute function app.tickets_revoke_links();

create function app.staff_revoke_links() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare l record;
begin
  if old.active and not new.active then
    for l in select ticket_id from public.job_links where staff_id = new.id and revoked_at is null loop
      perform app.revoke_job_link(l.ticket_id, 'staff_inactive');
    end loop;
  end if;
  return new;
end
$$;
create trigger staff_revoke_links after update of active on public.staff
  for each row execute function app.staff_revoke_links();

-- The committee marking a complaint fixed also sets the first fix time.
create function app.tickets_first_resolved() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'resolved' and new.first_resolved_at is null then new.first_resolved_at := coalesce(new.resolved_at, now()); end if;
  return new;
end
$$;
create trigger tickets_first_resolved before update of status on public.tickets
  for each row execute function app.tickets_first_resolved();

-- ---------------------------------------------------------------------------
-- What the link holder sees and does (service role only)
-- ---------------------------------------------------------------------------
-- 'ok' with the job, or why the link doesn't work. Never includes the resident's name or phone.
create function public.job_view(p_hash text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  l public.job_links%rowtype;
  t public.tickets%rowtype;
  s public.staff%rowtype;
  v_reopened timestamptz;
begin
  select * into l from public.job_links where token_hash = p_hash;
  if l.id is null or l.expires_at < now() then return jsonb_build_object('state', 'invalid'); end if;
  select * into t from public.tickets where id = l.ticket_id;
  if t.status = 'closed' then return jsonb_build_object('state', 'closed', 'number', t.number); end if;
  if l.revoked_at is not null then return jsonb_build_object('state', 'moved'); end if;
  select * into s from public.staff where id = l.staff_id;
  select max(created_at) into v_reopened from public.ticket_events where ticket_id = t.id and kind = 'reopened';
  return jsonb_build_object(
    'state', 'ok',
    'society_id', t.society_id,
    'ticket_id', t.id,
    'number', t.number,
    'title', t.title,
    'description', t.description,
    'category', t.category_key,
    'area', t.area,
    'flat', (select coalesce(b.name || '-', '') || u.number from public.units u left join public.blocks b on b.id = u.block_id where u.id = t.unit_id),
    'status', t.status,
    'eta_at', t.eta_at,
    'staff_name', s.name,
    'staff_lang', s.preferred_lang,
    'before', coalesce((select jsonb_agg(path order by created_at) from public.ticket_media where ticket_id = t.id and kind = 'before'), '[]'::jsonb),
    'after', coalesce((select jsonb_agg(path order by created_at) from public.ticket_media
                        where ticket_id = t.id and kind = 'after' and created_at > coalesce(v_reopened, '-infinity'::timestamptz)), '[]'::jsonb)
  );
end
$$;

-- p_action: 'on_my_way' (with p_eta_min 5–480), 'photo' (with p_photo_path, already stored by the route), or 'done'
-- (needs an after photo since the last reopen, or p_reason). Returns the new state; repeating an action is harmless.
create function public.job_act(p_hash text, p_action text, p_eta_min int default null, p_photo_path text default null,
                               p_reason text default null, p_bytes int default null, p_width int default null, p_height int default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  l public.job_links%rowtype;
  t public.tickets%rowtype;
  v_staff text;
  v_reopened timestamptz;
  v_eta timestamptz;
begin
  select * into l from public.job_links where token_hash = p_hash for update;
  if l.id is null or l.revoked_at is not null or l.expires_at < now() then raise exception 'link_invalid' using errcode = 'P0001'; end if;
  select * into t from public.tickets where id = l.ticket_id for update;
  if t.status = 'closed' or t.assigned_staff_id is distinct from l.staff_id then raise exception 'link_invalid' using errcode = 'P0001'; end if;
  if l.action_count >= 30 then raise exception 'too_many' using errcode = 'P0001'; end if;
  select name into v_staff from public.staff where id = l.staff_id;
  update public.job_links set action_count = action_count + 1, last_used_at = now() where id = l.id;

  if p_action = 'on_my_way' then
    if p_eta_min is null or p_eta_min not between 5 and 480 then raise exception 'bad_eta' using errcode = 'P0001'; end if;
    if t.status = 'resolved' then return jsonb_build_object('status', t.status); end if;
    v_eta := now() + make_interval(mins => p_eta_min);
    update public.tickets set status = 'in_progress', eta_at = v_eta where id = t.id;
    insert into public.ticket_events (society_id, ticket_id, actor_staff_id, kind, data)
    values (t.society_id, t.id, l.staff_id, 'status', jsonb_build_object('status', 'in_progress', 'staff', v_staff, 'eta', v_eta, 'via', 'link'));
    perform app.notify_profile(t.society_id, t.raised_by, 'ticket_update',
      'Complaint #' || t.number || ': ' || v_staff || ' is on the way',
      'Arriving by ' || to_char(v_eta at time zone 'Asia/Kolkata', 'HH12:MI AM') || '.', '/complaints/' || t.id);
    return jsonb_build_object('status', 'in_progress', 'eta_at', v_eta);

  elsif p_action = 'photo' then
    if l.upload_count >= 6 then raise exception 'too_many' using errcode = 'P0001'; end if;
    if p_photo_path is null or p_photo_path not like t.society_id || '/' || t.id || '/%' then raise exception 'bad_path' using errcode = 'P0001'; end if;
    update public.job_links set upload_count = upload_count + 1 where id = l.id;
    insert into public.ticket_media (society_id, ticket_id, path, kind, bytes, width, height, actor_staff_id)
    values (t.society_id, t.id, p_photo_path, 'after', p_bytes, p_width, p_height, l.staff_id);
    insert into public.ticket_events (society_id, ticket_id, actor_staff_id, kind, data)
    values (t.society_id, t.id, l.staff_id, 'photo', jsonb_build_object('kind', 'after', 'staff', v_staff));
    return jsonb_build_object('status', t.status);

  elsif p_action = 'done' then
    if t.status = 'resolved' then return jsonb_build_object('status', 'resolved'); end if;
    select max(created_at) into v_reopened from public.ticket_events where ticket_id = t.id and kind = 'reopened';
    if not exists (select 1 from public.ticket_media where ticket_id = t.id and kind = 'after'
                    and created_at > coalesce(v_reopened, '-infinity'::timestamptz)) then
      if p_reason is null or p_reason not in ('no_camera', 'not_visible') then raise exception 'photo_required' using errcode = 'P0001'; end if;
    end if;
    update public.tickets
       set status = 'resolved', resolved_at = now(),
           no_photo_reason = case when p_reason in ('no_camera', 'not_visible') then p_reason end, eta_at = null
     where id = t.id;
    insert into public.ticket_events (society_id, ticket_id, actor_staff_id, kind, data)
    values (t.society_id, t.id, l.staff_id, 'status', jsonb_build_object('status', 'resolved', 'staff', v_staff, 'via', 'link', 'no_photo', p_reason));
    perform app.notify_profile(t.society_id, t.raised_by, 'ticket_update',
      'Complaint #' || t.number || ': marked fixed. Please confirm', v_staff || ' says it''s done.', '/complaints/' || t.id);
    perform app.notify_permission(t.society_id, 'tickets.manage', null, 'ticket_update',
      'Complaint #' || t.number || ' marked fixed by ' || v_staff,
      case when p_reason is not null then 'No after photo.' end, '/complaints/' || t.id);
    return jsonb_build_object('status', 'resolved');
  end if;
  raise exception 'bad_action' using errcode = 'P0001';
end
$$;

revoke execute on function app.revoke_job_link(uuid, text) from public, anon, authenticated;
revoke execute on function public.job_view(text), public.job_act(text, text, int, text, text, int, int, int) from public, anon, authenticated;
grant execute on function public.job_view(text), public.job_act(text, text, int, text, text, int, int, int) to service_role;
revoke execute on function public.issue_job_link(uuid, text), public.revoke_job_link(uuid) from public, anon;
grant execute on function public.issue_job_link(uuid, text), public.revoke_job_link(uuid) to authenticated, service_role;
