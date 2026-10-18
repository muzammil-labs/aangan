-- 0001: core tenancy — societies, blocks, units, people, memberships, roles, consents, audit log.
-- Spec: docs/specs/database.md (§2.1, §3, §4) and docs/specs/auth.md (§6–7).
-- Every table has row-level security; access goes through app.is_member / app.has_permission.

create schema if not exists app;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.society_status as enum ('trial', 'active', 'past_due', 'read_only', 'closed');
create type public.plan_code as enum ('trial', 'starter', 'essential', 'complete');
create type public.relation_kind as enum ('owner', 'tenant', 'family', 'caretaker', 'staff', 'none');
create type public.membership_status as enum ('pending', 'active', 'left', 'rejected');
create type public.role_code as enum (
  'resident', 'committee_member', 'president', 'secretary', 'treasurer',
  'facility_manager', 'staff', 'guard', 'auditor'
);

-- ---------------------------------------------------------------------------
-- Shared trigger: updated_at
-- ---------------------------------------------------------------------------
create function app.set_updated_at() returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.societies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,60}$'),
  address text check (char_length(address) <= 500),
  city text not null default 'Hyderabad',
  pincode text check (pincode ~ '^[0-9]{6}$'),
  status public.society_status not null default 'trial',
  plan public.plan_code not null default 'trial',
  trial_started_at timestamptz,
  trial_ends_at timestamptz,
  live_at timestamptz,
  upi_id text check (upi_id ~ '^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,64}$'),
  upi_payee_name text check (char_length(upi_payee_name) <= 100),
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.blocks (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  name text not null check (char_length(name) between 1 and 40),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (society_id, name)
);
create index blocks_society_idx on public.blocks (society_id);

create table public.units (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  block_id uuid not null references public.blocks (id) on delete restrict,
  number text not null check (char_length(number) between 1 and 20),
  floor int,
  area_sqft int check (area_sqft is null or area_sqft between 50 and 50000),
  bhk smallint check (bhk is null or bhk between 0 and 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (society_id, block_id, number)
);
create index units_society_idx on public.units (society_id);
create index units_block_idx on public.units (block_id);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 120),
  email text check (char_length(email) <= 254),
  phone_hash text unique,
  preferred_lang text not null default 'en' check (preferred_lang in ('en', 'te', 'hi', 'ur')),
  large_text boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  profile_id uuid not null references public.profiles (id) on delete restrict,
  unit_id uuid references public.units (id) on delete restrict,
  relation public.relation_kind not null,
  status public.membership_status not null default 'pending',
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  start_at timestamptz,
  end_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One membership per person per flat (and one flat-less membership per person per society).
create unique index memberships_unit_uniq on public.memberships (society_id, profile_id, unit_id) where unit_id is not null;
create unique index memberships_no_unit_uniq on public.memberships (society_id, profile_id) where unit_id is null;
create index memberships_profile_idx on public.memberships (profile_id, society_id) where status = 'active';
create index memberships_society_idx on public.memberships (society_id, status);
create index memberships_unit_idx on public.memberships (unit_id);
create index memberships_approved_by_idx on public.memberships (approved_by);

create table public.membership_roles (
  membership_id uuid not null references public.memberships (id) on delete cascade,
  role public.role_code not null,
  created_at timestamptz not null default now(),
  primary key (membership_id, role)
);

create table public.role_permissions (
  role public.role_code not null,
  permission text not null,
  primary key (role, permission)
);

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  society_id uuid references public.societies (id) on delete restrict,
  purpose text not null check (char_length(purpose) <= 60),
  notice_version text not null,
  granted_at timestamptz not null default now(),
  withdrawn_at timestamptz
);
create index consents_profile_idx on public.consents (profile_id);
create index consents_society_idx on public.consents (society_id);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  society_id uuid references public.societies (id) on delete restrict,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id uuid,
  before jsonb,
  after jsonb,
  at timestamptz not null default now()
);
create index audit_log_society_idx on public.audit_log (society_id, at desc);

