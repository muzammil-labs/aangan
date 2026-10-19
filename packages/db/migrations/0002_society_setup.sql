-- 0002: society setup — invite codes, flat contacts (auto-approval), opening balances,
-- pending role grants (admin adds a president by email), and the join / approve / import functions.
-- Spec: docs/one-week-build.md (day 2), docs/specs/auth.md §6, docs/specs/payments.md §2.0.
-- All functions below are SECURITY DEFINER and check permissions themselves; they're the only way
-- the app performs these multi-step operations, so each runs as one transaction.

-- ---------------------------------------------------------------------------
-- Invite codes (12 hex chars from a random UUID; joining still needs approval or a contact match)
-- ---------------------------------------------------------------------------
alter table public.societies
  add column invite_code text not null default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
alter table public.societies add constraint societies_invite_code_key unique (invite_code);

-- ---------------------------------------------------------------------------
-- Flat contacts from the committee's import: a resident whose login email matches is approved automatically
-- ---------------------------------------------------------------------------
create table public.unit_contacts (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  unit_id uuid not null references public.units (id) on delete cascade,
  name text check (char_length(name) <= 120),
  email text check (email is null or (char_length(email) <= 254 and email = lower(email))),
  phone text check (phone is null or phone ~ '^\+?[0-9 ]{8,16}$'),
  relation public.relation_kind not null default 'owner',
  created_at timestamptz not null default now(),
  unique (unit_id, email)
);
create index unit_contacts_society_idx on public.unit_contacts (society_id);
create index unit_contacts_email_idx on public.unit_contacts (email) where email is not null;

-- ---------------------------------------------------------------------------
-- Opening balances: dues (positive) or advances (negative) per flat on the day the society starts.
-- Locked once the treasurer signs them off; day 4 posts them to the ledger.
-- ---------------------------------------------------------------------------
create table public.opening_balances (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  unit_id uuid not null unique references public.units (id) on delete restrict,
  amount_paise bigint not null check (amount_paise between -100000000000 and 100000000000),
  as_of date not null default current_date,
  note text check (char_length(note) <= 200),
  imported_by uuid references public.profiles (id),
  signed_off_by uuid references public.profiles (id),
  signed_off_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index opening_balances_society_idx on public.opening_balances (society_id);
create index opening_balances_imported_by_idx on public.opening_balances (imported_by);
create index opening_balances_signed_off_by_idx on public.opening_balances (signed_off_by);
create trigger opening_balances_updated_at before update on public.opening_balances for each row execute function app.set_updated_at();
create trigger opening_balances_audit after insert or update or delete on public.opening_balances for each row execute function app.audit_row();

create function app.guard_opening_balance() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.signed_off_at is not null then
    raise exception 'opening balances are locked after sign-off; use an adjustment instead' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end
$$;
create trigger opening_balances_lock before update or delete on public.opening_balances for each row execute function app.guard_opening_balance();

-- ---------------------------------------------------------------------------
-- Role grants waiting for someone to sign up (e.g. the platform admin adds the first president by email)
-- ---------------------------------------------------------------------------
create table public.pending_role_grants (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete cascade,
  email text not null check (email = lower(email) and char_length(email) <= 254),
  role public.role_code not null,
  created_by uuid references public.profiles (id),
  claimed_by uuid references public.profiles (id),
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (society_id, email, role)
);
create index pending_role_grants_society_idx on public.pending_role_grants (society_id);
create index pending_role_grants_email_idx on public.pending_role_grants (email) where claimed_at is null;
create index pending_role_grants_created_by_idx on public.pending_role_grants (created_by);
create index pending_role_grants_claimed_by_idx on public.pending_role_grants (claimed_by);

-- ---------------------------------------------------------------------------
-- Row-level security for the new tables
-- ---------------------------------------------------------------------------
alter table public.unit_contacts enable row level security;
alter table public.opening_balances enable row level security;
alter table public.pending_role_grants enable row level security;

create policy unit_contacts_select on public.unit_contacts for select to authenticated
  using (app.has_permission(society_id, 'members.view'));
create policy unit_contacts_write on public.unit_contacts for all to authenticated
  using (app.has_permission(society_id, 'society.manage'))
  with check (app.has_permission(society_id, 'society.manage'));

-- Residents see their own flat's opening balance; billing roles see and edit all (until signed off).
create policy opening_balances_select on public.opening_balances for select to authenticated
  using (unit_id in (select app.my_units(society_id)) or app.has_permission(society_id, 'billing.manage'));
create policy opening_balances_write on public.opening_balances for all to authenticated
  using (app.has_permission(society_id, 'billing.manage'))
  with check (app.has_permission(society_id, 'billing.manage'));

create policy pending_role_grants_select on public.pending_role_grants for select to authenticated
  using (app.has_permission(society_id, 'roles.manage'));
create policy pending_role_grants_write on public.pending_role_grants for all to authenticated
  using (app.has_permission(society_id, 'roles.manage'))
  with check (app.has_permission(society_id, 'roles.manage'));

grant select, insert, update, delete on public.unit_contacts, public.opening_balances, public.pending_role_grants to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create function app.current_email() returns text
language sql stable security definer set search_path = ''
as $$ select lower(email) from auth.users where id = (select auth.uid()) $$;

-- ---------------------------------------------------------------------------
-- Joining (callable by any signed-in user who has the invite code)
-- ---------------------------------------------------------------------------
create function public.society_for_invite(p_code text)
returns table (society_id uuid, society_name text)
language sql stable security definer set search_path = ''
as $$ select s.id, s.name from public.societies s where s.invite_code = p_code and s.status <> 'closed' $$;

create function public.units_for_invite(p_code text)
returns table (unit_id uuid, block_name text, unit_number text)
language sql stable security definer set search_path = ''
as $$
  select u.id, b.name, u.number
  from public.societies s
  join public.units u on u.society_id = s.id
  join public.blocks b on b.id = u.block_id
  where s.invite_code = p_code and s.status <> 'closed'
  order by b.sort_order, b.name, u.number
$$;

create function public.request_join(p_code text, p_unit uuid, p_relation public.relation_kind)
returns public.membership_status
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_society uuid;
  v_existing public.membership_status;
  v_auto boolean;
  v_membership uuid;
begin
  if v_user is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles where id = v_user) then
    raise exception 'profile_required' using errcode = 'P0001';
  end if;
  if p_relation not in ('owner', 'tenant', 'family', 'caretaker') then
    raise exception 'invalid_relation' using errcode = 'P0001';
  end if;

  select id into v_society from public.societies where invite_code = p_code and status <> 'closed';
  if v_society is null then raise exception 'invalid_invite' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.units where id = p_unit and society_id = v_society) then
    raise exception 'invalid_unit' using errcode = 'P0001';
  end if;

  select status into v_existing from public.memberships
  where society_id = v_society and profile_id = v_user and unit_id = p_unit;
  if v_existing is not null then return v_existing; end if;

  v_auto := exists (
    select 1 from public.unit_contacts c
    where c.unit_id = p_unit and c.email is not null and c.email = app.current_email()
  );

  insert into public.memberships (society_id, profile_id, unit_id, relation, status, approved_at)
  values (v_society, v_user, p_unit, p_relation,
          case when v_auto then 'active'::public.membership_status else 'pending'::public.membership_status end,
          case when v_auto then now() end)
  returning id into v_membership;

  if v_auto then
    insert into public.membership_roles (membership_id, role) values (v_membership, 'resident');
    return 'active';
  end if;
  return 'pending';
