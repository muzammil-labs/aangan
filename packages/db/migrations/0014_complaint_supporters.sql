-- 0014: "Me too" on complaints. Instead of filing a duplicate, a resident adds their flat to an open common-area
-- complaint. The committee sees how many flats are affected, and the complaint's raiser is told when others join in.

create table public.ticket_supporters (
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  society_id uuid not null references public.societies (id) on delete cascade,
  unit_id uuid references public.units (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (ticket_id, profile_id)
);
create index ticket_supporters_profile_idx on public.ticket_supporters (profile_id);
create index ticket_supporters_society_idx on public.ticket_supporters (society_id);
create index ticket_supporters_unit_idx on public.ticket_supporters (unit_id);

alter table public.ticket_supporters enable row level security;

-- Anyone who can see the complaint can see who else is affected (by flat count in the app).
create policy ticket_supporters_select on public.ticket_supporters for select to authenticated
  using (app.can_view_ticket(ticket_id));
-- Writes go through support_ticket() only.

grant select on public.ticket_supporters to authenticated;
grant all on public.ticket_supporters to service_role;

-- Adds the caller to an open common-area complaint they can see (not their own). Returns the new supporter count.
create function public.support_ticket(p_ticket uuid) returns int
language plpgsql security definer set search_path = ''
as $$
declare
  t public.tickets%rowtype;
  v_uid uuid := (select auth.uid());
  v_unit uuid;
  v_count int;
begin
  select * into t from public.tickets where id = p_ticket;
  if t.id is null or not app.is_member(t.society_id) or not app.can_view_ticket(t.id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if t.area <> 'common' then raise exception 'not_common' using errcode = 'P0001'; end if;
  if t.status not in ('open', 'assigned', 'in_progress') then raise exception 'not_open' using errcode = 'P0001'; end if;
  if t.raised_by = v_uid then raise exception 'own_ticket' using errcode = 'P0001'; end if;

  select u into v_unit from app.my_units(t.society_id) as u limit 1;
  insert into public.ticket_supporters (ticket_id, profile_id, society_id, unit_id)
  values (t.id, v_uid, t.society_id, v_unit)
  on conflict (ticket_id, profile_id) do nothing;
  if not found then raise exception 'already_supported' using errcode = 'P0001'; end if;

  select count(*) into v_count from public.ticket_supporters where ticket_id = t.id;
  -- Tell the person who raised it, so they know it isn't just them.
  perform app.notify_profile(t.society_id, t.raised_by, 'ticket_supported',
    'Complaint #' || t.number || ': ' || v_count || case when v_count = 1 then ' more resident is' else ' more residents are' end || ' affected',
    'Others reported the same problem, so the committee can see how many flats it affects.', '/complaints/' || t.id);
  return v_count;
end
$$;

revoke execute on function public.support_ticket(uuid) from public, anon;
grant execute on function public.support_ticket(uuid) to authenticated, service_role;
