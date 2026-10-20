-- 0011: hardening from the security review of 0006-0010.
-- 1. documents: a committee member can no longer point a row at another society's file or rewrite who uploaded it.
-- 2. amenities: only the descriptive columns can be edited, so an amenity can't be moved between societies.
-- 3. cancel_booking: the booker must still be an active member.
-- 4. polls: the ballot is secret in the schema itself (no voter column), and nobody sees running tallies before they vote.
-- 5. dates and poll option sizes are validated by the database, not only by the app.

-- 1. documents ---------------------------------------------------------------------------------------------
drop policy documents_insert on public.documents;
create policy documents_insert on public.documents for insert to authenticated
  with check (
    app.has_permission(society_id, 'notices.manage')
    and uploaded_by = (select auth.uid())
    and deleted_at is null
    and path like society_id::text || '/%'
  );
revoke update on public.documents from authenticated;
grant update (title, category, deleted_at) on public.documents to authenticated;

-- 2. amenities ---------------------------------------------------------------------------------------------
revoke update on public.amenities from authenticated;
grant update (name, description, open_time, close_time, slot_minutes, advance_days, active) on public.amenities to authenticated;

-- 3. cancel_booking ----------------------------------------------------------------------------------------
create or replace function public.cancel_booking(p_booking uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  b public.bookings%rowtype;
  v_uid uuid := (select auth.uid());
  v_name text;
begin
  select * into b from public.bookings where id = p_booking for update;
  if b.id is null or not app.is_member(b.society_id)
     or not (b.booked_by = v_uid or b.unit_id in (select app.my_units(b.society_id)) or app.has_permission(b.society_id, 'notices.manage')) then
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

-- 4. polls: secret ballot by design ---------------------------------------------------------------------------
-- A vote now records only which flat voted (one per flat) and which option. Who cast it is not stored.
alter table public.poll_votes drop column voted_by;

create or replace function public.cast_vote(p_poll uuid, p_unit uuid, p_option int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare p public.polls%rowtype;
begin
  select * into p from public.polls where id = p_poll;
  if p.id is null or not app.is_member(p.society_id) or p_unit not in (select app.my_units(p.society_id)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p.closed_at is not null or p.closes_at <= now() then raise exception 'poll_closed' using errcode = 'P0001'; end if;
  if p_option is null or p_option < 0 or p_option >= array_length(p.options, 1) then raise exception 'bad_option' using errcode = 'P0001'; end if;

  insert into public.poll_votes (poll_id, unit_id, society_id, option_index)
  values (p.id, p_unit, p.society_id, p_option)
  on conflict (poll_id, unit_id) do nothing;
  if not found then raise exception 'already_voted' using errcode = 'P0001'; end if;
end
$$;

-- Members can see which of their own flats have voted, but not what was chosen. Only poll_results() reveals counts.
revoke select on public.poll_votes from authenticated;
grant select (poll_id, unit_id, society_id, voted_at) on public.poll_votes to authenticated;

-- Counts are hidden from everyone, committee included, until your own flat has voted or the poll is over.
create or replace function public.poll_results(p_poll uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  p public.polls%rowtype;
  v_closed boolean;
  v_voted boolean;
  v_counts jsonb;
begin
  select * into p from public.polls where id = p_poll;
  if p.id is null or not app.is_member(p.society_id) then raise exception 'not_allowed' using errcode = '42501'; end if;
  v_closed := p.closed_at is not null or p.closes_at <= now();
  v_voted := exists (select 1 from public.poll_votes v where v.poll_id = p.id and v.unit_id in (select app.my_units(p.society_id)));
  if v_closed or v_voted then
    select coalesce(jsonb_agg(coalesce(c.n, 0) order by o.i), '[]'::jsonb) into v_counts
    from generate_series(0, array_length(p.options, 1) - 1) as o(i)
    left join (select option_index, count(*) as n from public.poll_votes where poll_id = p.id group by option_index) c on c.option_index = o.i;
  end if;
  return jsonb_build_object(
    'closed', v_closed,
    'voted', v_voted,
    'flats_total', (select count(*) from public.units u where u.society_id = p.society_id),
    'flats_voted', (select count(*) from public.poll_votes v where v.poll_id = p.id),
    'counts', v_counts
  );
end
$$;

-- 5. validation in the database ---------------------------------------------------------------------------------
create function app.poll_options_ok(p_options text[]) returns boolean
language sql immutable
as $$ select not exists (select 1 from unnest(p_options) o where char_length(btrim(o)) = 0 or char_length(o) > 100) $$;
alter table public.polls add constraint polls_options_valid check (app.poll_options_ok(options));
alter table public.expenses add constraint expenses_date_sane check (spent_on <= current_date + 1 and spent_on >= date '2000-01-01');
alter table public.offline_payments add constraint offline_payments_date_sane check (received_on <= current_date + 1 and received_on >= date '2000-01-01');
