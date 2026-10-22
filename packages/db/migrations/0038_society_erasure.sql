-- 0038: erasing a society that leaves (next-steps plan E8; docs/runbooks/society-deletion.md).
-- The pilot agreement promises a society's data is deleted within 30 days of its request. Most tables refuse to lose
-- their society (on delete restrict), the ledger refuses deletes, and signed-off opening balances are locked, all on
-- purpose. This adds one service-role-only function that removes a society and everything under it in a single
-- transaction, after the founder types the society's exact name. The two guards let a delete through only while an
-- erasure of that same society is running (a transaction-local setting only this function sets).
-- It finds the tables itself (every public table with a society_id column), so a table added later is covered too,
-- and returns what the caller must still remove outside the database: stored files and the logins of people who
-- belonged to no other society (scripts/delete-society.mjs does both).

create or replace function app.ledger_immutable() returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' and current_setting('app.erasing_society', true) = old.society_id::text then
    return old;
  end if;
  raise exception 'ledger entries can''t be changed or deleted; post an adjustment instead' using errcode = '42501';
end
$$;

create or replace function app.guard_opening_balance() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.signed_off_at is not null
     and not (tg_op = 'DELETE' and current_setting('app.erasing_society', true) = old.society_id::text) then
    raise exception 'opening balances are locked after sign-off; use an adjustment instead' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end
$$;

-- What was erased, kept without any personal data (no names, no society name): the founder's record that the
-- promise was kept. No society_id column on purpose: the society no longer exists.
create table public.platform_erasures (
  id uuid primary key default gen_random_uuid(),
  erased_society uuid not null,
  erased_at timestamptz not null default now(),
  rows_deleted int not null,
  files int not null,
  logins_to_remove int not null
);
alter table public.platform_erasures enable row level security;
-- No policies: service role only.
grant all on public.platform_erasures to service_role;

-- p_dry_run = true: counts only, nothing changes. Otherwise erases and returns the same report.
create function public.platform_erase_society(p_society uuid, p_confirm_name text, p_dry_run boolean default true)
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
  select coalesce(array_agg(distinct profile_id), '{}') into v_people from public.memberships where society_id = p_society;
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

revoke execute on function public.platform_erase_society(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.platform_erase_society(uuid, text, boolean) to service_role;