create trigger societies_updated_at before update on public.societies for each row execute function app.set_updated_at();
create trigger blocks_updated_at before update on public.blocks for each row execute function app.set_updated_at();
create trigger units_updated_at before update on public.units for each row execute function app.set_updated_at();
create trigger profiles_updated_at before update on public.profiles for each row execute function app.set_updated_at();
create trigger memberships_updated_at before update on public.memberships for each row execute function app.set_updated_at();

-- ---------------------------------------------------------------------------
-- Permission helpers (security definer: they read memberships without recursing through RLS)
-- ---------------------------------------------------------------------------
create function app.is_member(p_society uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.society_id = p_society
      and m.profile_id = (select auth.uid())
      and m.status = 'active'
  )
$$;

create function app.has_permission(p_society uuid, p_permission text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    join public.membership_roles r on r.membership_id = m.id
    join public.role_permissions p on p.role = r.role
    where m.society_id = p_society
      and m.profile_id = (select auth.uid())
      and m.status = 'active'
      and p.permission = p_permission
  )
$$;

create function app.my_units(p_society uuid) returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select m.unit_id from public.memberships m
  where m.society_id = p_society
    and m.profile_id = (select auth.uid())
    and m.status = 'active'
    and m.unit_id is not null
$$;

-- Committee members with members.view may see profiles of people in their society (pending included, to approve them).
create function app.can_view_profile(p_profile uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.memberships target
    where target.profile_id = p_profile
      and app.has_permission(target.society_id, 'members.view')
  )
$$;

create function app.membership_society(p_membership uuid) returns uuid
language sql stable security definer set search_path = ''
as $$ select society_id from public.memberships where id = p_membership $$;

-- Audit trail for membership, role and society changes (written as the table owner, so users can't forge or erase it).
create function app.audit_row() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_society uuid;
  v_id uuid;
begin
  if tg_table_name = 'membership_roles' then
    v_id := case when tg_op = 'DELETE' then old.membership_id else new.membership_id end;
    v_society := app.membership_society(v_id);
  elsif tg_table_name = 'societies' then
    v_id := case when tg_op = 'DELETE' then old.id else new.id end;
    v_society := v_id;
  else
    v_id := case when tg_op = 'DELETE' then old.id else new.id end;
    v_society := case when tg_op = 'DELETE' then old.society_id else new.society_id end;
  end if;
  insert into public.audit_log (society_id, actor_id, action, entity, entity_id, before, after)
  values (
    v_society, (select auth.uid()), lower(tg_op), tg_table_name, v_id,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return case when tg_op = 'DELETE' then old else new end;
end
$$;

create trigger memberships_audit after insert or update or delete on public.memberships for each row execute function app.audit_row();
create trigger membership_roles_audit after insert or delete on public.membership_roles for each row execute function app.audit_row();
create trigger societies_audit after update on public.societies for each row execute function app.audit_row();

-- A membership can't move between societies or people; status changes record who approved them.
create function app.guard_membership_update() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.society_id <> old.society_id or new.profile_id <> old.profile_id then
    raise exception 'membership society and person cannot change' using errcode = '42501';
  end if;
  if new.status <> old.status then
    new.approved_by := (select auth.uid());
    new.approved_at := now();
  end if;
  return new;
end
$$;
create trigger memberships_guard before update on public.memberships for each row execute function app.guard_membership_update();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.societies enable row level security;
alter table public.blocks enable row level security;
alter table public.units enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.membership_roles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.consents enable row level security;
alter table public.audit_log enable row level security;

-- societies: members read; managers update. Creating/deleting societies is platform-only (service role).
create policy societies_select on public.societies for select to authenticated
  using (app.is_member(id));
create policy societies_update on public.societies for update to authenticated
  using (app.has_permission(id, 'society.manage'))
  with check (app.has_permission(id, 'society.manage'));

-- blocks / units: members read; managers write.
create policy blocks_select on public.blocks for select to authenticated using (app.is_member(society_id));
create policy blocks_insert on public.blocks for insert to authenticated with check (app.has_permission(society_id, 'society.manage'));
create policy blocks_update on public.blocks for update to authenticated
  using (app.has_permission(society_id, 'society.manage')) with check (app.has_permission(society_id, 'society.manage'));
create policy blocks_delete on public.blocks for delete to authenticated using (app.has_permission(society_id, 'society.manage'));

create policy units_select on public.units for select to authenticated using (app.is_member(society_id));
create policy units_insert on public.units for insert to authenticated with check (app.has_permission(society_id, 'society.manage'));
create policy units_update on public.units for update to authenticated
  using (app.has_permission(society_id, 'society.manage')) with check (app.has_permission(society_id, 'society.manage'));
create policy units_delete on public.units for delete to authenticated using (app.has_permission(society_id, 'society.manage'));

-- profiles: your own; committee sees people in its society.
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or app.can_view_profile(id));
create policy profiles_insert on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- memberships: see your own; committee sees all in its society.
-- Anyone signed in may REQUEST to join (pending, as themselves); only approvers change memberships.
create policy memberships_select on public.memberships for select to authenticated
  using (profile_id = (select auth.uid()) or app.has_permission(society_id, 'members.view'));
create policy memberships_insert on public.memberships for insert to authenticated
  with check (
    profile_id = (select auth.uid())
    and status = 'pending'
    and approved_by is null
    and relation in ('owner', 'tenant', 'family', 'caretaker')
  );
create policy memberships_update on public.memberships for update to authenticated
  using (app.has_permission(society_id, 'members.approve'))
  with check (app.has_permission(society_id, 'members.approve'));

-- membership_roles: see your own roles; committee sees its society's; only role managers grant/revoke.
create policy membership_roles_select on public.membership_roles for select to authenticated
  using (
    exists (select 1 from public.memberships m where m.id = membership_id and m.profile_id = (select auth.uid()))
    or app.has_permission(app.membership_society(membership_id), 'members.view')
  );
create policy membership_roles_insert on public.membership_roles for insert to authenticated
  with check (app.has_permission(app.membership_society(membership_id), 'roles.manage'));
create policy membership_roles_delete on public.membership_roles for delete to authenticated
  using (app.has_permission(app.membership_society(membership_id), 'roles.manage'));

-- role_permissions: reference data, readable by everyone signed in; never writable by users.
create policy role_permissions_select on public.role_permissions for select to authenticated using (true);

-- consents: your own only.
create policy consents_select on public.consents for select to authenticated using (profile_id = (select auth.uid()));
create policy consents_insert on public.consents for insert to authenticated with check (profile_id = (select auth.uid()));
create policy consents_update on public.consents for update to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));

