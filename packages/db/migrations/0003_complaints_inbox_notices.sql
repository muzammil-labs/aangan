-- 0003: complaints (tickets), staff, in-app inbox, notices.
-- Spec: docs/one-week-build.md (day 3), docs/specs/database.md §2.2–2.3, docs/specs/architecture.md §5.3.
-- Residents create tickets directly (RLS-checked); every later change goes through a SECURITY DEFINER
-- function that checks permissions, writes the timeline and fills the inbox, in one transaction.

-- ---------------------------------------------------------------------------
-- Types and reference data
-- ---------------------------------------------------------------------------
create type public.ticket_area as enum ('unit', 'common');
create type public.ticket_priority as enum ('low', 'normal', 'high', 'urgent');
create type public.ticket_status as enum ('open', 'assigned', 'in_progress', 'resolved', 'closed');

create table public.ticket_categories (
  key text primary key check (key ~ '^[a-z_]{2,30}$'),
  label text not null,
  sla_hours int not null check (sla_hours between 1 and 720),
  default_priority public.ticket_priority not null default 'normal',
  staff_type text,
  sort_order int not null default 0
);
insert into public.ticket_categories (key, label, sla_hours, default_priority, staff_type, sort_order) values
  ('plumbing', 'Plumbing / leak', 24, 'high', 'plumber', 1),
  ('electrical', 'Electrical', 24, 'high', 'electrician', 2),
  ('lift', 'Lift', 8, 'urgent', 'lift_technician', 3),
  ('water_supply', 'Water supply', 12, 'urgent', 'plumber', 4),
  ('housekeeping', 'Cleaning / garbage', 24, 'normal', 'housekeeping', 5),
  ('security', 'Security', 4, 'urgent', 'security', 6),
  ('parking', 'Parking', 48, 'low', 'security', 7),
  ('garden', 'Garden', 72, 'low', 'gardener', 8),
  ('pest_control', 'Pest control', 72, 'normal', 'vendor', 9),
  ('civil', 'Civil / seepage / cracks', 120, 'normal', 'vendor', 10),
  ('noise', 'Noise / neighbours', 48, 'low', null, 11),
  ('other', 'Something else', 72, 'normal', null, 99);

