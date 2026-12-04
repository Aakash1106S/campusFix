# Production Migration Baseline

Last verified: 2026-12-04
Environment: Supabase Production

## Migration history

The repository contains 34 migration files.

- Original migrations 01-08: historical recovered baseline.
  Their exact individual execution history is not established.
- 20261202000003: historical schema recovery migration.
- 20261202000004: superseded legacy administrator invitation
  migration, intentionally not applied to production.
- 20261203000001 through 20261203000021:
  applied and recorded in production.
- 20261204000001: applied and recorded in production.
- 20261204000002: database permission hardening,
  applied and recorded in production.
- 20261204000003: permission reconciliation,
  applied and recorded in production.

Production migration ledger: 24 entries.
Canonical isolated migration ledger: 33 entries,
excluding the superseded invitation migration.

Historical migration records must not be fabricated.

## Production verification

- 31 application tables with RLS enabled.
- 29 enabled database triggers at tenant cutover verification.
- 10 validated tenant foreign key constraints at cutover.
- Zero unowned tenant records at cutover.
- Zero invalid tenant relationships at cutover.
- Zero ineligible active memberships at cutover.
- Zero active organisations without eligible administrators
  at cutover.
- Production permission hardening committed successfully.
- Zero effective public-schema object permission differences
  between live production and the canonical database for
  anon, authenticated and service_role.
- Authenticated direct profile updates restricted to
  full_name and phone_number.
- All 15 manual production smoke tests passed.

## Backup and restoration

The backup production-final-20261204-223212.dump
was successfully restored into a network-isolated
Supabase PostgreSQL 17.12 container.

The initial restore inherited excessive default privileges.
After correcting conflicting target default privileges,
the isolated restoration passed the inspected assertions.

A newer pre-hardening backup was created:

pre-permission-hardening-20261204-232812.dump

Its archive inventory and SHA-256 verification passed.
This newer backup has not undergone a full restoration test.

Database archives do not independently guarantee recovery
of attachment object bytes or external service configuration.

## Schema reconciliation

The canonical and restored production public schemas
were compared after permission hardening.

Remaining observed differences:

- Timestamp defaults on categories and campus_locations:
  clock_timestamp() versus now().
- Table comments.
- Function grant statement ordering.

Effective table, column, function and sequence permissions
matched within the audited public-schema scope.

Managed auth and storage schemas were not established
as fully equivalent.

## Deployment restrictions

Do not run supabase db push against production.

Do not replay historical migrations or apply the
superseded legacy administrator invitation migration.

Future migrations require isolated testing, validated
backups, explicit production approval and post-deployment
verification.

New application functions must explicitly restrict PUBLIC
execution and grant only the required role permissions.

## Historical recovery rehearsal

Completed: 2026-12-04.

The original pre-recovery production archive was restored
into a network-isolated PostgreSQL 17.12 container.

Restoration was scoped to public, auth and storage schemas
because managed GraphQL objects conflicted with the
isolated database environment.

The restored baseline contained eight application tables
and zero users, profiles or issues.

The historical recovery migration from commit 7e9b795
was successfully replayed using supabase_admin.

The first execution encountered a managed-table permission
error. Its transactional changes rolled back, while enum
additions outside the transaction persisted.

The initial verification reported 26 failed assertions:
13 schema-qualification differences and 13 unexpected
service-role function execution grants.

The isolated verification session search path was corrected
and the 13 unexpected function grants were revoked.

Final verification completed with zero failed assertions:

- 13 application tables with RLS enabled.
- 120 required columns.
- 7 enum types and 36 enum labels.
- 49 required constraints.
- 21 application policies and 3 Storage policies.
- 19 critical functions.
- 11 required triggers.
- Expected function execution permissions.
- 8 seeded complaint categories.

Original and corrected verification logs, schema exports
and SHA-256 checksums are retained in the local backup
evidence directory.

This establishes a successful corrected historical
recovery rehearsal within the inspected scope.

It does not establish exact original execution provenance,
complete managed-schema equivalence, or populated-data
recovery behavior.

Production was not modified during this rehearsal.
Historical migration ledger entries must not be fabricated.

## Outstanding work

- Exact historical execution provenance remains unverified.
- Full browser regression on adequately resourced infrastructure.
- Independent security audit.
- Hosted disaster recovery in a separate environment.
- Full application and attachment restoration verification.

## Legacy administrator bootstrap retirement

The single-tenant first-administrator bootstrap script is
obsolete under the multi-tenant architecture.

Its legacy unit tests were retired because they depended
on an intentionally untracked script that directly updated
the global profile administrator role.

The original script and tests are retained in a private
local archive for historical reference.

Current administrator provisioning uses organisation
invitations and platform-owner-authorized onboarding.
Current provisioning and authorization tests remain required.

## Complete browser regression verification — 2026-12-05

GitHub Actions workflow: CampusFix Browser Regression #3

Evidence:
https://github.com/Aakash1106S/campusFix/actions/runs/47402533669

Results:

- Workflow completed successfully in 5 minutes 57 seconds.
- TypeScript, lint and unit test steps passed.
- All 34 migration files replayed in a disposable database.
- All 8 browser test files passed.
- All 13 browser tests passed.
- Zero failed or skipped browser tests reported.
- Password recovery returned HTTP 200.
- Disposable database containers stopped successfully.
- Production permissions remained unchanged.

Browser coverage includes administrator invitation rejection,
student registration, email verification, password recovery,
organisation onboarding, tenant switching, complaint creation,
attachment evidence, assignment, resolution and notifications.

Privileged fixture setup and restricted profile inspection use
a guarded disposable database helper. Application interactions
continue to use normal authentication and authorization.

This verifies the complete configured Chromium browser suite
against the hardened local schema. It does not establish an
independent security audit, complete integration regression,
or hosted disaster recovery certification.
