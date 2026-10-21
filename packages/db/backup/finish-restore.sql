-- Restore step 2b (after pg_restore, before verify-restore.sql): put back the NOT VALID check rules that
-- prepare-restore.sql set aside, still NOT VALID, so restored rows from before a rule existed stay and every new
-- row is checked, exactly as on the live database.
-- Runbook: docs/runbooks/backup-restore.md

do $$
declare
  c record;
begin
  if to_regclass('restore_prep.not_valid_checks') is null then
    return;
  end if;
  for c in select tbl, name, def from restore_prep.not_valid_checks loop
    execute format('alter table %s add constraint %I %s', c.tbl, c.name, c.def);
  end loop;
end
$$;

drop schema if exists restore_prep cascade;