-- ---------------------------------------------------------------------------
-- Per-society running numbers (complaint #12 of this society)
-- ---------------------------------------------------------------------------
create table public.society_counters (
  society_id uuid not null references public.societies (id) on delete cascade,
  kind text not null,
  last_value int not null default 0,
  primary key (society_id, kind)
);

create function app.next_number(p_society uuid, p_kind text) returns int
language plpgsql security definer set search_path = ''
as $$
declare v int;
begin
  insert into public.society_counters (society_id, kind, last_value) values (p_society, p_kind, 1)
  on conflict (society_id, kind) do update set last_value = public.society_counters.last_value + 1
  returning last_value into v;
  return v;
end
$$;

-- ---------------------------------------------------------------------------
-- Staff (names only in week 1; staff logins come later)
-- ---------------------------------------------------------------------------
create table public.staff (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  name text not null check (char_length(name) between 1 and 80),
  staff_type text check (char_length(staff_type) <= 40),
  phone text check (phone is null or phone ~ '^\+?[0-9 ]{8,16}$'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index staff_society_idx on public.staff (society_id) where active;
create trigger staff_updated_at before update on public.staff for each row execute function app.set_updated_at();

-- ---------------------------------------------------------------------------
-- Tickets
-- ---------------------------------------------------------------------------
create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  number int not null default 0,
  unit_id uuid references public.units (id) on delete restrict,
  raised_by uuid not null references public.profiles (id) on delete restrict,
  area public.ticket_area not null,
  category_key text not null references public.ticket_categories (key),
  title text not null check (char_length(title) between 3 and 120),
  description text check (char_length(description) <= 2000),
  priority public.ticket_priority,
  status public.ticket_status not null default 'open',
  assigned_staff_id uuid references public.staff (id) on delete set null,
  sla_due_at timestamptz,
  resolved_at timestamptz,
  closed_at timestamptz,
  rating smallint check (rating between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((area = 'unit') = (unit_id is not null))
);
create unique index tickets_number_uniq on public.tickets (society_id, number);
create index tickets_queue_idx on public.tickets (society_id, status, sla_due_at);
create index tickets_raised_by_idx on public.tickets (raised_by);
create index tickets_unit_idx on public.tickets (unit_id);
create index tickets_category_idx on public.tickets (category_key);
create index tickets_staff_idx on public.tickets (assigned_staff_id);
create trigger tickets_updated_at before update on public.tickets for each row execute function app.set_updated_at();

create table public.ticket_events (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  actor_id uuid references public.profiles (id),
  kind text not null check (kind in ('created', 'assigned', 'status', 'comment', 'reopened', 'closed', 'photo')),
  note text check (char_length(note) <= 2000),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index ticket_events_ticket_idx on public.ticket_events (ticket_id, created_at);
create index ticket_events_society_idx on public.ticket_events (society_id);
create index ticket_events_actor_idx on public.ticket_events (actor_id);

create table public.ticket_media (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  path text not null unique check (char_length(path) <= 300),
  kind text not null default 'before' check (kind in ('before', 'after')),
  bytes int check (bytes between 1 and 10000000),
  width int,
  height int,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index ticket_media_ticket_idx on public.ticket_media (ticket_id);
create index ticket_media_society_idx on public.ticket_media (society_id);
create index ticket_media_created_by_idx on public.ticket_media (created_by);

-- ---------------------------------------------------------------------------
-- In-app inbox (always written; push/email are extra channels)
-- ---------------------------------------------------------------------------
create table public.inbox_items (
  id uuid primary key default gen_random_uuid(),
  society_id uuid references public.societies (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  title text not null check (char_length(title) <= 200),
  body text check (char_length(body) <= 1000),
  link text check (link ~ '^/[A-Za-z0-9/_#-]*$'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index inbox_items_unread_idx on public.inbox_items (profile_id, created_at desc) where read_at is null;
create index inbox_items_profile_idx on public.inbox_items (profile_id, created_at desc);
create index inbox_items_society_idx on public.inbox_items (society_id);

-- ---------------------------------------------------------------------------
-- Notices
-- ---------------------------------------------------------------------------
create table public.notices (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  title text not null check (char_length(title) between 3 and 140),
  body text not null check (char_length(body) between 1 and 5000),
  pinned boolean not null default false,
  important boolean not null default false,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index notices_society_idx on public.notices (society_id, pinned desc, created_at desc) where deleted_at is null;
create index notices_created_by_idx on public.notices (created_by);
create trigger notices_updated_at before update on public.notices for each row execute function app.set_updated_at();

create table public.notice_reads (
  notice_id uuid not null references public.notices (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  society_id uuid not null references public.societies (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (notice_id, profile_id)
);
create index notice_reads_profile_idx on public.notice_reads (profile_id);
create index notice_reads_society_idx on public.notice_reads (society_id);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create function app.can_view_ticket(p_ticket uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.tickets t
    where t.id = p_ticket
      and (
        t.raised_by = (select auth.uid())
        or t.unit_id in (select app.my_units(t.society_id))
        or (t.area = 'common' and app.is_member(t.society_id))
        or app.has_permission(t.society_id, 'tickets.manage')
      )
  )
$$;

-- Inbox for everyone in a society who holds a permission (e.g. tickets.manage), except one person.
create function app.notify_permission(p_society uuid, p_permission text, p_except uuid, p_kind text, p_title text, p_body text, p_link text)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.inbox_items (society_id, profile_id, kind, title, body, link)
  select distinct p_society, m.profile_id, p_kind, p_title, p_body, p_link
  from public.memberships m
  join public.membership_roles r on r.membership_id = m.id
  join public.role_permissions rp on rp.role = r.role
  where m.society_id = p_society and m.status = 'active' and rp.permission = p_permission
    and m.profile_id is distinct from p_except
$$;

create function app.notify_profile(p_society uuid, p_profile uuid, p_kind text, p_title text, p_body text, p_link text)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.inbox_items (society_id, profile_id, kind, title, body, link)
  values (p_society, p_profile, p_kind, p_title, p_body, p_link)
$$;

-- ---------------------------------------------------------------------------
-- Ticket triggers: number + deadline on insert; timeline + committee inbox after insert
-- ---------------------------------------------------------------------------
create function app.ticket_before_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare v_cat public.ticket_categories%rowtype;
begin
  select * into v_cat from public.ticket_categories where key = new.category_key;
  new.number := app.next_number(new.society_id, 'ticket');
  new.priority := coalesce(new.priority, v_cat.default_priority);
  new.sla_due_at := now() + make_interval(hours => v_cat.sla_hours);
  new.status := 'open';
  new.assigned_staff_id := null;
  new.resolved_at := null;
  new.closed_at := null;
  new.rating := null;
  return new;
end
$$;
create trigger tickets_before_insert before insert on public.tickets for each row execute function app.ticket_before_insert();

create function app.ticket_after_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.ticket_events (society_id, ticket_id, actor_id, kind) values (new.society_id, new.id, new.raised_by, 'created');
  perform app.notify_permission(new.society_id, 'tickets.manage', new.raised_by, 'ticket_new',
    'New complaint #' || new.number || ': ' || new.title, new.description, '/complaints/' || new.id);
  return new;
end
$$;
create trigger tickets_after_insert after insert on public.tickets for each row execute function app.ticket_after_insert();

-- ---------------------------------------------------------------------------
-- Ticket functions
-- ---------------------------------------------------------------------------
-- Committee / facility manager: assign, start, resolve. Notifies the person who raised it.
create function public.update_ticket(p_ticket uuid, p_status public.ticket_status, p_staff uuid default null, p_note text default null)
returns public.ticket_status
language plpgsql security definer set search_path = ''
as $$
declare
  t public.tickets%rowtype;
  v_staff_name text;
begin
  select * into t from public.tickets where id = p_ticket for update;
  if t.id is null or not app.has_permission(t.society_id, 'tickets.manage') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_status not in ('assigned', 'in_progress', 'resolved') then
    raise exception 'invalid_status' using errcode = 'P0001';
  end if;
  if t.status = 'closed' then
    raise exception 'ticket_closed' using errcode = 'P0001';
  end if;
  if p_staff is not null then
    select name into v_staff_name from public.staff where id = p_staff and society_id = t.society_id and active;
    if v_staff_name is null then raise exception 'invalid_staff' using errcode = 'P0001'; end if;
  end if;
  if p_status = 'assigned' and p_staff is null and t.assigned_staff_id is null then
    raise exception 'staff_required' using errcode = 'P0001';
  end if;

  update public.tickets
     set status = p_status,
         assigned_staff_id = coalesce(p_staff, assigned_staff_id),
         resolved_at = case when p_status = 'resolved' then now() else null end
   where id = p_ticket;

  insert into public.ticket_events (society_id, ticket_id, actor_id, kind, note, data)
  values (t.society_id, t.id, (select auth.uid()),
          case when p_staff is not null then 'assigned' else 'status' end,
          nullif(trim(p_note), ''),
          jsonb_build_object('status', p_status, 'staff', v_staff_name));

  if t.raised_by is distinct from (select auth.uid()) then
    perform app.notify_profile(t.society_id, t.raised_by, 'ticket_update',
      'Complaint #' || t.number || ': ' ||
        case p_status when 'assigned' then 'assigned to ' || coalesce(v_staff_name, 'staff')
                      when 'in_progress' then 'work started'
                      else 'marked fixed. Please confirm' end,
      nullif(trim(p_note), ''), '/complaints/' || t.id);
  end if;
  return p_status;
end
$$;

-- Comment by the person who raised it, their household, or a manager. Notifies the other side.
create function public.comment_ticket(p_ticket uuid, p_note text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare t public.tickets%rowtype;
begin
  select * into t from public.tickets where id = p_ticket;
  if t.id is null or not app.can_view_ticket(p_ticket)
     or not (t.raised_by = (select auth.uid()) or t.unit_id in (select app.my_units(t.society_id))
             or app.has_permission(t.society_id, 'tickets.manage')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_note, ''))) = 0 then raise exception 'empty_note' using errcode = 'P0001'; end if;

  insert into public.ticket_events (society_id, ticket_id, actor_id, kind, note)
  values (t.society_id, t.id, (select auth.uid()), 'comment', left(trim(p_note), 2000));

  if app.has_permission(t.society_id, 'tickets.manage') then
    if t.raised_by is distinct from (select auth.uid()) then
      perform app.notify_profile(t.society_id, t.raised_by, 'ticket_comment', 'New reply on complaint #' || t.number, left(trim(p_note), 300), '/complaints/' || t.id);
    end if;
  else
    perform app.notify_permission(t.society_id, 'tickets.manage', (select auth.uid()), 'ticket_comment',
      'New reply on complaint #' || t.number, left(trim(p_note), 300), '/complaints/' || t.id);
  end if;
end
$$;

-- The person who raised it confirms the fix (with a rating) or reopens it.
create function public.close_ticket(p_ticket uuid, p_reopen boolean, p_rating smallint default null, p_note text default null)
returns public.ticket_status
language plpgsql security definer set search_path = ''
as $$
declare t public.tickets%rowtype;
begin
  select * into t from public.tickets where id = p_ticket for update;
  if t.id is null or t.raised_by is distinct from (select auth.uid()) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if t.status = 'closed' then raise exception 'ticket_closed' using errcode = 'P0001'; end if;

  if p_reopen then
    update public.tickets set status = 'open', resolved_at = null where id = p_ticket;
    insert into public.ticket_events (society_id, ticket_id, actor_id, kind, note) values (t.society_id, t.id, t.raised_by, 'reopened', nullif(trim(p_note), ''));
    perform app.notify_permission(t.society_id, 'tickets.manage', t.raised_by, 'ticket_reopened',
      'Complaint #' || t.number || ' reopened: ' || t.title, nullif(trim(p_note), ''), '/complaints/' || t.id);
    return 'open';
  end if;

  if p_rating is null or p_rating not between 1 and 5 then raise exception 'rating_required' using errcode = 'P0001'; end if;
  update public.tickets set status = 'closed', closed_at = now(), rating = p_rating where id = p_ticket;
  insert into public.ticket_events (society_id, ticket_id, actor_id, kind, note, data)
  values (t.society_id, t.id, t.raised_by, 'closed', nullif(trim(p_note), ''), jsonb_build_object('rating', p_rating));
  return 'closed';
end
$$;

-- ---------------------------------------------------------------------------
-- Notices: posting fills every active member's inbox
-- ---------------------------------------------------------------------------
create function app.notice_after_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.inbox_items (society_id, profile_id, kind, title, body, link)
  select distinct new.society_id, m.profile_id, 'notice', new.title, left(new.body, 300), '/notices#' || new.id
  from public.memberships m
  where m.society_id = new.society_id and m.status = 'active' and m.profile_id <> new.created_by;
  return new;
end
$$;
create trigger notices_after_insert after insert on public.notices for each row execute function app.notice_after_insert();

create function public.mark_inbox_read(p_ids uuid[] default null)
returns int
language plpgsql security definer set search_path = ''
as $$
declare n int;
begin
  update public.inbox_items set read_at = now()
   where profile_id = (select auth.uid()) and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics n = row_count;
  return n;
end
$$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.ticket_categories enable row level security;
alter table public.society_counters enable row level security;
alter table public.staff enable row level security;
alter table public.tickets enable row level security;
alter table public.ticket_events enable row level security;
alter table public.ticket_media enable row level security;
alter table public.inbox_items enable row level security;
alter table public.notices enable row level security;
alter table public.notice_reads enable row level security;

create policy ticket_categories_select on public.ticket_categories for select to authenticated using (true);
-- society_counters: readable grant but no policies, so users see zero rows; only security-definer functions write it

create policy staff_select on public.staff for select to authenticated using (app.is_member(society_id));
create policy staff_write on public.staff for all to authenticated
  using (app.has_permission(society_id, 'tickets.manage'))
  with check (app.has_permission(society_id, 'tickets.manage'));

-- Written on the row's own columns (not app.can_view_ticket) so INSERT ... RETURNING can see the new row.
create policy tickets_select on public.tickets for select to authenticated
  using (
    raised_by = (select auth.uid())
    or unit_id in (select app.my_units(society_id))
    or (area = 'common' and app.is_member(society_id))
    or app.has_permission(society_id, 'tickets.manage')
  );
create policy tickets_insert on public.tickets for insert to authenticated
  with check (
    raised_by = (select auth.uid())
    and app.is_member(society_id)
    and (unit_id is null or unit_id in (select app.my_units(society_id)))
  );
-- No update/delete policies: changes go through update_ticket / comment_ticket / close_ticket.

create policy ticket_events_select on public.ticket_events for select to authenticated using (app.can_view_ticket(ticket_id));
create policy ticket_media_select on public.ticket_media for select to authenticated using (app.can_view_ticket(ticket_id));
-- ticket_media rows are written by the server after it stores the photo (service role).

create policy inbox_select on public.inbox_items for select to authenticated using (profile_id = (select auth.uid()));

create policy notices_select on public.notices for select to authenticated
  using (deleted_at is null and app.is_member(society_id) or app.has_permission(society_id, 'notices.manage'));
create policy notices_insert on public.notices for insert to authenticated
  with check (app.has_permission(society_id, 'notices.manage') and created_by = (select auth.uid()));
create policy notices_update on public.notices for update to authenticated
  using (app.has_permission(society_id, 'notices.manage'))
  with check (app.has_permission(society_id, 'notices.manage'));

create policy notice_reads_select on public.notice_reads for select to authenticated
  using (profile_id = (select auth.uid()) or app.has_permission(society_id, 'notices.manage'));
create policy notice_reads_insert on public.notice_reads for insert to authenticated
  with check (profile_id = (select auth.uid()) and app.is_member(society_id)
              and exists (select 1 from public.notices n where n.id = notice_id and n.society_id = notice_reads.society_id));

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
grant select on public.ticket_categories, public.society_counters to authenticated, service_role;
grant select, insert, update, delete on public.staff, public.notices to authenticated, service_role;
grant select, insert on public.tickets, public.notice_reads to authenticated;
grant select on public.ticket_events, public.ticket_media, public.inbox_items to authenticated;
grant all on public.tickets, public.ticket_events, public.ticket_media, public.inbox_items, public.notice_reads,
  public.society_counters, public.ticket_categories to service_role;

revoke execute on function
  public.update_ticket(uuid, public.ticket_status, uuid, text), public.comment_ticket(uuid, text),
  public.close_ticket(uuid, boolean, smallint, text), public.mark_inbox_read(uuid[])
from public, anon;
grant execute on function
  public.update_ticket(uuid, public.ticket_status, uuid, text), public.comment_ticket(uuid, text),
  public.close_ticket(uuid, boolean, smallint, text), public.mark_inbox_read(uuid[])
to authenticated, service_role;
revoke execute on function app.next_number(uuid, text), app.notify_permission(uuid, text, uuid, text, text, text, text),
  app.notify_profile(uuid, uuid, text, text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Photo storage (Supabase only; skipped where the storage schema doesn't exist, e.g. tests).
-- Private bucket with no policies: only the server (service role) reads and writes; users get
-- short-lived signed URLs after an RLS-checked ticket lookup.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('ticket-media', 'ticket-media', false, 5242880, array['image/jpeg', 'image/webp'])
    on conflict (id) do nothing;
  end if;
end
$$;
