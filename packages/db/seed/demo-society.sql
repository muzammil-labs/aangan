-- Demo society "Lakeview Residency" for sales walkthroughs (docs/runbooks/demo-society.md).
-- 3 blocks × 40 flats = 120 flats, a committee, staff, arrears, this month's invoices, payments
-- (some still waiting for the treasurer), complaints in every state, and notices.
--
-- Everything goes through the same database functions the app uses (run_invoices, confirm_utr,
-- update_ticket, …), acting as the president, treasurer or resident, so the ledger is genuinely right.
-- The functions are defined in pg_temp: they exist only for this session and leave nothing behind.
-- Usage: run this file, then  select pg_temp.seed_demo_society(president, treasurer, resident, upi_or_null);

create or replace function pg_temp.act_as(p_user uuid) returns void
language sql as $$
  select set_config('request.jwt.claim.sub', p_user::text, true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

create or replace function pg_temp.seed_demo_society(p_president uuid, p_treasurer uuid, p_resident uuid, p_upi text default null)
returns uuid
language plpgsql
as $$
declare
  v_soc uuid;
  v_block uuid;
  v_member uuid;
  v_pres_unit uuid;
  v_res_unit uuid;
  v_period date := date_trunc('month', now())::date;
  v_plumber uuid; v_electrician uuid; v_housekeeping uuid; v_security uuid; v_lift uuid;
  v_ticket uuid;
  v_sub uuid;
  v_exp record;
  v_exp_id uuid;
  b text;
  f int;
  n int;
  i int := 0;
  paid int := 0;
  inv record;
  m record;
begin
  if exists (select 1 from public.societies where slug = 'lakeview-residency') then
    raise exception 'demo_exists' using hint = 'Lakeview Residency is already seeded in this database.';
  end if;

  -- People: the three demo logins, with the consent the welcome screen would record.
  insert into public.profiles (id, full_name, email)
  select x.id, x.name, (select u.email from auth.users u where u.id = x.id)
    from (values (p_president, 'Asha Reddy'), (p_treasurer, 'Tariq Khan'), (p_resident, 'Ravi Kumar')) as x(id, name)
  on conflict (id) do nothing;
  insert into public.consents (profile_id, purpose, notice_version)
  select x.id, 'privacy_notice', 'demo-seed'
    from (values (p_president), (p_treasurer), (p_resident)) as x(id)
   where not exists (select 1 from public.consents c where c.profile_id = x.id and c.purpose = 'privacy_notice');

  -- The society. No UPI ID unless one is passed in: a made-up ID could belong to a real person.
  insert into public.societies (name, slug, address, pincode, status, plan, trial_started_at, trial_ends_at, upi_id, upi_payee_name)
  values ('Lakeview Residency', 'lakeview-residency', 'Road No. 2, Gachibowli, Hyderabad', '500032', 'trial', 'trial',
          now(), now() + interval '30 days', p_upi, case when p_upi is not null then 'Lakeview Residency Welfare Association' end)
  returning id into v_soc;

  -- 3 blocks × 10 floors × 4 flats. Corner flats are bigger.
  foreach b in array array['A', 'B', 'C'] loop
    insert into public.blocks (society_id, name) values (v_soc, b) returning id into v_block;
    for f in 1..10 loop
      for n in 1..4 loop
        insert into public.units (society_id, block_id, number, floor, area_sqft, bhk)
        values (v_soc, v_block, (f * 100 + n)::text, f,
                case n when 1 then 1650 when 4 then 1100 else 1250 end,
                case n when 1 then 3 else 2 end);
      end loop;
    end loop;
  end loop;
  select u.id into v_pres_unit from public.units u join public.blocks bl on bl.id = u.block_id
   where u.society_id = v_soc and bl.name = 'A' and u.number = '101';
  select u.id into v_res_unit from public.units u join public.blocks bl on bl.id = u.block_id
   where u.society_id = v_soc and bl.name = 'B' and u.number = '304';

  -- Committee and a resident.
  for m in
    select * from (values
      (p_president, v_pres_unit, 'owner'::public.relation_kind, array['resident', 'president']),
      (p_treasurer, null::uuid, 'none'::public.relation_kind, array['treasurer']),
      (p_resident, v_res_unit, 'owner'::public.relation_kind, array['resident'])
    ) as x(profile_id, unit_id, relation, roles)
  loop
    insert into public.memberships (society_id, profile_id, unit_id, relation, status)
    values (v_soc, m.profile_id, m.unit_id, m.relation, 'active') returning id into v_member;
    insert into public.membership_roles (membership_id, role)
    select v_member, r::public.role_code from unnest(m.roles) as r;
  end loop;

  -- Staff the committee assigns complaints to.
  insert into public.staff (society_id, name, staff_type, phone) values (v_soc, 'Suresh', 'plumber', '+91 98480 11111') returning id into v_plumber;
  insert into public.staff (society_id, name, staff_type, phone) values (v_soc, 'Ramesh', 'electrician', '+91 98480 22222') returning id into v_electrician;
  insert into public.staff (society_id, name, staff_type) values (v_soc, 'Lakshmi', 'housekeeping') returning id into v_housekeeping;
  insert into public.staff (society_id, name, staff_type) values (v_soc, 'Venkat', 'security') returning id into v_security;
  insert into public.staff (society_id, name, staff_type) values (v_soc, 'Otis lift service', 'lift_technician') returning id into v_lift;

  -- Money: ₹2.50 per sq ft a month (₹2,750–₹4,125 a flat), arrears for some flats, imported by the
  -- president and signed off by the treasurer (a second person, as 0018 requires).
  insert into public.billing_rules (society_id, name, method, amount_paise, due_day, created_by)
  values (v_soc, 'Monthly maintenance', 'per_sqft', 250, 10, p_president);
  insert into public.opening_balances (society_id, unit_id, amount_paise, as_of, note, imported_by)
  select v_soc, u.id, 300000 * (1 + (u.floor % 3)), v_period - 1, 'Arrears before Aangan', p_president
    from public.units u
   where u.society_id = v_soc and (u.floor + u.number::int % 10) % 7 = 0;

  perform pg_temp.act_as(p_treasurer);
  perform public.sign_off_opening_balances(v_soc);
  perform public.run_invoices(v_soc, v_period);

  -- Payments: most flats paid by UPI and confirmed; three wait in the treasurer's queue; flats with
  -- arrears, every ninth flat and the demo resident's own flat (B-304) are still unpaid.
  for inv in
    select iv.id, iv.unit_id, iv.total_paise
      from public.invoices iv join public.units u on u.id = iv.unit_id join public.blocks bl on bl.id = u.block_id
     where iv.society_id = v_soc and iv.period = v_period
     order by bl.name, u.number::int
  loop
    i := i + 1;
    continue when inv.unit_id = v_res_unit
      or i % 9 = 0
      or exists (select 1 from public.opening_balances ob where ob.unit_id = inv.unit_id);
    paid := paid + 1;
    insert into public.utr_submissions (society_id, unit_id, invoice_id, submitted_by, utr, amount_paise, paid_on)
    values (v_soc, inv.unit_id, inv.id, p_resident, (428100000000 + i)::text, inv.total_paise, least(v_period + (i % 7), current_date))
    returning id into v_sub;
    if paid not in (4, 20, 50) then
      perform public.confirm_utr(v_sub);
    end if;
  end loop;
  -- The demo resident stood in as the payer for every other flat above. Keep their inbox about their own flat only,
  -- so a demo doesn't open on 90 receipts for other people's payments.
  delete from public.inbox_items where profile_id = p_resident and kind = 'payment_confirmed';

  -- Complaints in every state. Raised as the resident or the president, handled as the president.
  perform pg_temp.act_as(p_resident);
  insert into public.tickets (society_id, unit_id, raised_by, area, category_key, title, description)
  values (v_soc, v_res_unit, p_resident, 'unit', 'plumbing', 'Kitchen sink pipe leaking', 'Water drips from the joint under the kitchen sink since this morning.')
  returning id into v_ticket;
  perform pg_temp.act_as(p_president);
  perform public.update_ticket(v_ticket, 'assigned', v_plumber, 'Suresh will come by this evening.');
  perform public.update_ticket(v_ticket, 'in_progress', null, null);

  insert into public.tickets (society_id, raised_by, area, category_key, title, description)
  values (v_soc, p_president, 'common', 'lift', 'Block B lift stuck between 3rd and 4th floor', 'The lift stops between floors and the doors do not open.')
  returning id into v_ticket;
  perform public.update_ticket(v_ticket, 'assigned', v_lift, 'Vendor informed.');
  update public.tickets set sla_due_at = now() - interval '5 hours' where id = v_ticket;   -- shows as overdue

  perform pg_temp.act_as(p_resident);
  insert into public.tickets (society_id, raised_by, area, category_key, title, description)
  values (v_soc, p_resident, 'common', 'electrical', 'Gate light not working at Block C entrance', 'The light above the Block C gate has been off for two nights.')
  returning id into v_ticket;
  update public.tickets set sla_due_at = now() - interval '2 hours' where id = v_ticket;   -- open and overdue

  insert into public.tickets (society_id, unit_id, raised_by, area, category_key, title, description)
  values (v_soc, v_res_unit, p_resident, 'unit', 'pest_control', 'Cockroaches in the kitchen', 'Seeing cockroaches near the sink every night.');

  insert into public.tickets (society_id, raised_by, area, category_key, title, description)
  values (v_soc, p_resident, 'common', 'water_supply', 'Low water pressure on upper floors', 'Water pressure on the 8th to 10th floors is very low in the mornings.')
  returning id into v_ticket;
  perform pg_temp.act_as(p_president);
  perform public.update_ticket(v_ticket, 'assigned', v_plumber, null);
  perform public.update_ticket(v_ticket, 'resolved', null, 'Booster pump valve replaced.');
  perform pg_temp.act_as(p_resident);
  perform public.close_ticket(v_ticket, false, 5::smallint, 'Pressure is fine now, thank you.');

  perform pg_temp.act_as(p_president);
  insert into public.tickets (society_id, raised_by, area, category_key, title, description)
  values (v_soc, p_president, 'common', 'housekeeping', 'Garbage not cleared from Block A chute', 'The chute room on the ground floor of Block A was not cleared today.')
  returning id into v_ticket;
  perform public.update_ticket(v_ticket, 'assigned', v_housekeeping, null);
  perform public.update_ticket(v_ticket, 'resolved', null, 'Cleared and washed.');

  insert into public.tickets (society_id, raised_by, area, category_key, title, description)
  values (v_soc, p_president, 'common', 'parking', 'Outside cars using visitor parking', 'Cars without society stickers are parking in visitor slots overnight.')
  returning id into v_ticket;
  perform public.update_ticket(v_ticket, 'assigned', v_security, 'Venkat to check stickers at the gate.');

  -- Expenses: the treasurer records, the president approves (a second person always decides). One is left pending.
  perform pg_temp.act_as(p_treasurer);
  for v_exp in
    select * from (values
      ('electricity', 'Common-area power bill', 'TSSPDCL', 3850000, 3),
      ('security', 'Security guards, monthly contract', 'Sentinel Security Services', 6200000, 3),
      ('housekeeping', 'Housekeeping staff and supplies', 'CleanCo', 3100000, 3),
      ('lift_amc', 'Lift AMC, quarterly instalment', 'Otis Service', 2500000, 40),
      ('repairs', 'Booster pump valve replaced', 'Ramesh Plumbing', 1850000, 12),
      ('garden', 'Garden upkeep and plants', 'Green Thumb Nursery', 1200000, 20),
      ('electricity', 'Common-area power bill (last month)', 'TSSPDCL', 3700000, 33),
      ('security', 'Security guards, monthly contract (last month)', 'Sentinel Security Services', 6200000, 33),
      ('events', 'Diwali get-together decorations', 'Shree Decorators', 2400000, 1)
    ) as t(category, description, vendor, amount_paise, days_ago)
  loop
    insert into public.expenses (society_id, spent_on, category, description, vendor, amount_paise, recorded_by)
    values (v_soc, current_date - v_exp.days_ago, v_exp.category, v_exp.description, v_exp.vendor, v_exp.amount_paise, p_treasurer)
    returning id into v_exp_id;
    if v_exp.description not like 'Diwali%' then
      perform pg_temp.act_as(p_president);
      perform public.decide_expense(v_exp_id, true, null);
      perform pg_temp.act_as(p_treasurer);
    end if;
  end loop;

  -- The money in the society's bank account (0040): the treasurer records it, the president signs it off against the
  -- statement. Without it the monthly report would call "collected minus spent" the fund and show a negative start.
  perform public.record_opening_fund(v_soc, 250000000, (date_trunc('month', current_date) - interval '1 month')::date);
  perform pg_temp.act_as(p_president);
  perform public.sign_off_opening_fund(v_soc);

  -- Notices.
  insert into public.notices (society_id, title, body, pinned, created_by)
  values (v_soc, 'Water tank cleaning on Sunday', 'The overhead tanks will be cleaned on Sunday from 10 am to 2 pm. Please store water the night before.', true, p_president);
  insert into public.notices (society_id, title, body, created_by)
  values (v_soc, 'This month''s maintenance is due on the 10th', 'Invoices are in the app under Dues. Pay by UPI from the invoice and enter the 12-digit UTR so the treasurer can confirm it.', p_treasurer);
  insert into public.notices (society_id, title, body, created_by)
  values (v_soc, 'Diwali get-together in the clubhouse', 'Join us on Saturday at 7 pm for sweets and lights. Families welcome.', p_president);

  -- An open poll and a bookable clubhouse, so the polls and amenities screens (and their journeys) have something real.
  insert into public.polls (society_id, question, details, options, closes_at, created_by)
  values (v_soc, 'Repaint the Block B corridors this year?', 'The quote is ₹1,80,000 from the repair fund. Vote once per flat.',
          array['Yes, this year', 'Next year', 'Not needed'], now() + interval '7 days', p_president);
  insert into public.amenities (society_id, name, description, open_time, close_time, slot_minutes, advance_days, created_by)
  values (v_soc, 'Clubhouse', 'Ground floor, Block A. For parties and meetings; please leave it clean.', '08:00', '22:00', 120, 14, p_president);

  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
  return v_soc;
end
$$;
