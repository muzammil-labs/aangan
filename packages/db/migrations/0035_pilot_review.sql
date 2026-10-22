-- 0035: the pilot's day-30 numbers (milestone 8, remaining-work T9).
-- One read-only function that answers, for one society and a period, the questions the PRD's success metrics ask:
-- how many households joined, how much of the maintenance was paid by its due date, how fast complaints were fixed
-- and how many closed with an after photo, how many flats were active this week, and how the first two compare with
-- the baseline the committee handed over (0018). Counts only: no names, no per-person activity. Service role only;
-- the platform-admin page calls it after checking who is asking.

create function public.pilot_review(p_society uuid, p_from date, p_to date, p_now timestamptz default now()) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_units int;
  v_joined int;
  v_raised int;
  v_on_time int;
  v_paid int;
  v_complaints int;
  v_fixed int;
  v_median numeric;
  v_with_photo int;
  v_active int;
  v_base public.society_baselines%rowtype;
begin
  if p_to < p_from or p_to - p_from > 400 then raise exception 'bad_period' using errcode = 'P0001'; end if;

  select count(*) into v_units from public.units where society_id = p_society;
  select count(distinct m.unit_id) into v_joined from public.memberships m
   where m.society_id = p_society and m.status = 'active' and m.unit_id is not null;

  -- Maintenance invoices due in the period; "on time" = fully paid, every payment received on or before the due date.
  select count(*),
         count(*) filter (where i.paid_paise >= i.total_paise),
         count(*) filter (where i.paid_paise >= i.total_paise and not exists (
           select 1 from public.payment_allocations a join public.payments p on p.id = a.payment_id
            where a.invoice_id = i.id and p.received_on > i.due_date))
    into v_raised, v_paid, v_on_time
    from public.invoices i
   where i.society_id = p_society and i.kind = 'maintenance' and i.due_date between p_from and p_to;

  select count(*) into v_complaints from public.tickets t
   where t.society_id = p_society and t.created_at >= p_from and t.created_at < p_to + 1;
  select count(*), percentile_cont(0.5) within group (order by extract(epoch from (t.resolved_at - t.created_at)) / 86400.0)
    into v_fixed, v_median
    from public.tickets t
   where t.society_id = p_society and t.created_at >= p_from and t.created_at < p_to + 1 and t.resolved_at is not null;
  select count(*) into v_with_photo from public.tickets t
   where t.society_id = p_society and t.created_at >= p_from and t.created_at < p_to + 1 and t.resolved_at is not null
     and exists (select 1 from public.ticket_media tm where tm.ticket_id = t.id and tm.kind = 'after');

  -- Flats that did something in the last 7 days: raised a complaint, submitted a payment, voted or booked.
  select count(distinct u) into v_active from (
    select unit_id as u from public.tickets where society_id = p_society and unit_id is not null and created_at > p_now - interval '7 days'
    union all select unit_id from public.utr_submissions where society_id = p_society and created_at > p_now - interval '7 days'
    union all select unit_id from public.poll_votes where society_id = p_society and voted_at > p_now - interval '7 days'
    union all select unit_id from public.bookings where society_id = p_society and created_at > p_now - interval '7 days'
  ) x;

  select * into v_base from public.society_baselines where society_id = p_society;

  return jsonb_build_object(
    'period', jsonb_build_object('from', p_from, 'to', p_to),
    'households', jsonb_build_object('flats', v_units, 'joined', v_joined, 'active_7d', v_active),
    'dues', jsonb_build_object('invoices', v_raised, 'paid', v_paid, 'paid_on_time', v_on_time),
    'complaints', jsonb_build_object('raised', v_complaints, 'fixed', v_fixed,
                                     'median_days_to_fix', case when v_median is null then null else round(v_median, 1) end,
                                     'fixed_with_after_photo', v_with_photo),
    'baseline', case when v_base.id is null then null else jsonb_build_object(
      'invoices_raised', v_base.invoices_raised, 'paid_by_due_date', v_base.paid_by_due_date,
      'complaints_raised', v_base.complaints_raised, 'median_days_to_fix', v_base.median_days_to_fix,
      'period_start', v_base.period_start, 'period_end', v_base.period_end, 'source', v_base.source) end
  );
end
$$;
revoke execute on function public.pilot_review(uuid, date, date, timestamptz) from public, anon, authenticated;
grant execute on function public.pilot_review(uuid, date, date, timestamptz) to service_role;
