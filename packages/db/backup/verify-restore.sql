-- Restore step 3: prove the restored data is whole. Fails (raises) when:
--   * a society's ledger, or any single posting, doesn't balance (debits = credits);
--   * a row points at a parent that wasn't restored (pg_restore --disable-triggers skips FK checks);
--   * a table that had rows at backup time came back empty (needs restore_check.source_counts,
--     loaded from the counts.sql output taken just before the dump).
-- Runbook: docs/runbooks/backup-restore.md

do $$
declare
  bad bigint;
  fk record;
  child_cols text;
  parent_cols text;
  src record;
  restored bigint;
begin
  select count(*) into bad from (
    select society_id from public.ledger_entries
     group by society_id having sum(debit_paise) <> sum(credit_paise)
  ) x;
  if bad > 0 then
    raise exception 'restore check: % societies have an unbalanced ledger', bad;
  end if;

  select count(*) into bad from (
    select entry_group from public.ledger_entries
     group by entry_group having sum(debit_paise) <> sum(credit_paise)
  ) x;
  if bad > 0 then
    raise exception 'restore check: % ledger postings do not balance', bad;
  end if;

  for fk in
    select c.conname, c.conrelid, c.confrelid, c.conkey, c.confkey
      from pg_constraint c
      join pg_namespace n on n.oid = c.connamespace
     where c.contype = 'f' and n.nspname in ('public', 'app')
  loop
    select string_agg(format('c.%I', a.attname), ', ' order by k.ord) into child_cols
      from unnest(fk.conkey) with ordinality k(attnum, ord)
      join pg_attribute a on a.attrelid = fk.conrelid and a.attnum = k.attnum;
    select string_agg(format('p.%I', a.attname), ', ' order by k.ord) into parent_cols
      from unnest(fk.confkey) with ordinality k(attnum, ord)
      join pg_attribute a on a.attrelid = fk.confrelid and a.attnum = k.attnum;
    execute format(
      'select count(*) from %s c where num_nulls(%s) = 0 and not exists (select 1 from %s p where row(%s) = row(%s))',
      fk.conrelid::regclass, child_cols, fk.confrelid::regclass, parent_cols, child_cols
    ) into bad;
    if bad > 0 then
      raise exception 'restore check: % rows in % break foreign key %', bad, fk.conrelid::regclass, fk.conname;
    end if;
  end loop;

  if to_regclass('restore_check.source_counts') is not null then
    for src in select t, n from restore_check.source_counts loop
      if to_regclass(src.t) is null then
        raise exception 'restore check: table % is missing', src.t;
      end if;
      execute format('select count(*) from %s', src.t::regclass) into restored;
      if src.n > 0 and restored = 0 then
        raise exception 'restore check: % had % rows at backup time but restored empty', src.t, src.n;
      elsif restored < src.n then
        raise notice 'restore check: % has % rows, % at count time (rows deleted during the dump?)', src.t, restored, src.n;
      end if;
    end loop;
  end if;

  -- Money invariants: what an invoice says is paid must equal the payments allocated to it, and every payment
  -- must be fully accounted for (allocated to invoices, or held as advance).
  select count(*) into bad from (
    select i.id from public.invoices i
     where i.paid_paise <> coalesce((select sum(a.amount_paise) from public.payment_allocations a where a.invoice_id = i.id), 0)
  ) x;
  if bad > 0 then
    raise exception 'restore check: % invoices have a paid amount that differs from their payment allocations', bad;
  end if;

  select count(*) into bad from (
    select p.id from public.payments p
     where p.amount_paise <> p.advance_paise + coalesce((select sum(a.amount_paise) from public.payment_allocations a where a.payment_id = p.id), 0)
  ) x;
  if bad > 0 then
    raise exception 'restore check: % payments are not fully allocated or held as advance', bad;
  end if;

  raise notice 'restore check passed';
end
$$;
