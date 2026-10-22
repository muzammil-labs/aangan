-- 0039: fixes from the independent review of 0036–0038 (22 Oct). 0037 and 0038 have run on staging, so they stay as they
-- are and the corrections live here. Nothing in 0036–0038 had reached production when this was written.
--   1. decide_adjustment: two pending adjustments on the same flat, approved at the same moment, each read the balance
--      before the other posted (FOR UPDATE only locked the one adjustment row). A credit of 100 against arrears of 100,
--      twice, left arrears at -100 and no advance. The flat's row and its open invoices are now locked first, in the same
--      order the payment code locks them, so the second approval waits and sees the first one's result.
--   2. decide_adjustment: a NULL approve flag took the approve path (`not null` is null, so the rejection branch was
--      skipped). It is now refused.
--   3. The erasure bypass is a transaction-local setting (app.erasing_society). Any role can set such a setting, so an
--      ordinary signed-in billing manager could name their own society and delete signed-off opening balances. The two
--      guards now ignore the setting for the `authenticated` and `anon` roles; the erasure function runs as its owner.
--      The opening-balance guard no longer needs SECURITY DEFINER (it reads only the old row), which is what makes the
--      role check mean something there.
--   4. platform_erase_society: deleting memberships cascades to membership_roles, whose audit trigger wrote rows with no
--      society. They held only a membership id and a role, and are now removed too.

create or replace function app.ledger_immutable() returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE'
     and current_setting('app.erasing_society', true) = old.society_id::text
     and current_user not in ('authenticated', 'anon') then
    return old;
  end if;
  raise exception 'ledger entries can''t be changed or deleted; post an adjustment instead' using errcode = '42501';
end
$$;

create or replace function app.guard_opening_balance() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.signed_off_at is not null
     and not (tg_op = 'DELETE'
              and current_setting('app.erasing_society', true) = old.society_id::text
              and current_user not in ('authenticated', 'anon')) then
    raise exception 'opening balances are locked after sign-off; use an adjustment instead' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end
$$;

