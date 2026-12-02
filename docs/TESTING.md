# CampusFix Testing

## Local checks

```bash
npm run test
npx tsc --noEmit
npm run lint
npm run build
npx playwright test
```

## Database recovery testing

Do not test migrations against production. Use a disposable PostgreSQL or local Supabase
instance with Supabase-shaped `auth.users`, `storage.buckets`, `storage.objects`, and
authenticated/service roles.

For a fresh local database, `npx supabase db reset --local` applies the complete nine-file
migration sequence in chronological order, as listed in
[`supabase/migrations/README.md`](../supabase/migrations/README.md). This command recreates
the local database and must only be used when its data is disposable.

Migration 09 is a compatibility/recovery migration, not a substitute for the fresh local
sequence. If testing its recovery behavior specifically, use a disposable fixture that
matches its validated partially initialized baseline and review the SQL; do not blindly
apply it to an existing hosted database.

After local migrations:

1. Run the read-only post-migration verifier through `psql` from the repository root:

   ```bash
   docker exec -i supabase_db_CampusFix psql -X -v ON_ERROR_STOP=1 \
     -U postgres -d postgres < supabase/diagnostics/verify_campusfix_recovery.sql
   ```

   The script uses psql meta-commands and cannot be pasted into Supabase SQL Editor. It
   prints informational catalog inventory, reports every failed assertion, raises an error
   on failure, and exits nonzero because `ON_ERROR_STOP` is enabled. Use it only against
   the intended local database during local testing.
2. Exercise auth, RLS, lifecycle, storage, audit, notification, and rate-limit scenarios.

The verifier's final `PASS` confirms only the catalog structure and security configuration
it checks (tables/columns, enums, constraints, RLS, policies, function ownership/settings/
grants, triggers, and the private Storage bucket). It does not exercise RLS with real
sessions, read application data, execute retention cleanup, test application/API workflows,
or prove production is safe to migrate. Local success is not production-safety evidence.

Static Vitest checks verify migration structure but are not substitutes for database integration tests.

## Local Supabase integration

```bash
npx supabase start
npx supabase db reset
npm run test:integration
npx supabase stop
```

The integration suite uses separate student, admin, anonymous, and service-role Supabase
clients against the local Auth, PostgreSQL, PostgREST, and Storage services.

Storage coverage uses actual `download()` API calls for byte comparison and cross-user denial.
After an owner delete attempt, the test downloads the object again and compares its bytes,
because a Storage delete response alone may not reveal an RLS no-op. Cleanup verifies Storage
object absence by listing its containing folder, verifies issue removal, and checks Auth user
removal; cleanup failures fail the suite.

It now includes 11 hardened tests covering role escalation, cross-user issues, internal notes,
real Storage objects, account lifecycle restrictions, and cleanup. It requires explicit local
Supabase status variables and fails clearly when they are missing.

Unit tests exclude the integration directory and can run independently.
