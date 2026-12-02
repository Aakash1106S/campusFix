# CampusFix Database Setup and Recovery

The canonical migration order is all nine files, `20261130000001` through
`20261202000003`, as listed in [`supabase/migrations/README.md`](../supabase/migrations/README.md).

For a fresh local or disposable database, apply all nine migrations in chronological order.
The local Supabase reset workflow is destructive to that local database and must only be
used when its data is disposable.

An existing hosted database is a separate recovery case. Do not replay all nine migrations,
make migration-history changes, or blindly rerun migration 09. First inspect the actual
schema and migration history, take and validate a backup, review the exact proposed SQL,
test it against an isolated copy, and obtain explicit production approval.

Migration 08 is a forward corrective migration requiring migrations 01-07. Migration 09 is
a compatibility/recovery migration for a confirmed partially initialized schema; it
validates required baseline objects and rebuilds application policies. Its guards are not a
substitute for reviewing its effects against an existing database.

The read-only [`verify_campusfix_recovery.sql`](../supabase/diagnostics/verify_campusfix_recovery.sql)
must be executed through `psql`, not pasted into Supabase SQL Editor. The supported local
command and the checks' scope are documented in [`TESTING.md`](./TESTING.md). It reports
missing or mismatched required objects and exits nonzero on failure. A successful result
checks catalog structure and security configuration only; it does not exercise live RLS
sessions or prove production is safe to migrate.