end
$$;

-- ---------------------------------------------------------------------------
-- Approvals (committee)
-- ---------------------------------------------------------------------------
create function public.decide_membership(p_membership uuid, p_approve boolean)
returns public.membership_status
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.memberships%rowtype;
  v_status public.membership_status := case when p_approve then 'active'::public.membership_status else 'rejected'::public.membership_status end;
begin
  select * into v_row from public.memberships where id = p_membership for update;
  if v_row.id is null or not app.has_permission(v_row.society_id, 'members.approve') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_row.status <> 'pending' then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;

  update public.memberships set status = v_status where id = p_membership;  -- guard trigger records approver
  if p_approve and v_row.unit_id is not null then
    insert into public.membership_roles (membership_id, role) values (p_membership, 'resident') on conflict do nothing;
  end if;
  return v_status;
end
$$;

-- ---------------------------------------------------------------------------
-- Flat import (committee): blocks, flats, contacts and opening balances in one transaction.
-- p_rows: [{block, number, floor?, area_sqft?, bhk?, contact_name?, contact_email?, contact_phone?,
--           relation?, opening_paise?, as_of?}] — already validated by @aangan/core; constraints re-check.
-- ---------------------------------------------------------------------------
create function public.import_units(p_society uuid, p_rows jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  r jsonb;
  v_block uuid;
  v_unit uuid;
  v_inserted boolean;
  n_blocks int := 0; n_new int := 0; n_updated int := 0; n_contacts int := 0; n_balances int := 0; n_locked int := 0;
begin
  if not app.has_permission(p_society, 'society.manage') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 5000 then
    raise exception 'invalid_rows' using errcode = 'P0001';
  end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    insert into public.blocks (society_id, name) values (p_society, r->>'block')
    on conflict (society_id, name) do nothing;
    if found then n_blocks := n_blocks + 1; end if;
    select id into v_block from public.blocks where society_id = p_society and name = r->>'block';

    insert into public.units (society_id, block_id, number, floor, area_sqft, bhk)
    values (p_society, v_block, r->>'number', (r->>'floor')::int, (r->>'area_sqft')::int, (r->>'bhk')::smallint)
    on conflict (society_id, block_id, number) do update
      set floor = coalesce(excluded.floor, public.units.floor),
          area_sqft = coalesce(excluded.area_sqft, public.units.area_sqft),
          bhk = coalesce(excluded.bhk, public.units.bhk)
    returning id, (xmax = 0) into v_unit, v_inserted;
    if v_inserted then n_new := n_new + 1; else n_updated := n_updated + 1; end if;

    if coalesce(r->>'contact_email', '') <> '' or coalesce(r->>'contact_phone', '') <> '' then
      insert into public.unit_contacts (society_id, unit_id, name, email, phone, relation)
      values (p_society, v_unit, nullif(r->>'contact_name', ''), nullif(lower(r->>'contact_email'), ''),
              nullif(r->>'contact_phone', ''), coalesce((r->>'relation')::public.relation_kind, 'owner'))
      on conflict (unit_id, email) do update set name = excluded.name, phone = excluded.phone, relation = excluded.relation;
      n_contacts := n_contacts + 1;
    end if;

    if r ? 'opening_paise' and r->>'opening_paise' is not null then
      if exists (select 1 from public.opening_balances where unit_id = v_unit and signed_off_at is not null) then
        n_locked := n_locked + 1;
      else
        insert into public.opening_balances (society_id, unit_id, amount_paise, as_of, imported_by)
        values (p_society, v_unit, (r->>'opening_paise')::bigint, coalesce((r->>'as_of')::date, current_date), v_user)
        on conflict (unit_id) do update set amount_paise = excluded.amount_paise, as_of = excluded.as_of, imported_by = excluded.imported_by;
        n_balances := n_balances + 1;
      end if;
    end if;
  end loop;

  return jsonb_build_object('blocks_created', n_blocks, 'units_created', n_new, 'units_updated', n_updated,
                            'contacts', n_contacts, 'balances', n_balances, 'balances_locked', n_locked);
end
$$;

create function public.sign_off_opening_balances(p_society uuid)
returns int
language plpgsql security definer set search_path = ''
as $$
declare n int;
begin
  if not app.has_permission(p_society, 'billing.manage') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.opening_balances
     set signed_off_by = (select auth.uid()), signed_off_at = now()
   where society_id = p_society and signed_off_at is null;
  get diagnostics n = row_count;
  return n;
end
$$;

create function public.regenerate_invite(p_society uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare v_code text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
begin
  if not app.has_permission(p_society, 'society.manage') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.societies set invite_code = v_code where id = p_society;
  return v_code;
end
$$;

-- ---------------------------------------------------------------------------
-- Claiming role grants: after signing up, a person whose email was granted a role becomes an active
-- member of that society with that role (how the first president gets in).
-- ---------------------------------------------------------------------------
create function public.claim_role_grants()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_email text := app.current_email();
  g record;
  v_membership uuid;
  n int := 0;
begin
  if v_user is null or v_email is null or not exists (select 1 from public.profiles where id = v_user) then
    return 0;
  end if;
  for g in select * from public.pending_role_grants where email = v_email and claimed_at is null for update loop
    select id into v_membership from public.memberships
     where society_id = g.society_id and profile_id = v_user and unit_id is null;
    if v_membership is null then
      insert into public.memberships (society_id, profile_id, relation, status, approved_at)
      values (g.society_id, v_user, 'none', 'active', now())
      returning id into v_membership;
    else
      update public.memberships set status = 'active' where id = v_membership and status <> 'active';
    end if;
    insert into public.membership_roles (membership_id, role) values (v_membership, g.role) on conflict do nothing;
    update public.pending_role_grants set claimed_by = v_user, claimed_at = now() where id = g.id;
    n := n + 1;
  end loop;
  return n;
end
$$;

-- Functions are executable by PUBLIC by default; restrict to signed-in users.
revoke execute on function
  public.society_for_invite(text), public.units_for_invite(text), public.request_join(text, uuid, public.relation_kind),
  public.decide_membership(uuid, boolean), public.import_units(uuid, jsonb), public.sign_off_opening_balances(uuid),
  public.regenerate_invite(uuid), public.claim_role_grants(), app.current_email()
from public, anon;
grant execute on function
  public.society_for_invite(text), public.units_for_invite(text), public.request_join(text, uuid, public.relation_kind),
  public.decide_membership(uuid, boolean), public.import_units(uuid, jsonb), public.sign_off_opening_balances(uuid),
  public.regenerate_invite(uuid), public.claim_role_grants(), app.current_email()
to authenticated, service_role;
