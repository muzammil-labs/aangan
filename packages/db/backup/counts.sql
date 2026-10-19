-- Row count of every Aangan table as "schema.table|count" lines (psql -At). Read-only.
-- Taken just before the nightly dump; verify-restore.sql compares the restored database against it.
select format('%I.%I', table_schema, table_name) as t,
       (xpath('/row/n/text()',
              query_to_xml(format('select count(*) as n from %I.%I', table_schema, table_name), false, true, '')))[1]::text::bigint as n
  from information_schema.tables
 where table_schema in ('public', 'app')
   and table_type = 'BASE TABLE'
   and table_name <> 'schema_migrations'
 order by 1;
