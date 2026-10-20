-- 0012: complaint escalation. When an open complaint passes its fix-by time, the committee members who manage complaints
-- are alerted, the resident is told it was escalated, and the timeline records it. Each complaint is escalated once.
-- Runs every 15 minutes through pg_cron where the database has it (Supabase); elsewhere (tests) the function is called directly.

alter table public.tickets add column escalated_at timestamptz;
create index tickets_overdue_idx on public.tickets (sla_due_at) where escalated_at is null and status in ('open', 'assigned', 'in_progress');

alter table public.ticket_events drop constraint ticket_events_kind_check;
alter table public.ticket_events add constraint ticket_events_kind_check
  check (kind in ('created', 'assigned', 'status', 'comment', 'reopened', 'closed', 'photo', 'escalated'));

-- Escalates every open complaint that has passed its deadline and hasn't been escalated yet. Returns how many it escalated.
create function app.escalate_overdue_tickets() returns int
language plpgsql security definer set search_path = ''
as $$
declare
  t record;
  n int := 0;
begin
  for t in
    select id, society_id, number, title, raised_by, sla_due_at
      from public.tickets
     where escalated_at is null
       and status in ('open', 'assigned', 'in_progress')
       and sla_due_at < now()
     order by sla_due_at
     for update skip locked
  loop
    update public.tickets set escalated_at = now() where id = t.id;
    insert into public.ticket_events (society_id, ticket_id, actor_id, kind, note, data)
    values (t.society_id, t.id, null, 'escalated', 'Fix-by time passed. The committee has been alerted.', jsonb_build_object('due', t.sla_due_at));
    perform app.notify_permission(t.society_id, 'tickets.manage', null, 'ticket_overdue',
      'Overdue: complaint #' || t.number || ' ' || left(t.title, 120),
      'It was due ' || to_char(t.sla_due_at at time zone 'Asia/Kolkata', 'DD Mon, HH12:MI AM') || '. Assign someone or update the resident.',
      '/complaints/' || t.id);
    perform app.notify_profile(t.society_id, t.raised_by, 'ticket_escalated',
      'Complaint #' || t.number || ' was escalated',
      'It passed its fix-by time, so the committee has been alerted.', '/complaints/' || t.id);
    n := n + 1;
  end loop;
  return n;
end
$$;

-- Only the scheduler (or the service role) runs it; signed-in users can't trigger escalations.
revoke execute on function app.escalate_overdue_tickets() from public, anon, authenticated;
grant execute on function app.escalate_overdue_tickets() to service_role;

-- Schedule it where pg_cron is available. Never fails the migration: without pg_cron (tests, local Postgres) it's skipped.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('aangan-escalate-overdue', '*/15 * * * *', 'select app.escalate_overdue_tickets()');
  end if;
exception when others then
  raise notice 'pg_cron not scheduled: %', sqlerrm;
end
$$;
