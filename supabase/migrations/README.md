# CampusFix Supabase Migrations

## Current production status — 2026-12-04

The multi-tenant production cutover has been completed.

All 22 tenant migrations are applied and recorded in
the production migration history.

The historical instructions below are retained for
reference and disposable local environments.

**Do not run `supabase db push` against production.**
Historical migration reconciliation remains pending.

Do not replay recovery migrations or apply the
superseded legacy administrator invitation migration.

See [Production Migration Baseline](../../docs/PRODUCTION_MIGRATION_BASELINE.md)
for the current production state and deployment restrictions.

---



## Multi-tenant drafts — local validation only

The repository also contains tenant migrations `20261203000001` through
`20261203000013`. They are a coordinated, incomplete application/database
cutover and are not approved for deployment. Migrations 09–12 introduce
tenant-aware issue lifecycle and membership management, private tenant-prefixed
attachment paths, organisation settings, and opt-in student approval requests. Migration 09 refuses to proceed
if historical operational rows have unknown ownership; it does not guess or
delete them. Legacy global administrator invitation RPC grants are revoked
before a tenant invitation replacement is available.

See [the continuation checkpoint](../../docs/COMBINED_PHASE3_PHASE4_CHECKPOINT.md)
for exact local test results and remaining migration-compatibility work. Do not
interpret the legacy baseline instructions below as a production migration plan.

This directory contains the versioned schema, authorization, lifecycle, storage, and recovery
migrations. The canonical chronological order is:

1. `20261130000001_initial_schema.sql` — Creates the initial enums, tables, constraints, and indexes.
2. `20261130000002_functions_and_triggers.sql` — Adds ticket generation, signup, integrity, lifecycle-audit, and audit-protection functions and triggers.
3. `20261130000003_row_level_security.sql` — Adds the initial `is_admin()` helper and core application-table RLS policies.
4. `20261130000004_storage_setup.sql` — Creates the private `issue-attachments` bucket and its initial object policies.
5. `20261201000001_catalogs_and_lifecycle.sql` — Adds lifecycle values, account/note fields, category and location catalogs, and related triggers and policies.
6. `20261201000002_security_hardening.sql` — Hardens active-admin checks, profile insertion, signup metadata, and `ticket_counters` RLS.
7. `20261202000001_trigger_security_hardening.sql` — Hardens trusted-context checks, issue-field integrity, lifecycle logging, and function privileges.
8. `20261202000002_production_authorization_and_retention.sql` — Tightens verified/active-user RLS and lifecycle/notification controls; adds issue and profile-security archives, private attachment-path rules, shared rate limits, and least-privilege function grants.
9. `20261202000003_campusfix_schema_recovery.sql` — Validates a partially initialized baseline and restores missing account, catalog, lifecycle, audit, retention, rate-limit, storage, policy, and grant structures.
10. `20261202000004_admin_invitations.sql` — Draft invitation-only administrator provisioning, with hashed single-use tokens and server-side acceptance. Prepared for review only; not applied.

## Fresh local or disposable database

Use the complete sequence 01-10 for a fresh local/disposable database only after reviewing the
draft invitation migration. The local Supabase
`db reset` workflow applies the migrations in chronological order and resets that local
database; use it only when the local database is disposable. Afterward, run
`supabase/diagnostics/verify_campusfix_recovery.sql`.

A successful local run verifies only that local environment. It does not show that an
existing hosted database is safe to migrate.

## Read-only post-migration verification

`supabase/diagnostics/verify_campusfix_recovery.sql` is a `psql` script: it uses psql
meta-commands, enables `ON_ERROR_STOP`, and must not be pasted into Supabase SQL Editor.
From the repository root, run it against the disposable local stack with:

```bash
docker exec -i supabase_db_CampusFix psql -X -v ON_ERROR_STOP=1 \
  -U postgres -d postgres < supabase/diagnostics/verify_campusfix_recovery.sql
```

For any other target, use `psql` with the operator-approved connection configuration and
the same `-X -v ON_ERROR_STOP=1 -f` options; do so only after the recovery gates below are
complete. Each missing or mismatched assertion is reported as `FAIL`, and the final
assertion raises an error so `psql` exits nonzero. A zero exit and final `PASS` mean the
catalog structure, policies, grants, triggers, and Storage bucket configuration checked by
the script match the expected migration state at inspection time.

The verifier is read-only. It does not read application rows, execute retention cleanup,
exercise RLS with real user sessions, test application/API behavior, or prove that a
production database is safe to migrate. SQL Editor does not support the psql meta-commands
used here. A successful local result is evidence about the local database only.

## Existing hosted database: recovery is not a fresh install

Do not treat the list above as an instruction to replay all ten files against an existing
hosted database. Inspect its actual schema and migration history first, take and validate a
backup, review the exact proposed SQL against that state, and obtain explicit production
approval before any recovery.

Migration 08 is a forward corrective migration whose header requires migrations 01-07 to be
present. Migration 09 is a compatibility/recovery migration for a confirmed partially
initialized schema. It validates expected baseline objects and rebuilds application policies;
it does not replay migrations 01-08. Migration 10 adds administrator invitation state and
requires explicit review/approval before application. **Do not blindly replay Migration 09 or
apply Migration 10 against an existing
production database.** Determine from inspection whether its preconditions and effects are
appropriate for that database. The historical `supabase/diagnostics/production_preflight.sql`
covers only its earlier Migration 01-06 scope and is insufficient for current production
authorization or recovery approval. No migration should be applied until the reviewed
recovery plan is approved and tested against an isolated copy.

After an approved recovery, run `supabase/diagnostics/verify_campusfix_recovery.sql` and
review its results through `psql` using an approved connection configuration. Passing this
local verification script, or a successful local migration, does not establish production
safety.
