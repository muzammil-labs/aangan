-- 0022: vendor and maintenance-contract (AMC) register, and the society's emergency contacts.
-- Vendors: the committee keeps who services the lift, DG, water tank and the rest, with each contract's dates and
-- value, so renewals aren't missed and residents can see which contracts are running (transparency). Recording a
-- contract moves no money: payments to a vendor are still expenses, approved by a second person (0007).
-- Emergency contacts: the numbers residents need in a hurry (security desk, nearest hospital, lift rescue). The
-- national numbers (112 and the rest) are shown by the app above these and are not stored.

-- ---------------------------------------------------------------------------
-- Vendors and contracts
-- ---------------------------------------------------------------------------
create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  name text not null check (char_length(name) between 2 and 120),
  category text not null check (category in (
    'lift', 'generator', 'water_tank', 'water_supply', 'fire_safety', 'security', 'housekeeping', 'pest_control',
    'garden', 'cctv', 'electrical', 'plumbing', 'other')),
  phone text check (phone ~ '^\+?[0-9 ]{8,16}$'),
  gstin text check (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  amc_start date,
  amc_end date,
  contract_paise bigint check (contract_paise >= 0 and contract_paise <= 100000000000),
  document_id uuid references public.documents (id) on delete set null,
  notes text check (char_length(notes) <= 300),
  active boolean not null default true,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (amc_end is null or amc_start is null or amc_end >= amc_start),
  -- A contract has an end date; a value or start date alone gives nothing to track.
  check (amc_end is not null or (amc_start is null and contract_paise is null))
);
create index vendors_society_idx on public.vendors (society_id, amc_end);
create index vendors_document_idx on public.vendors (document_id);
create index vendors_created_by_idx on public.vendors (created_by);
create trigger vendors_updated_at before update on public.vendors for each row execute function app.set_updated_at();
create trigger vendors_audit after insert or update on public.vendors for each row execute function app.audit_row();

-- The contract document (Documents, 0009) must belong to the same society. Security definer so the check sees the
-- document even where the caller's own policies wouldn't.
create function app.vendor_document_same_society() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.document_id is not null and not exists (
    select 1 from public.documents d where d.id = new.document_id and d.society_id = new.society_id
  ) then
    raise exception 'document_other_society' using errcode = '23514';
  end if;
  return new;
end
$$;
create trigger vendors_document_check before insert or update of document_id, society_id on public.vendors
  for each row execute function app.vendor_document_same_society();

alter table public.vendors enable row level security;

-- Every member may read the register (which contracts run, until when, for how much); the treasurer, president and
-- secretary keep it.
create policy vendors_select on public.vendors for select to authenticated
  using (app.is_member(society_id));
create policy vendors_insert on public.vendors for insert to authenticated
  with check (
    (app.has_permission(society_id, 'billing.manage') or app.has_permission(society_id, 'society.manage'))
    and created_by = (select auth.uid())
  );
create policy vendors_update on public.vendors for update to authenticated
  using (app.has_permission(society_id, 'billing.manage') or app.has_permission(society_id, 'society.manage'))
  with check (app.has_permission(society_id, 'billing.manage') or app.has_permission(society_id, 'society.manage'));
-- No delete: a vendor that's gone is marked inactive, so the history stays.

-- ---------------------------------------------------------------------------
-- Emergency contacts
-- ---------------------------------------------------------------------------
create table public.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  kind text not null check (kind in (
    'security_desk', 'hospital', 'ambulance', 'doctor', 'fire', 'police', 'lift_rescue', 'electricity', 'water',
    'gas', 'plumber', 'electrician', 'committee', 'other')),
  name text not null check (char_length(name) between 2 and 80),
  -- Short service numbers (108, 1912) are allowed, unlike staff and vendor phones.
  phone text not null check (phone ~ '^\+?[0-9 ]{3,16}$'),
  available_24x7 boolean not null default false,
  sort smallint not null default 100 check (sort between 0 and 999),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index emergency_contacts_society_idx on public.emergency_contacts (society_id, sort);
create trigger emergency_contacts_updated_at before update on public.emergency_contacts for each row execute function app.set_updated_at();
create trigger emergency_contacts_audit after insert or update or delete on public.emergency_contacts for each row execute function app.audit_row();

alter table public.emergency_contacts enable row level security;

create policy emergency_contacts_select on public.emergency_contacts for select to authenticated
  using (app.is_member(society_id));
create policy emergency_contacts_write on public.emergency_contacts for all to authenticated
  using (app.has_permission(society_id, 'society.manage') or app.has_permission(society_id, 'tickets.manage'))
  with check (app.has_permission(society_id, 'society.manage') or app.has_permission(society_id, 'tickets.manage'));

grant select, insert, update on public.vendors to authenticated;
grant select, insert, update, delete on public.emergency_contacts to authenticated;
grant all on public.vendors, public.emergency_contacts to service_role;
revoke execute on function app.vendor_document_same_society() from public, anon, authenticated;
