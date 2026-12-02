# CampusFix Migration and Recovery Safety Plan

**Status:** Planning and safety gates only. This document does not authorize or direct a
production migration. No current hosted schema state is asserted here.

## Canonical migration order

The complete chronological migration set is:

1. `supabase/migrations/20261130000001_initial_schema.sql`
2. `supabase/migrations/20261130000002_functions_and_triggers.sql`
3. `supabase/migrations/20261130000003_row_level_security.sql`
4. `supabase/migrations/20261130000004_storage_setup.sql`
5. `supabase/migrations/20261201000001_catalogs_and_lifecycle.sql`
6. `supabase/migrations/20261201000002_security_hardening.sql`
7. `supabase/migrations/20261202000001_trigger_security_hardening.sql`
8. `supabase/migrations/20261202000002_production_authorization_and_retention.sql`
9. `supabase/migrations/20261202000003_campusfix_schema_recovery.sql`

Migrations 01-07 establish and harden the initial schema, database functions, triggers,
policies, and catalogs. Migration 08 requires migrations 01-07 and adds current-user
eligibility checks and policy tightening, lifecycle and notification protections, archive
and profile-security audit structures, private attachment rules, rate limiting, and
least-privilege grants.

Migration 09 is a compatibility/recovery migration for a confirmed partially initialized
schema. It validates expected baseline objects, restores required schema and lifecycle
structures, and rebuilds application RLS policies and related grants. It is not a routine
fresh-install step for an already existing database and **must not be blindly replayed
against an existing production database**.

## Fresh local or disposable database

For a fresh local test environment, use all nine migrations in the order above. For example:

```bash
npx supabase start
npx supabase db reset --local
```

`db reset --local` recreates the local database; use it only when its data is disposable.
After the migrations complete, run the verifier through `psql` from the repository root:

```bash
docker exec -i supabase_db_CampusFix psql -X -v ON_ERROR_STOP=1 \
  -U postgres -d postgres < supabase/diagnostics/verify_campusfix_recovery.sql
```

The script uses psql meta-commands and is not supported in Supabase SQL Editor. It reports
missing/mismatched assertions and exits nonzero on failure. A final `PASS` means only that
the catalog structure and security settings it checks match the expected migration state.
It does not exercise actual RLS sessions, application workflows, or retention behavior.
Local migration and verification establish local evidence only; they do not establish that
production is safe to migrate.

## Existing hosted database: required recovery gates

There is no approved blanket command to run all nine migrations against an existing hosted
database. The correct action depends on the database's actual schema, applied migration
history, and any partial or manual changes.

Before any proposed production recovery:

1. **Inspect first, read-only.** Inventory the live schema, enums, constraints, functions,
   triggers, RLS policies, Storage bucket and policies, grants, and migration history. Compare
   each object to the intended state from all nine migration files. Stop on unexplained
   differences; do not infer applied migrations from table presence alone. The older
   `supabase/diagnostics/production_preflight.sql` is a historical Migration 01-06
   diagnostic and is insufficient for current production authorization or recovery approval.
2. **Back up and prove recoverability.** Take a provider backup or snapshot and verify that
   its restoration procedure is available. Preserve the pre-recovery state.
3. **Choose the path from evidence.** A fresh local sequence and recovery of a partially
   initialized hosted database are different workflows. Do not replay an already applied
   migration. Migration 08 has its own 01-07 prerequisite. Migration 09 checks for specific
   baseline objects and rebuilds application policies; review its exact effects against the
   inspected schema before considering it.
4. **Review and rehearse.** Have the exact proposed SQL and order reviewed, then rehearse on
   an isolated copy with representative schema and data. Resolve all failures and verify
   expected postconditions before proposing production execution.
5. **Obtain explicit approval.** Production recovery requires documented approval from the
   authorized database owner after review of the backup, planned SQL, impact, and rollback
   plan. This document itself is not that approval.
6. **Verify after an approved recovery.** Run
   `supabase/diagnostics/verify_campusfix_recovery.sql` read-only through `psql` using the
   operator-approved connection configuration; do not paste it into SQL Editor. Review all
   required columns, enum labels, constraints, RLS flags, policies, Storage configuration,
   functions, grants, and triggers. Any unexpected result blocks further rollout.

The recovery migration's compatibility guards do not replace schema inspection, reviewed
SQL, a backup, or explicit approval. Never use a successful local run as evidence that an
existing hosted database is safe to migrate.

## Related documentation

- `supabase/migrations/README.md` — migration descriptions and fresh-local versus recovery distinction.
- `docs/PRODUCTION_DEPLOYMENT_CHECKLIST.md` — deployment gating checklist.
- `supabase/diagnostics/verify_campusfix_recovery.sql` — read-only post-migration verification.
