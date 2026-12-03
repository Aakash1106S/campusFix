# Tenant migration plan

**Current diagnostic note:** The local cutover draft extends through migration 20;
the historical descriptions below do not describe its current authorization. After
independently verifying an authorised target, `tenant_foundation_preflight.sql`
inventories schema and ledger state and the expanded `phase3_preflight.sql` reports
aggregate legacy ownership and mapping review signals before the backfill. The
read-only `tenant_cutover_postflight.sql` reports final ownership, parent/tenant
consistency, membership eligibility, validated FKs, RLS, triggers, policies,
privileged-function grants, profile-column grants and private storage settings.
Its companion `supabase/tests/tenant_cutover_postflight_test.sql` checks selected
structural invariants in a read-only transaction. Both postflight scripts ran
successfully against a disposable final20 database; the expanded preflight ran
against a separate populated disposable pre-cutover baseline. These diagnostics require appropriate read access, must not
be used as authorisation to access a hosted system, and do not establish that
historical ownership is correct or that every RLS policy is semantically safe.

**Latest local draft:** tenant migrations through 13 have only been exercised on
disposable environments. Issue/category and operational child ownership are
required; migration 09 fails on unowned historical rows instead of guessing.
Migration 11 accepts old attachment paths for read-only compatibility and uses
tenant-prefixed paths for new writes. The local-only copy/rollback utility is
restricted to port 60321 and retains originals; it is not a production
migration tool. The final code and schema must ship together, after further
replay, historical data review, security testing and restore-tested backups.
See `COMBINED_PHASE3_PHASE4_CHECKPOINT.md` for the current matrix. Earlier
sections below are historical.

Do not apply to hosted Supabase without separate approval. Capture and restore-test backups, inventory real migration history, policies, functions, grants, triggers and storage using the read-only `supabase/diagnostics/tenant_foundation_preflight.sql`, and compare against an isolated clone. Repository history is not proof of production state.

Migration 20261202000003 is a historical recovery operation and must not be replayed. Migration 20261202000004 is an untracked draft administrator-invitation migration described as not applied in `supabase/migrations/README.md`; its actual hosted state is unverified. The new migration sorts after it but does not depend on its objects. Reconcile migration ledger ordering and draft deployment separately; do not silently mark migrations applied.

After approval and isolated validation, deploy the additive foundation. Verify the fixed Kalvium ID and slug are unused or identical before applying; the migration fails on conflicting slug. The seed is PENDING and grants nobody access. Inventory and reconcile legitimate Kalvium profiles, issues, assignments, updates, notifications, categories, locations, archives and attachments before a later reviewed backfill. Preserve Auth IDs, ticket numbers and storage paths. Add nullable tenant keys, validate counts and relationships, then enforce tenant constraints and policies in a coordinated release. Never enable a second tenant until negative isolation tests pass.

Rollback before use can restore the previous application while leaving additive tables in place. Once data is written, retain it and use a tested point-in-time restore or forward corrective migration; dropping tables loses new data. Storage moves require copy and integrity verification before switching references and a separate rollback plan.

## Isolated local baseline

Use a fresh temporary Supabase CLI workdir and a unique project ID and unused port range. Copy migrations 01–08, optional draft 10, foundation and issue guard into that workdir; deliberately omit the recovery migration 09. Disable or tolerate the absent optional seed file. Start only that temporary project and verify its container names, API host and port, and database port before tests. Generate local credentials with `supabase status -o env` without printing them. Never use the repository's existing Supabase project or reset its database. The two baselines were tested on API ports 55321 and 56321 and database ports 55322 and 56322; this is not evidence of the hosted baseline. The older invitation fixtures conflicted with the draft's existing-account restriction, and the pre-recovery baseline lacked the all-actor immutable-field guard; both now have targeted corrections.

Migration `20261203000002_issue_identity_guard.sql` adds a separate before-update guard for issue identity fields. Migration 08 checked these fields only in the student branch, after the administrator early return. Recovery migration 09 includes the all-actor guard; do not rerun that recovery migration merely to obtain it. The new guard passed privileged SQL and authenticated student and administrator tests. The invitation fixtures create invitations before Auth accounts, matching the draft RPC. The foundation and guard passed SQL tests on two separate local stacks both with and without the optional draft; tenant API tests passed on both.

## Later authorised production inventory

An authorised operator should first verify the connection target independently, use a read-only database role and a restore-tested backup, then run `psql -X -v ON_ERROR_STOP=1 -f supabase/diagnostics/tenant_foundation_preflight.sql` using an approved connection configuration. The script reports exact aggregate counts and catalog details and may take time or require catalog and table SELECT permissions. Store results securely; they can reveal schema details and counts. It was tested locally only, never on production. Missing migration metadata or permissions cause failure and must be investigated, not bypassed by replaying migrations.

Phase 3 adds `phase3_preflight.sql`, `phase3_postflight.sql` and a draft backfill migration. Both diagnostics are read-only and must be run only after independently verifying and authorising the target. See `PHASE3_MIGRATION_REPORT.md` for local fixture counts, temporary NULL and catalog compatibility, storage sequencing and gaps. The migration obtains table locks and requires a planned write pause; validate lock duration and backup restoration on a representative clone before any hosted change.

The combined Phase 3/4 helper migrations are preparatory and do not constitute a cutover. A future RLS and application deployment must be coordinated; reverting application code alone after RLS changes will not be a safe rollback. See `COMBINED_PHASE3_PHASE4_REPORT.md`.