create or replace function public.decide_adjustment(p_id uuid, p_approve boolean, p_note text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  a public.money_adjustments%rowtype;
  v_uid uuid := (select auth.uid());
  v_group uuid := gen_random_uuid();
  v_memo text;
  v_to_arrears bigint;
  v_amount text;
  m record;
begin
  select * into a from public.money_adjustments where id = p_id for update;
  if a.id is null or v_uid is null or p_approve is null
     or not (app.has_permission(a.society_id, 'billing.manage') or app.has_permission(a.society_id, 'payments.approve')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if a.recorded_by = v_uid then raise exception 'own_entry' using errcode = 'P0001'; end if;
  if a.status <> 'pending' then raise exception 'already_decided' using errcode = 'P0001'; end if;

  if not p_approve then
    update public.money_adjustments set status = 'rejected', decided_by = v_uid, decided_at = now(), decision_note = nullif(left(trim(p_note), 300), '') where id = a.id;
    return null;
  end if;

  -- Serialise with anything else posting to this flat's balance (another adjustment, a payment being settled).
  perform 1 from public.units where id = a.unit_id for update;
  perform 1 from public.invoices where unit_id = a.unit_id and status in ('issued', 'partially_paid') for update;

  v_memo := left('Adjustment: ' || trim(a.reason), 200);
  if a.direction = 'charge' then
    perform app.post_pair(a.society_id, v_group, 'dues_receivable', a.unit_id, 'opening_equity', null,
                          a.amount_paise, 'adjustment', a.id, v_memo);
  else
    v_to_arrears := least(a.amount_paise, greatest(app.unit_arrears(a.unit_id), 0));
    if v_to_arrears > 0 then
      perform app.post_pair(a.society_id, v_group, 'opening_equity', null, 'dues_receivable', a.unit_id,
                            v_to_arrears, 'adjustment', a.id, v_memo);
    end if;
    if a.amount_paise - v_to_arrears > 0 then
      perform app.post_pair(a.society_id, v_group, 'opening_equity', null, 'advance', a.unit_id,
                            a.amount_paise - v_to_arrears, 'adjustment', a.id, v_memo);
    end if;
  end if;

  update public.money_adjustments
     set status = 'approved', decided_by = v_uid, decided_at = now(), decision_note = nullif(left(trim(p_note), 300), ''), entry_group = v_group
   where id = a.id;

  -- A charge may be met at once by advance the flat already holds.
  if a.direction = 'charge' then perform app.apply_advance_to_arrears(a.unit_id); end if;

  v_amount := '₹' || to_char(a.amount_paise / 100.0, 'FM999,999,990.00');
  for m in select distinct profile_id from public.memberships where unit_id = a.unit_id and status = 'active' loop
    insert into public.inbox_items (society_id, profile_id, kind, title, body, link, msg)
    values (a.society_id, m.profile_id, 'dues_adjusted',
            case when a.direction = 'charge' then v_amount || ' added to your dues' else v_amount || ' taken off your dues' end,
            'Reason: ' || trim(a.reason),
            '/dues',
            jsonb_build_object(
              'key', case when a.direction = 'charge' then 'inboxMsg.dues.adjustedUp' else 'inboxMsg.dues.adjustedDown' end,
              'vars', jsonb_build_object('amount_paise', a.amount_paise, 'reason', trim(a.reason))));
  end loop;
  return v_group;
end
$$;

create or replace function public.platform_erase_society(p_society uuid, p_confirm_name text, p_dry_run boolean default true)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text;
  v_tables text[];
  v_table text;
  v_counts jsonb := '{}'::jsonb;
  v_total int := 0;
  v_n int;
  v_media text[];
  v_docs text[];
  v_people uuid[];
  v_memberships uuid[];
  v_orphans uuid[];
  v_pass int;
  v_left int;
  v_err text;
begin
  select name into v_name from public.societies where id = p_society;
  if v_name is null then raise exception 'no_such_society' using errcode = 'P0001'; end if;
  if p_confirm_name is distinct from v_name then raise exception 'name_mismatch' using errcode = 'P0001'; end if;

  select array_agg(c.table_name::text order by c.table_name) into v_tables
    from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
   where c.table_schema = 'public' and c.column_name = 'society_id' and t.table_type = 'BASE TABLE';

  foreach v_table in array v_tables loop
    execute format('select count(*)::int from public.%I where society_id = $1', v_table) into v_n using p_society;
    if v_n > 0 then v_counts := v_counts || jsonb_build_object(v_table, v_n); v_total := v_total + v_n; end if;
  end loop;
  select coalesce(array_agg(path order by path), '{}') into v_media from public.ticket_media where society_id = p_society;
  select coalesce(array_agg(path order by path), '{}') into v_docs from public.documents where society_id = p_society;
  select coalesce(array_agg(distinct profile_id), '{}'), coalesce(array_agg(id), '{}') into v_people, v_memberships
    from public.memberships where society_id = p_society;
  select coalesce(array_agg(p), '{}') into v_orphans
    from unnest(v_people) p
   where not exists (select 1 from public.memberships m where m.profile_id = p and m.society_id <> p_society);

  if not p_dry_run then
    perform set_config('app.erasing_society', p_society::text, true);
    -- Delete table by table; a table still referenced by another is retried on the next pass.
    for v_pass in 1..12 loop
      v_left := 0;
      foreach v_table in array v_tables loop
        begin
          execute format('delete from public.%I where society_id = $1', v_table) using p_society;
        exception when foreign_key_violation or restrict_violation then
          v_left := v_left + 1;
          v_err := sqlerrm;
        end;
      end loop;
      -- Done only when nothing is left anywhere (deleting audited rows writes fresh audit rows for the society).
      if v_left = 0 then
        foreach v_table in array v_tables loop
          execute format('select count(*)::int from public.%I where society_id = $1', v_table) into v_n using p_society;
          v_left := v_left + v_n;
        end loop;
      end if;
      exit when v_left = 0;
    end loop;
    if v_left > 0 then raise exception 'erase_blocked: %', v_err using errcode = 'P0001'; end if;
    -- Deleting memberships cascaded to membership_roles, whose audit rows carry no society: only a membership id and a role.
    delete from public.audit_log
     where society_id is null and entity = 'membership_roles'
       and (before->>'membership_id')::uuid = any (v_memberships);
    delete from public.societies where id = p_society;
    perform set_config('app.erasing_society', '', true);
    insert into public.platform_erasures (erased_society, rows_deleted, files, logins_to_remove)
    values (p_society, v_total, coalesce(array_length(v_media, 1), 0) + coalesce(array_length(v_docs, 1), 0), coalesce(array_length(v_orphans, 1), 0));
  end if;

  return jsonb_build_object(
    'dry_run', p_dry_run,
    'rows', v_total,
    'tables', v_counts,
    'files', jsonb_build_object('ticket-media', to_jsonb(v_media), 'society-documents', to_jsonb(v_docs)),
    'logins_to_remove', to_jsonb(v_orphans));
end
$$;
