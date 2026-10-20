-- 0010: amenity booking (clubhouse, party hall, courts). Committee sets up amenities with opening hours and a slot length;
-- a flat books one slot at a time. The database guarantees no double-booking: bookings are written only by book_amenity(),
-- which serialises per amenity and checks overlap, hours, slot boundaries, the future, and a per-flat limit.

create table public.amenities (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  name text not null check (char_length(name) between 2 and 80),
  description text check (char_length(description) <= 500),
  open_time time not null default '06:00',
  close_time time not null default '22:00',
  slot_minutes smallint not null default 60 check (slot_minutes in (30, 60, 90, 120, 180, 240)),
  advance_days smallint not null default 14 check (advance_days between 1 and 60),
  active boolean not null default true,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  check (close_time > open_time)
);
create index amenities_society_idx on public.amenities (society_id) where active;
create index amenities_created_by_idx on public.amenities (created_by);
create trigger amenities_audit after insert or update on public.amenities for each row execute function app.audit_row();

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies (id) on delete restrict,
  amenity_id uuid not null references public.amenities (id) on delete restrict,
  unit_id uuid not null references public.units (id) on delete restrict,
  booked_by uuid not null references public.profiles (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid references public.profiles (id),
  check (ends_at > starts_at),
  check ((status = 'cancelled') = (cancelled_at is not null))
);
create index bookings_amenity_idx on public.bookings (amenity_id, starts_at) where status = 'confirmed';
create index bookings_society_idx on public.bookings (society_id);
create index bookings_unit_idx on public.bookings (unit_id, starts_at);
create index bookings_booked_by_idx on public.bookings (booked_by);
create index bookings_cancelled_by_idx on public.bookings (cancelled_by);
create trigger bookings_audit after insert or update on public.bookings for each row execute function app.audit_row();

alter table public.amenities enable row level security;
alter table public.bookings enable row level security;

create policy amenities_select on public.amenities for select to authenticated
  using (app.is_member(society_id) or app.has_permission(society_id, 'notices.manage'));
create policy amenities_insert on public.amenities for insert to authenticated
  with check (app.has_permission(society_id, 'notices.manage') and created_by = (select auth.uid()));
create policy amenities_update on public.amenities for update to authenticated
  using (app.has_permission(society_id, 'notices.manage'))
  with check (app.has_permission(society_id, 'notices.manage'));

-- Everyone in the society sees when an amenity is taken (and by which flat); nobody writes bookings directly.
create policy bookings_select on public.bookings for select to authenticated
  using (app.is_member(society_id) or app.has_permission(society_id, 'notices.manage'));

-- Book one slot for a flat the caller belongs to.
create function public.book_amenity(p_amenity uuid, p_unit uuid, p_start timestamptz, p_note text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  a public.amenities%rowtype;
  v_end timestamptz;
  v_local_start timestamp;
  v_local_end timestamp;
  v_minutes int;
  v_upcoming int;
  v_id uuid;
begin
  select * into a from public.amenities where id = p_amenity;
  if a.id is null or not a.active or not app.is_member(a.society_id) or p_unit not in (select app.my_units(a.society_id)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  v_end := p_start + make_interval(mins => a.slot_minutes);
  v_local_start := p_start at time zone 'Asia/Kolkata';
  v_local_end := v_end at time zone 'Asia/Kolkata';
  v_minutes := (extract(hour from v_local_start)::int * 60 + extract(minute from v_local_start)::int)
             - (extract(hour from a.open_time)::int * 60 + extract(minute from a.open_time)::int);

  if p_start <= now() then raise exception 'in_the_past' using errcode = 'P0001'; end if;
  if p_start > now() + make_interval(days => a.advance_days) then raise exception 'too_far_ahead' using errcode = 'P0001'; end if;
  if v_local_start::time < a.open_time or v_local_end::date <> v_local_start::date or v_local_end::time > a.close_time
     or v_minutes % a.slot_minutes <> 0 or extract(second from v_local_start) <> 0 then
    raise exception 'outside_hours' using errcode = 'P0001';
  end if;

  -- One booking at a time per amenity, so two flats can't both take the last slot.
  perform pg_advisory_xact_lock(hashtextextended(a.id::text, 0));
  if exists (select 1 from public.bookings b where b.amenity_id = a.id and b.status = 'confirmed' and b.starts_at < v_end and b.ends_at > p_start) then
    raise exception 'slot_taken' using errcode = 'P0001';
  end if;
  select count(*) into v_upcoming from public.bookings b
   where b.amenity_id = a.id and b.unit_id = p_unit and b.status = 'confirmed' and b.starts_at > now();
  if v_upcoming >= 3 then raise exception 'limit_reached' using errcode = 'P0001'; end if;

  insert into public.bookings (society_id, amenity_id, unit_id, booked_by, starts_at, ends_at, note)
  values (a.society_id, a.id, p_unit, (select auth.uid()), p_start, v_end, nullif(left(trim(p_note), 200), ''))
  returning id into v_id;
  return v_id;
end
$$;

-- Cancel a future booking: the person who made it, anyone in the same flat, or the committee (who notify the booker).
create function public.cancel_booking(p_booking uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  b public.bookings%rowtype;
  v_uid uuid := (select auth.uid());
  v_name text;
begin
  select * into b from public.bookings where id = p_booking for update;
  if b.id is null or not (b.booked_by = v_uid or b.unit_id in (select app.my_units(b.society_id)) or app.has_permission(b.society_id, 'notices.manage')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if b.status <> 'confirmed' then raise exception 'already_cancelled' using errcode = 'P0001'; end if;
  if b.starts_at <= now() then raise exception 'already_started' using errcode = 'P0001'; end if;
  update public.bookings set status = 'cancelled', cancelled_at = now(), cancelled_by = v_uid where id = b.id;
  if b.booked_by <> v_uid then
    select name into v_name from public.amenities where id = b.amenity_id;
    perform app.notify_profile(b.society_id, b.booked_by, 'booking_cancelled', 'Your booking was cancelled: ' || v_name,
      'The committee cancelled your booking on ' || to_char(b.starts_at at time zone 'Asia/Kolkata', 'DD Mon, HH12:MI AM') || '.', '/amenities');
  end if;
end
$$;

grant select, insert, update on public.amenities to authenticated;
grant select on public.bookings to authenticated;
grant all on public.amenities, public.bookings to service_role;
revoke execute on function public.book_amenity(uuid, uuid, timestamptz, text), public.cancel_booking(uuid) from public, anon;
grant execute on function public.book_amenity(uuid, uuid, timestamptz, text), public.cancel_booking(uuid) to authenticated, service_role;
