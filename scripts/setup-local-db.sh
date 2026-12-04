#!/usr/bin/env bash
# One-time local Postgres setup (not needed on Supabase). Run as a Postgres superuser:
#   sudo -u postgres bash scripts/setup-local-db.sh
set -euo pipefail
psql -v ON_ERROR_STOP=1 <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'roledraft') then create role roledraft login password 'roledraft'; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
grant authenticated to roledraft;
SQL
for db in roledraft roledraft_test; do
  psql -tc "select 1 from pg_database where datname = '$db'" | grep -q 1 || psql -c "create database $db owner roledraft"
done
echo "Local databases ready. Next: npm run db:migrate"