-- audit_log: read-only for those with audit.view; written only by triggers. No update/delete for anyone.
create policy audit_log_select on public.audit_log for select to authenticated
  using (society_id is not null and app.has_permission(society_id, 'audit.view'));

-- ---------------------------------------------------------------------------
-- Grants (RLS still decides which rows)
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
grant usage on schema public, app to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
revoke insert, update, delete on public.audit_log from authenticated;
revoke insert, update, delete on public.role_permissions from authenticated;
grant execute on all functions in schema app to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Reference data: role → permission matrix (week-1 subset of docs/specs/auth.md §7)
-- ---------------------------------------------------------------------------
insert into public.role_permissions (role, permission) values
  ('president', 'society.manage'), ('president', 'members.view'), ('president', 'members.approve'),
  ('president', 'roles.manage'), ('president', 'audit.view'), ('president', 'billing.manage'),
  ('president', 'payments.approve'), ('president', 'tickets.manage'), ('president', 'notices.manage'),
  ('secretary', 'society.manage'), ('secretary', 'members.view'), ('secretary', 'members.approve'),
  ('secretary', 'audit.view'), ('secretary', 'tickets.manage'), ('secretary', 'notices.manage'),
  ('treasurer', 'members.view'), ('treasurer', 'audit.view'), ('treasurer', 'billing.manage'),
  ('treasurer', 'payments.confirm'),
  ('committee_member', 'members.view'), ('committee_member', 'audit.view'),
  ('committee_member', 'tickets.manage'), ('committee_member', 'notices.manage'),
  ('facility_manager', 'tickets.manage'), ('facility_manager', 'notices.manage'),
  ('auditor', 'members.view'), ('auditor', 'audit.view');
