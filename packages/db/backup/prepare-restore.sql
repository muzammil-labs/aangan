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
