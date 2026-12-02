# CampusFix Database Setup

The live database has a partially initialized baseline. Do not replay migrations 01-08 blindly
or apply Supabase migration history changes.

The recovery migration:

```text
supabase/migrations/20261202000003_campusfix_schema_recovery.sql
```

must be reviewed and tested in a disposable database before any live database action.

The read-only verification script is:

```text
supabase/diagnostics/verify_campusfix_recovery.sql
```

It must return zero rows for missing catalog columns, missing enum labels, unexpected public
policies, and unexpected private Storage policies.

No live migration or live SQL execution should occur without explicit production approval,
backup confirmation, and a verified isolated test result.
