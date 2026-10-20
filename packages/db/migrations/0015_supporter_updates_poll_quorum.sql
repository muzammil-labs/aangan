-- 0015: two ideas adopted from civic and community tools.
-- 1. Residents who said "me too" on a complaint get its updates (assigned, work started, fixed, confirmed, reopened,
--    escalated), the way FixMyStreet subscribers follow a report. Done with a trigger on the timeline, so every path
--    that records an event (update_ticket, close_ticket, escalation) notifies them without being changed.
-- 2. Polls can require a quorum (a minimum share of flats voting), as Loomio does, for AGM-style resolutions.

create function app.notify_ticket_supporters() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  t public.tickets%rowtype;
  v_title text;
  s record;
begin
  if new.kind not in ('assigned', 'status', 'closed', 'reopened', 'escalated') then return new; end if;
  select * into t from public.tickets where id = new.ticket_id;
  v_title := 'Complaint #' || t.number || ' you joined: ' ||
    case
      when new.kind = 'assigned' then 'assigned to ' || coalesce(new.data ->> 'staff', 'staff')
      when new.kind = 'status' and new.data ->> 'status' = 'in_progress' then 'work started'
      when new.kind = 'status' and new.data ->> 'status' = 'resolved' then 'marked fixed'
      when new.kind = 'closed' then 'confirmed fixed'
      when new.kind = 'reopened' then 'reopened'
      when new.kind = 'escalated' then 'escalated to the committee'
      else 'updated'
    end;
  for s in
    select profile_id from public.ticket_supporters
     where ticket_id = new.ticket_id and profile_id is distinct from new.actor_id
  loop
    perform app.notify_profile(t.society_id, s.profile_id, 'ticket_supported_update', v_title, new.note, '/complaints/' || t.id);
  end loop;
  return new;
end
$$;
create trigger ticket_events_notify_supporters after insert on public.ticket_events
  for each row execute function app.notify_ticket_supporters();

alter table public.polls add column quorum_percent smallint check (quorum_percent between 1 and 100);

-- Same rules as 0011 (counts hidden until your flat votes or the poll closes), now with the quorum outcome.
create or replace function public.poll_results(p_poll uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  p public.polls%rowtype;
  v_closed boolean;
  v_voted boolean;
  v_counts jsonb;
  v_total bigint;
  v_votes bigint;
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
  select count(*) into v_total from public.units u where u.society_id = p.society_id;
  select count(*) into v_votes from public.poll_votes v where v.poll_id = p.id;
  return jsonb_build_object(
    'closed', v_closed,
    'voted', v_voted,
    'flats_total', v_total,
    'flats_voted', v_votes,
    'counts', v_counts,
    'quorum_percent', p.quorum_percent,
    'quorum_met', case when p.quorum_percent is null then null else v_votes * 100 >= p.quorum_percent * v_total end
  );
end
$$;
