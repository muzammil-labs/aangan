-- 0041: a flat's statement lists the balance corrections the committee has made to it (next-steps plan E7, "Left").
-- Until now a resident whose balance was corrected saw the inbox notice and the new balance, but nothing on the Dues
-- screen said why the lines changed. dues_statement() now also returns the last 12 APPROVED corrections for the flat:
-- direction, amount, the reason the committee gave, and the day it was approved. Pending and rejected ones are not shown
-- (they have not changed any balance), and no names are returned. The reason is the same text the flat's members were
-- already sent in the inbox when it was approved. Additive: every existing key is unchanged, so the code already live
-- keeps working.

create or replace function public.dues_statement(p_unit uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  u record;
  v_dues bigint;
  v_adv bigint;
  v_open bigint;
begin
  select un.id, un.society_id, un.number, un.area_sqft, b.name as block into u
  from public.units un left join public.blocks b on b.id = un.block_id where un.id = p_unit;
  if u.id is null or not app.can_view_money(u.society_id, u.id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select coalesce(sum(case when account = 'dues_receivable' then debit_paise - credit_paise else 0 end), 0),
         coalesce(sum(case when account = 'advance' then credit_paise - debit_paise else 0 end), 0)
    into v_dues, v_adv
  from public.ledger_entries where unit_id = p_unit;
  select coalesce(sum(total_paise - paid_paise), 0) into v_open
  from public.invoices where unit_id = p_unit and status in ('issued', 'partially_paid');

  return jsonb_build_object(
    'unit_id', u.id,
    'block', u.block,
    'number', u.number,
    'area_sqft', u.area_sqft,
    'today', (now() at time zone 'Asia/Kolkata')::date,
    'balance_paise', v_dues - v_adv,
    'arrears_paise', v_dues - v_open,
    'arrears_as_of', (select as_of from public.opening_balances where unit_id = p_unit and posted_at is not null and amount_paise > 0),
    'advance_paise', v_adv,
    'open_invoices', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', i.id, 'number', i.number, 'kind', i.kind, 'period', i.period, 'due_date', i.due_date,
               'total_paise', i.total_paise, 'paid_paise', i.paid_paise, 'open_paise', i.total_paise - i.paid_paise,
               'label', (select string_agg(l.description, ' + ' order by l.id) from public.invoice_lines l where l.invoice_id = i.id))
             order by i.due_date, i.issued_at), '[]'::jsonb)
      from public.invoices i where i.unit_id = p_unit and i.status in ('issued', 'partially_paid')),
    'paid_invoices', (
      select coalesce(jsonb_agg(x order by x->>'due_date' desc), '[]'::jsonb) from (
        select jsonb_build_object('id', i.id, 'number', i.number, 'kind', i.kind, 'period', i.period, 'due_date', i.due_date,
                                  'total_paise', i.total_paise) as x
        from public.invoices i where i.unit_id = p_unit and i.status = 'paid'
        order by i.due_date desc limit 12) t),
    'payments', (
      select coalesce(jsonb_agg(x order by x->>'received_on' desc), '[]'::jsonb) from (
        select jsonb_build_object('id', p.id, 'receipt_number', p.receipt_number, 'method', p.method,
                                  'amount_paise', p.amount_paise, 'received_on', p.received_on) as x
        from public.payments p where p.unit_id = p_unit
        order by p.received_on desc, p.confirmed_at desc limit 12) t),
    'pending', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'utr', s.utr, 'amount_paise', s.amount_paise,
                                                   'paid_on', s.paid_on, 'invoice_id', s.invoice_id) order by s.created_at), '[]'::jsonb)
      from public.utr_submissions s where s.unit_id = p_unit and s.status = 'submitted'),
    'rules', (
      select coalesce(jsonb_agg(jsonb_build_object('name', r.name, 'method', r.method, 'amount_paise', r.amount_paise, 'due_day', r.due_day)
                                order by r.created_at), '[]'::jsonb)
      from public.billing_rules r where r.society_id = u.society_id and r.active),
    'corrections', (
      select coalesce(jsonb_agg(x order by x->>'decided_on' desc, x->>'id' desc), '[]'::jsonb) from (
        select jsonb_build_object('id', a.id, 'direction', a.direction, 'amount_paise', a.amount_paise, 'reason', a.reason,
                                  'decided_on', (a.decided_at at time zone 'Asia/Kolkata')::date) as x
        from public.money_adjustments a where a.unit_id = p_unit and a.status = 'approved'
        order by a.decided_at desc limit 12) t)
  );
end
$$;
