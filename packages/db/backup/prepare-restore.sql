-- Restore step 1 (after the Supabase shim/project and every migration): empty every table the
-- migrations created, including seeded reference data, so the data-only backup loads into a clean
-- schema without duplicate keys. Never run this against a live database.
-- Runbook: docs/runbooks/backup-restore.md

do $$
declare
  tables text;
begin
  select string_agg(format('%I.%I', schemaname, tablename), ', ')
    into tables
    from pg_tables
   where schemaname in ('public', 'app')
     and tablename <> 'schema_migrations';
  if tables is not null then
    execute 'truncate table ' || tables || ' cascade';
  end if;
end
$$;

-- Rules added NOT VALID (for example 0018's second-person sign-off) bind only new rows on the live database, yet
-- pg_restore's COPY checks every restored row against them, and --disable-triggers doesn't skip check constraints.
-- Set them aside here; finish-restore.sql puts them back, still NOT VALID, after the data is loaded.
create schema if not exists restore_prep;
create table if not exists restore_prep.not_valid_checks (tbl regclass not null, name name not null, def text not null);

do $$
declare
  c record;
begin
  for c in
    select con.conrelid::regclass as tbl, con.conname, pg_get_constraintdef(con.oid) as def
      from pg_constraint con
      join pg_namespace n on n.oid = con.connamespace
     where con.contype = 'c' and not con.convalidated and n.nspname in ('public', 'app')
  loop
    insert into restore_prep.not_valid_checks values (c.tbl, c.conname, c.def);
    execute format('alter table %s drop constraint %I', c.tbl, c.conname);
  end loop;
end
$$;
