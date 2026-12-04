> Local results and remaining release blockers are recorded in [the execution checkpoint](COMBINED_PHASE3_PHASE4_CHECKPOINT.md). The primary CampusFix database must be preserved.

# CampusFix Testing

The multi-tenant implementation is incomplete and the examples below include
historical baseline tests. The current replay projects, local-only attachment
copy/rollback utility, tenant security cases and exact results are documented in
`COMBINED_PHASE3_PHASE4_CHECKPOINT.md`. Never point a local test or fixture at a
hosted database. The email onboarding browser test uses a loopback-only simulated
email endpoint and disposable accounts; do not substitute real recipients.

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

Use a separately named, explicitly configured disposable local project. Never run
`supabase db reset` against the primary CampusFix project. Verify the project name,
loopback API and database ports and container identity before each database mutation.
Check the current migration inventory in [`supabase/migrations/README.md`](../supabase/migrations/README.md);
the older nine-migration description below is historical, not the final tenant sequence.

## Resource and cleanup requirements

Use only one temporary Supabase environment at a time and run migration and integration
suites sequentially. Before starting or continuing a resource-intensive operation,
check `/proc/meminfo` or `free`; pause if `MemAvailable` falls below 3 GiB. Preserve the
primary `CampusFix` project and all database volumes. Install `EXIT`, `INT` and `TERM`
cleanup traps before starting a disposable project; cleanup must verify the exact
temporary project suffix and stop only matching containers. Do not use a cleanup option
that deletes volumes. After success, failure or interruption, check `docker ps` and
report the containers that remain running. If a process is killed in a way that cannot
run its trap, inspect container names manually and stop only the identified temporary
containers before any other project starts.

`scripts/guard-local-test-project.sh` provides these checks for a project whose name
starts with `CampusFixStab`. Run the complete local startup, fixtures and checks as
one guarded command, so its cleanup trap can stop the matching containers and retain
their volumes. It refuses to start if any other temporary Supabase container is running.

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
npm run test:integration
npm run test:integration:baseline
npm run test:integration:all
node scripts/run-local-integration.mjs --group=e2e
```

The runner obtains environment values from the Supabase CLI without printing
credentials and creates a separate project for each schema family:

- Legacy baseline: migrations 01-10, including administrator invitation cases.
- Tenant suites: fresh migrations through 21, reset before each test file.
- Phase 3 backfill: migrations through tenant migration 02, explicit synthetic
  legacy fixtures, then forward replay through migration 21.

Each project uses loopback-only API and database endpoints. The runner rejects
unexpected hosts/ports, checks the exact project identity, and runs sequentially
under `scripts/guard-local-test-project.sh`. It uses reduced nonessential
services, stops only its exact disposable project, and retains Docker volumes.
It never uses the primary `CampusFix` project for fixture writes. `--group` and
`--file` options are available for targeted reruns, for example:

```bash
node scripts/run-local-integration.mjs --group=tenant --file=tenant-issue-creation.test.ts
```

The `e2e` group resets the designated disposable project to the complete final
schema and runs the full Playwright suite sequentially with its local Auth email
sink. It enables email confirmation and the localhost callback only in the
temporary project configuration, and never reuses an existing web server.

The integration suite uses separate student, admin, anonymous, and service-role Supabase
clients against the local Auth, PostgreSQL, PostgREST, and Storage services.

Storage coverage uses actual `download()` API calls for byte comparison and cross-user denial.
After an owner delete attempt, the test downloads the object again and compares its bytes,
because a Storage delete response alone may not reveal an RLS no-op. Cleanup verifies Storage
object absence by listing its containing folder, verifies issue removal, and checks Auth user
removal; cleanup failures fail the suite.

The legacy baseline currently covers 14 real-session tests, including role
escalation, cross-user issues, internal notes, real Storage objects, account
lifecycle restrictions, cleanup, and invitation acceptance/revocation races.
Tenant suites exercise onboarding, enrolment, tenant authorization, issue
creation/lifecycle, settings, ticket counters, AI authorization, and attachment
inventory/migration. Failed suites retain their nonzero exit code in the
consolidated runner result.

Unit tests exclude the integration directory and can run independently.

## Generated database types

The latest local schema snapshots are `src/types/database.final21.generated.ts` (without the optional retired legacy invitation table) and `src/types/database.final21.invitation.generated.ts` (with it). The application type layer retains the optional table for compatibility even though its grants and endpoints are retired, and uses the invitation-variant generated relationships for that table. Field-by-field comparison against the non-invitation snapshot identified the owner invitation's nullable membership inviter and added owner/accepted-by fields; the application now uses the generated table shape for those fields.

Some application types intentionally differ from generator output: CHECK-constrained AI status and audit actor fields use their permitted domain unions; ticket number is optional for insertion because a trigger generates it; nullable SQL function return values and nullable arguments are represented explicitly because generated RPC signatures do not convey those nulls reliably. These differences should be reviewed again after any migration change and against the final fresh schema variants. The generated snapshots do not prove application authorization.

The read-only `supabase/diagnostics/tenant_cutover_postflight.sql` and `supabase/tests/tenant_cutover_postflight_test.sql` ran successfully on a disposable migration-20 project. They check selected structural and grant properties; they do not prove every policy semantic or historical ownership. Verify the target before running any diagnostic.
